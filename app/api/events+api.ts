import { geocodeAddress } from '@/lib/addresses';
import { audienceProfile } from '@/lib/audience';
import { bySpecificity } from '@/lib/categorize';
import { geocodeCity, type Coordinates } from '@/lib/cities';
import { rankEvents } from '@/lib/ranking';
import { scrapeEvents } from '@/lib/scrapers';

// How far ahead the feed looks
const WINDOW_DAYS = 14;
const DEFAULT_DISTANCE_MILES = 5;

// Saved locations rarely change, so remember their coordinates
const locations = new Map<string, Coordinates | null>();

async function locate(key: string, geocode: () => Promise<Coordinates | null>) {
  if (!locations.has(key)) locations.set(key, await geocode());
  return locations.get(key) ?? null;
}

// GET /api/events?location=&address=&distance=&days=&times=&interests=&age=&gender=&culture=&school=&university=&company=
// Takes the saved preference strings as they are, scrapes every source and returns the events that fit, best first.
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

  // Sources only search for the first few interests, so the niche ones go first
  const { events, statuses } = await scrapeEvents({ ...center, radiusMiles, interests: bySpecificity(interests), from, to });
  const ranked = rankEvents(events, {
    center,
    radiusMiles,
    days: params.get('days') ?? '',
    times: params.get('times') ?? '',
    interests,
    audience: audienceProfile({
      age: params.get('age') ?? '',
      gender: params.get('gender') ?? '',
      culture: params.get('culture') ?? '',
      school: params.get('school') ?? '',
      university: params.get('university') ?? '',
      company: params.get('company') ?? '',
    }),
    until: to,
  });

  return Response.json({ events: ranked, sources: statuses });
}
