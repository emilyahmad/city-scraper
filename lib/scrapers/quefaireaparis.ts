import { fetchJson, zonedToIso } from '@/lib/scrapers/http';
import type { RawEvent, Scraper } from '@/lib/scrapers/types';

// "Que faire à Paris", the City of Paris's own event listings on its open data portal (opendata.paris.fr): concerts,
// exhibitions, workshops, talks and walks, most of them free. Only covers Paris and its inner suburbs.
const EXPORT = 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/exports/json';
const TIME_ZONE = 'Europe/Paris';
const KM_PER_MILE = 1.609;
// The whole window is one export, with no page limit. Its full descriptions would make it about 7 MB, so only the short
// summary (lead_text) is fetched.
const FIELDS = [
  'id',
  'url',
  'title',
  'lead_text',
  'date_start',
  'date_end',
  'occurrences',
  'lat_lon',
  'price_type',
  'price_detail',
  'qfap_tags',
  'address_name',
  'address_zipcode',
  'address_city',
  'cover_url',
  'contact_organisation_name',
];

type ParisEvent = {
  id: string;
  url: string;
  title: string;
  lead_text: string | null;
  date_start: string | null;
  date_end: string | null;
  // Every session as "start_end", separated by ";", e.g. "2027-05-22T15:00:00+02:00_2027-05-22T16:00:00+02:00". The
  // wall-clock part is Paris time, but the offsets (and date_start's) are often wrong, so only the wall clock is used.
  occurrences: string | null;
  lat_lon: { lat: number; lon: number } | null;
  // "gratuit", "gratuit sous condition" or "payant"
  price_type: string | null;
  // HTML, e.g. "<p>Tarif plein : 20€</p><p>Tarif -28 ans : 5€</p>"
  price_detail: string | null;
  // e.g. "Concert;Enfants;Spectacle musical"
  qfap_tags: string | null;
  address_name: string | null;
  address_zipcode: string | null;
  address_city: string | null;
  cover_url: string | null;
  contact_organisation_name: string | null;
};

// The site's tags in English, so categorize and the interest matcher (both English) understand them. Each one keeps
// the French original next to it.
const TAGS: Record<string, string> = {
  Concert: 'Music | Concert',
  'Spectacle musical': 'Music | Musical',
  Festival: 'Festival',
  Théâtre: 'Theater',
  Humour: 'Comedy',
  Cirque: 'Circus | Theater',
  Danse: 'Dance',
  Expo: 'Art | Exhibition',
  'Art contemporain': 'Art | Contemporary Art',
  Peinture: 'Art | Painting',
  Photo: 'Photography',
  Ecrans: 'Movies | Film',
  Littérature: 'Books | Literature',
  Conférence: 'Talk | Lecture',
  Atelier: 'Workshop',
  Histoire: 'History',
  'Balade urbaine': 'Walking Tour | Outdoors',
  Nature: 'Nature | Outdoors',
  Sport: 'Sports | Fitness',
  Santé: 'Health & Wellness',
  Nuit: 'Nightlife | Party',
  Numérique: 'Technology',
  Enfants: 'Kids | Family',
  Solidarité: 'Volunteering | Community',
  Salon: 'Fair',
  Loisirs: 'Leisure',
};

// "Concert;Expo" → ["Music", "Concert", "Art", "Exhibition", "Expo"]. Translations can repeat an original ("Concert"),
// so repeats are dropped.
const tagsFor = (tags: string | null) => [
  ...new Set(
    (tags ?? '')
      .split(';')
      .map((tag) => tag.trim())
      .filter(Boolean)
      .flatMap((tag) => (TAGS[tag] ? [...TAGS[tag].split(' | '), tag] : [tag])),
  ),
];

// "2027-05-22T15:00:00+02:00" → the same wall-clock time in Paris, as an ISO string
const parisTime = (local: string) => zonedToIso(local.slice(0, 10), local.slice(11, 16), TIME_ZONE);

// The first session that hasn't ended by `from` and starts by `to`. Without a session list, the listing's own dates
// count only when they're a single session (same day): a months-long exhibition has no start time to show or check
// against the user's availability, so it's left out.
function nextSession({ occurrences, date_start, date_end }: ParisEvent, from: Date, to: Date) {
  const sessions = occurrences
    ? occurrences.split(';').map((session) => session.split('_'))
    : date_start && date_end && date_start.slice(0, 10) === date_end.slice(0, 10)
      ? [[date_start, date_end]]
      : [];
  for (const [start, end] of sessions) {
    if (!start) continue;
    const startAt = parisTime(start);
    const endAt = end ? parisTime(end) : null;
    if (new Date(endAt ?? startAt) > from && new Date(startAt) <= to) return { startAt, endAt };
  }
  return null;
}

// The lowest price in the detail text ("Tarif plein : 20€ … 5€" → 5). Free listings are 0; "free with conditions"
// (e.g. on booking) is too, since it costs nothing.
function priceFor({ price_type, price_detail }: ParisEvent) {
  if (price_type?.startsWith('gratuit')) return 0;
  const amounts = [...(price_detail ?? '').matchAll(/(\d+(?:[.,]\d+)?)\s*€/g)].map((match) => Number(match[1].replace(',', '.')));
  return amounts.length ? Math.min(...amounts) : null;
}

// "75017" → "Paris 17e", the way Parisians name arrondissements; other towns keep their name
function neighborhoodFor({ address_zipcode, address_city }: ParisEvent) {
  const arrondissement = address_zipcode?.match(/^750(\d\d)$/)?.[1];
  if (arrondissement) return `Paris ${Number(arrondissement)}${arrondissement === '01' ? 'er' : 'e'}`;
  return address_city ?? '';
}

export const fetchQueFaireAParis: Scraper = async ({ latitude, longitude, radiusMiles, from, to }) => {
  const where = [
    `date_end >= '${from.toISOString()}'`,
    `date_start <= '${to.toISOString()}'`,
    `within_distance(lat_lon, geom'POINT(${longitude} ${latitude})', ${Math.ceil(radiusMiles * KM_PER_MILE)}km)`,
  ].join(' AND ');
  const params = new URLSearchParams({ where, select: FIELDS.join(',') });
  const listings = await fetchJson<ParisEvent[]>(`${EXPORT}?${params}`);

  return listings.flatMap((event): RawEvent[] => {
    const session = nextSession(event, from, to);
    if (!session || !event.lat_lon) return [];
    return [
      {
        source: 'quefaireaparis',
        sourceId: event.id,
        title: event.title,
        description: event.lead_text ?? '',
        startAt: session.startAt,
        endAt: session.endAt,
        venue: event.address_name ?? '',
        neighborhood: neighborhoodFor(event),
        latitude: event.lat_lon.lat,
        longitude: event.lat_lon.lon,
        imageUrl: event.cover_url,
        price: priceFor(event),
        url: event.url,
        host: event.contact_organisation_name ?? event.address_name ?? '',
        sourceCategories: tagsFor(event.qfap_tags),
      },
    ];
  });
};
