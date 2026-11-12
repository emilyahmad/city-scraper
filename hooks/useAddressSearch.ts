import { useEffect, useRef, useState } from 'react';

import { searchAddresses } from '@/lib/addresses';
import { type Coordinates, findCity, geocodeCity } from '@/lib/cities';

type Place = { city: string; region?: string; countryCode?: string };

/**
 * Address search for a form that also has a city field (the quiz's location step and the Location sheet in Settings).
 * `city` is the chosen city, or '' while none is picked. Address suggestions favor streets there.
 */
export function useAddressSearch(city: string) {
  // Kept with the city it belongs to, so a stale one is ignored after the city changes.
  const [geocoded, setGeocoded] = useState<{ city: string; center: Coordinates | null } | null>(null);
  const cityCenter = geocoded?.city === city ? geocoded.center : null;

  useEffect(() => {
    if (!city) return;
    let cancelled = false;
    geocodeCity(city)
      .then((center) => !cancelled && setGeocoded({ city, center }))
      .catch(() => {
        // Offline: address suggestions just aren't biased
      });
    return () => {
      cancelled = true;
    };
  }, [city]);

  // Bumped on every keystroke in the city field, so a city filled in from an address never overwrites newer typing
  const cityEdits = useRef(0);

  return {
    search: (text: string, signal: AbortSignal) => searchAddresses(text, cityCenter, signal),
    /** Call on every keystroke in the city field */
    markCityEdited: () => {
      cityEdits.current += 1;
    },
    /**
     * The city label (in the same format as one tapped in the city list) for a picked address's place, or null
     * when it can't be found or the city field was typed in since.
     */
    cityFor: async (place: Place) => {
      const edits = cityEdits.current;
      const found = await findCity(place.city, place.region, place.countryCode).catch(() => null);
      return found && cityEdits.current === edits ? found.label : null;
    },
  };
}
