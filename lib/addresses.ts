import type { CitySuggestion, Coordinates } from '@/lib/cities';

// Photon (komoot) is a free, keyless OpenStreetMap geocoder built for search-as-you-type,
// which Open-Meteo (cities only) and Nominatim (no autocomplete allowed) aren't.
const ENDPOINT = 'https://photon.komoot.io/api/';
const MAX_RESULTS = 4;

type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_id: number;
    type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    city?: string;
    state?: string;
    postcode?: string;
    countrycode?: string;
  };
};

async function fetchFeatures(query: string, limit: number, near?: Coordinates | null, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query, limit: String(limit), lang: 'en' });
  // Only street addresses and streets, not businesses, cities or regions
  params.append('layer', 'house');
  params.append('layer', 'street');
  if (near) {
    params.set('lat', String(near.latitude));
    params.set('lon', String(near.longitude));
  }
  const response = await fetch(`${ENDPOINT}?${params}`, { signal });
  if (!response.ok) return [];
  const data: { features?: PhotonFeature[] } = await response.json();
  return data.features ?? [];
}

// "350 5th Avenue, New York, 10118": the value saved to the address preference and geocoded again by the API.
function toLabel({ properties: p }: PhotonFeature) {
  const street = p.street ? [p.housenumber, p.street].filter(Boolean).join(' ') : p.name;
  return [street, p.city ?? p.district, p.postcode].filter(Boolean).join(', ');
}

// Suggestions for a partly typed address, biased toward `near` (the chosen city) when given.
export async function searchAddresses(query: string, near?: Coordinates | null, signal?: AbortSignal): Promise<CitySuggestion[]> {
  // Fetches extra because several places often share one address (e.g. a building and the shops in it)
  const features = await fetchFeatures(query, MAX_RESULTS * 3, near, signal);
  const seen = new Set<string>();
  const suggestions: CitySuggestion[] = [];

  for (const feature of features) {
    const label = toLabel(feature);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    const p = feature.properties;
    const city = p.city ?? p.district;
    suggestions.push({
      id: p.osm_id,
      label,
      detail: [p.housenumber ? 'Address' : 'Street', [p.district, p.state, p.countrycode].filter(Boolean).join(', ')]
        .filter(Boolean)
        .join(' · '),
      place: city ? { city, region: p.state, countryCode: p.countrycode } : undefined,
    });
    if (suggestions.length === MAX_RESULTS) break;
  }
  return suggestions;
}

// Turns a saved address label back into coordinates.
export async function geocodeAddress(label: string): Promise<Coordinates | null> {
  const [feature] = await fetchFeatures(label, 1);
  if (!feature) return null;
  const [longitude, latitude] = feature.geometry.coordinates;
  return { latitude, longitude };
}
