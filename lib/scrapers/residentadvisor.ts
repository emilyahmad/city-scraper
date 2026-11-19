import { type City, distanceMiles } from '@/lib/cities';
import { postJson, stripHtml, zonedToIso } from '@/lib/scrapers/http';
import type { RawEvent, Scraper } from '@/lib/scrapers/types';

// The GraphQL API behind ra.co's event listings. RA splits the world into areas (New York City is 8, Paris 44, all of
// Egypt 96), so this lists the area nearest the user's city.
const API = 'https://ra.co/graphql';
const HEADERS = { Referer: 'https://ra.co/events' };
// An area's center farther than this from the city is someone else's scene
const MAX_AREA_MILES = 40;
const AREAS_CACHE_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 100;
// Two weeks in NYC is about 450 listings, but EAS Hosting caps fetches per request (shared with every other source),
// so only the soonest 300 are fetched. RA won't return more than 100 per page.
const MAX_PAGES = 3;

const AREAS_QUERY = `{ countries { urlCode areas { id ianaTimeZone isCountry eventsCount location { latitude longitude } } } }`;

type Area = {
  id: string;
  ianaTimeZone: string;
  isCountry: boolean;
  eventsCount: number;
  // Null for country-wide areas, e.g. Egypt's
  location: { latitude: number | null; longitude: number | null } | null;
};
type AreasResponse = { data?: { countries: { urlCode: string; areas: Area[] }[] }; errors?: { message: string }[] };
type CountryArea = Area & { countryCode: string };

// Areas rarely change, so fetch the list once a day. On globalThis, like the events cache, so the dev server keeps it.
const store = globalThis as typeof globalThis & { __raAreas?: { at: number; areas: Promise<CountryArea[]> } };

function allAreas() {
  if (store.__raAreas && Date.now() - store.__raAreas.at < AREAS_CACHE_MS) return store.__raAreas.areas;
  const areas = postJson<AreasResponse>(API, { query: AREAS_QUERY }, HEADERS).then((response) => {
    if (!response.data) throw new Error(response.errors?.[0]?.message ?? 'No areas from ra.co');
    return response.data.countries.flatMap(({ urlCode, areas }) => areas.map((area) => ({ ...area, countryCode: urlCode })));
  });
  store.__raAreas = { at: Date.now(), areas };
  areas.catch(() => delete store.__raAreas);
  return areas;
}

// The nearest area with listings, or the country-wide one when the country has no area near the city (e.g. Egypt)
async function areaFor(city: City) {
  const areas = (await allAreas()).filter((area) => area.eventsCount > 0);
  const nearest = areas
    .flatMap(({ location, ...area }) =>
      location?.latitude != null && location.longitude != null
        ? [{ ...area, miles: distanceMiles(city, { latitude: location.latitude, longitude: location.longitude }) }]
        : [],
    )
    .sort((a, b) => a.miles - b.miles)[0];
  if (nearest && nearest.miles <= MAX_AREA_MILES) return nearest;
  return areas.find((area) => area.isCountry && area.countryCode === city.countryCode) ?? null;
}

const QUERY = `query Listings($filters: FilterInputDtoInput, $pageSize: Int, $page: Int) {
  eventListings(filters: $filters, pageSize: $pageSize, page: $page) {
    totalResults
    data {
      event {
        id title content startTime endTime contentUrl cost
        venue { name address area { name } location { latitude longitude } }
        images { filename }
        artists { name }
        genres { name }
      }
    }
  }
}`;

type RaEvent = {
  id: string;
  title: string;
  content: string | null;
  // Wall-clock time in the area's time zone with no offset, e.g. "2026-11-11T19:00:00.000"
  startTime: string;
  endTime: string | null;
  contentUrl: string;
  // Free text, e.g. "$20", "15-25", "Free" or ""
  cost: string | null;
  venue: {
    name: string;
    address: string | null;
    area: { name: string } | null;
    location: { latitude: number; longitude: number } | null;
  } | null;
  images: { filename: string }[] | null;
  artists: { name: string }[] | null;
  genres: { name: string }[] | null;
};

type RaResponse = {
  data?: { eventListings: { totalResults: number; data: { event: RaEvent }[] } };
  errors?: { message: string }[];
};

// "2026-11-11T19:00:00.000" → an ISO time
const toIso = (local: string, timeZone: string) => zonedToIso(local.slice(0, 10), local.slice(11, 16), timeZone);

// The lowest number in the cost text; null when it names none (0 when it says free)
function parseCost(cost: string | null) {
  if (!cost) return null;
  if (/free/i.test(cost)) return 0;
  const match = cost.match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

function toRawEvent(event: RaEvent, timeZone: string): RawEvent {
  const { venue } = event;
  const artists = (event.artists ?? []).map((artist) => artist.name);
  return {
    source: 'residentadvisor',
    sourceId: event.id,
    title: event.title,
    description: stripHtml(event.content ?? ''),
    startAt: toIso(event.startTime, timeZone),
    endAt: event.endTime ? toIso(event.endTime, timeZone) : null,
    venue: venue?.name ?? '',
    neighborhood: venue?.area?.name ?? '',
    latitude: venue?.location?.latitude ?? null,
    longitude: venue?.location?.longitude ?? null,
    imageUrl: event.images?.[0]?.filename ?? null,
    price: parseCost(event.cost),
    url: `https://ra.co${event.contentUrl}`,
    host: artists.slice(0, 3).join(', '),
    sourceCategories: ['Music', ...(event.genres ?? []).map((genre) => genre.name)],
  };
}

export const fetchResidentAdvisor: Scraper = async ({ city, from, to }) => {
  const area = await areaFor(city);
  if (!area) return [];
  // RA lists a multi-day event once per day, so keep the first of each
  const events = new Map<string, RawEvent>();
  const filters = { areas: { eq: Number(area.id) }, listingDate: { gte: dateOnly(from), lte: dateOnly(to) } };

  for (let page = 1; page <= MAX_PAGES; page++) {
    let response: RaResponse;
    try {
      response = await postJson<RaResponse>(
        API,
        { query: QUERY, variables: { filters, pageSize: PAGE_SIZE, page } },
        HEADERS,
      );
    } catch (error) {
      // Keep the pages already fetched
      if (page === 1) throw error;
      console.warn(`[events] residentadvisor stopped after ${page - 1} pages: ${error instanceof Error ? error.message : error}`);
      break;
    }
    if (!response.data) throw new Error(response.errors?.[0]?.message ?? 'No data from ra.co');

    const { data, totalResults } = response.data.eventListings;
    for (const { event } of data) {
      if (!events.has(event.id)) events.set(event.id, toRawEvent(event, area.ianaTimeZone));
    }
    if (data.length < PAGE_SIZE || page * PAGE_SIZE >= totalResults) break;
  }
  return [...events.values()];
};
