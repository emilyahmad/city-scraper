import { geocodeAddress } from '@/lib/addresses';
import { audienceProfile } from '@/lib/audience';
import { bySpecificity } from '@/lib/categorize';
import { type City, geocodeCity, type Coordinates } from '@/lib/cities';
import { currencyFor } from '@/lib/currency';
import { nearbyEvents, rankEvents } from '@/lib/ranking';
import { scrapeEvents } from '@/lib/scrapers';
import { searchEvents } from '@/lib/search';
import type { EventItem } from '@/types/events';

// How far ahead the feed looks
const WINDOW_DAYS = 14;
const DEFAULT_DISTANCE_MILES = 5;

// Saved locations rarely change, so remember where they are
const locations = new Map<string, Coordinates | City | null>();

async function locate<T extends Coordinates>(key: string, geocode: () => Promise<T | null>): Promise<T | null> {
  if (!locations.has(key)) locations.set(key, await geocode());
  return (locations.get(key) as T | null | undefined) ?? null;
}

// Every event is near the user's city, so it's shown in that city's time and its prices are in that city's currency
const localize = (events: EventItem[], city: City) => {
  const currency = currencyFor(city.countryCode);
  return events.map((event) => ({ ...event, timeZone: city.timeZone, currency }));
};

// GET /api/events?location=&address=&distance=&days=&times=&interests=&age=&gender=&culture=&school=&university=&company=&q=
// Takes the saved preference strings as they are, scrapes every source and returns the events that fit, best first.
// With `q`, it's a search instead: sources search for the query, and every event within the distance and window that
// matches it is returned, whatever the user's interests and availability (events explicitly not for them still aren't).
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const location = params.get('location')?.trim() ?? '';
  const address = params.get('address')?.trim() ?? '';
  const city = location ? await locate(`city:${location}`, () => geocodeCity(location)) : null;
  if (!city) return Response.json({ error: `Couldn't find "${location}". Try a different city.` }, { status: 400 });

  // Distances are measured from the optional home address, falling back to the city center if it can't be found.
  const home = address ? await locate(`address:${address}`, () => geocodeAddress(address).catch(() => null)) : null;
  const center = home ?? city;

  const distance = Number(params.get('distance'));
  const radiusMiles = distance > 0 ? distance : DEFAULT_DISTANCE_MILES;
  const interests = (params.get('interests') ?? '')
    .split(',')
    .map((interest) => interest.trim())
    .filter(Boolean);
  const from = new Date();
  const to = new Date(from.getTime() + WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const audience = audienceProfile({
    age: params.get('age') ?? '',
    gender: params.get('gender') ?? '',
    culture: params.get('culture') ?? '',
    school: params.get('school') ?? '',
    university: params.get('university') ?? '',
    company: params.get('company') ?? '',
  });

  const { timeZone } = city;
  // Where the feed is centered, so the map can start there even when nothing matches
  const where = { latitude: center.latitude, longitude: center.longitude };

  const query = params.get('q')?.trim() ?? '';
  if (query) {
    const { events, statuses } = await scrapeEvents({ ...where, city, radiusMiles, interests: [query], from, to });
    const nearby = nearbyEvents(events, { center, radiusMiles, audience, until: to, timeZone });
    return Response.json({ events: localize(searchEvents(nearby, query), city), center: where, sources: statuses });
  }

  // Sources only search for the first few interests, so the niche ones go first
  const { events, statuses } = await scrapeEvents({ ...where, city, radiusMiles, interests: bySpecificity(interests), from, to });
  const ranked = rankEvents(events, {
    center,
    radiusMiles,
    days: params.get('days') ?? '',
    times: params.get('times') ?? '',
    interests,
    audience,
    until: to,
    timeZone,
  });

  return Response.json({ events: localize(ranked, city), center: where, sources: statuses });
}
