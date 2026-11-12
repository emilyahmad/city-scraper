import { postJson, stripHtml, zonedToIso } from '@/lib/scrapers/http';
import type { RawEvent, Scraper } from '@/lib/scrapers/types';

// The GraphQL API behind ra.co's event listings. Area 8 is New York, so this is an NYC-only source.
const API = 'https://ra.co/graphql';
const NYC_AREA = 8;
const TIME_ZONE = 'America/New_York';
const PAGE_SIZE = 100;
// Two weeks in NYC is about 450 listings, but EAS Hosting caps fetches per request (shared with every other source),
// so only the soonest 300 are fetched. RA won't return more than 100 per page.
const MAX_PAGES = 3;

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
  // Wall-clock New York time with no offset, e.g. "2026-11-11T19:00:00.000"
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

// "2026-11-11T19:00:00.000" → an ISO time in New York
const toIso = (local: string) => zonedToIso(local.slice(0, 10), local.slice(11, 16), TIME_ZONE);

// The lowest number in the cost text; null when it names none (0 when it says free)
function parseCost(cost: string | null) {
  if (!cost) return null;
  if (/free/i.test(cost)) return 0;
  const match = cost.match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

function toRawEvent(event: RaEvent): RawEvent {
  const { venue } = event;
  const artists = (event.artists ?? []).map((artist) => artist.name);
  return {
    source: 'residentadvisor',
    sourceId: event.id,
    title: event.title,
    description: stripHtml(event.content ?? ''),
    startAt: toIso(event.startTime),
    endAt: event.endTime ? toIso(event.endTime) : null,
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

export const fetchResidentAdvisor: Scraper = async ({ from, to }) => {
  // RA lists a multi-day event once per day, so keep the first of each
  const events = new Map<string, RawEvent>();
  const filters = { areas: { eq: NYC_AREA }, listingDate: { gte: dateOnly(from), lte: dateOnly(to) } };

  for (let page = 1; page <= MAX_PAGES; page++) {
    let response: RaResponse;
    try {
      response = await postJson<RaResponse>(
        API,
        { query: QUERY, variables: { filters, pageSize: PAGE_SIZE, page } },
        { Referer: 'https://ra.co/events/us/newyork' },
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
      if (!events.has(event.id)) events.set(event.id, toRawEvent(event));
    }
    if (data.length < PAGE_SIZE || page * PAGE_SIZE >= totalResults) break;
  }
  return [...events.values()];
};
