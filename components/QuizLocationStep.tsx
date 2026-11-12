import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { CitySuggestions } from '@/components/CitySuggestions';
import { DistanceSlider } from '@/components/DistanceSlider';
import { EditableField } from '@/components/EditableField';
import { PREFERENCE_FORMS } from '@/data/preferences';
import { useAddressSearch } from '@/hooks/useAddressSearch';
import type { PreferenceKey, PreferenceValues } from '@/types/preferences';

type QuizLocationStepProps = {
  /** The chosen city, or '' until one is picked from the suggestions */
  location: string;
  /** The chosen home address, or '' when none is picked (it's optional) */
  address: string;
  distance: string;
  onChange: (values: Partial<PreferenceValues>) => void;
  /** True while the address field has text that wasn't picked from the suggestions */
  onAddressPendingChange: (pending: boolean) => void;
};

const fieldFor = (key: PreferenceKey) => PREFERENCE_FORMS.location.fields.find((field) => field.key === key)!;
const ADDRESS_FIELD = fieldFor('address');
const LOCATION_FIELD = fieldFor('location');

// Works like the Location sheet in Settings: the slider stays put, and tapping a suggestion highlights it
// in the list (which stays open) instead of replacing the list. The city and the optional address each
// autofill from suggestions (address listed first); the list below the slider belongs to whichever field was typed in last.
export function QuizLocationStep({ location, address, distance, onChange, onAddressPendingChange }: QuizLocationStepProps) {
  const scrollOffset = useSharedValue(0);
  // What the fields show: the typed text, or the suggestion once one is tapped
  const [cityText, setCityText] = useState(location);
  const [addressText, setAddressText] = useState(address);
  // What the user last typed, and in which field. Picking a suggestion doesn't change it, so the list stays the same while the choice highlights.
  const [query, setQuery] = useState<{ field: 'location' | 'address'; text: string } | null>(null);
  const addressSearch = useAddressSearch(location);

  // Picking an address before a city fills the city in from that address.
  const fillCityFrom = async (place: { city: string; region?: string; countryCode?: string }) => {
    const city = await addressSearch.cityFor(place);
    if (!city) return;
    setCityText(city);
    onChange({ location: city });
  };

  return (
    <View className="shrink">
      <View className="settings-section__card">
        <EditableField
          field={ADDRESS_FIELD}
          value={addressText}
          isLast={false}
          multiline
          onChange={(value) => {
            setAddressText(value);
            setQuery({ field: 'address', text: value });
            // Only an address tapped in the suggestions counts, but leaving it empty is fine
            if (value !== address) onChange({ address: '' });
            onAddressPendingChange(value.trim() !== '' && value !== address);
          }}
        />
        <EditableField
          field={LOCATION_FIELD}
          value={cityText}
          isLast
          onChange={(value) => {
            addressSearch.markCityEdited();
            setCityText(value);
            setQuery({ field: 'location', text: value });
            // Same for the city, which is required
            if (value !== location) onChange({ location: '' });
          }}
        />
      </View>
      <DistanceSlider value={distance} onChange={(value) => onChange({ distance: value })} />
      {query?.field === 'location' ? (
        <CitySuggestions
          query={query.text}
          selected={location}
          scrollOffset={scrollOffset}
          fill={false}
          onSelect={(city) => {
            // Close the keyboard so the Continue button comes into view
            Keyboard.dismiss();
            setCityText(city);
            onChange({ location: city });
          }}
        />
      ) : query?.field === 'address' ? (
        <CitySuggestions
          // Remounts per field so one field's suggestions never flash under the other
          key="address"
          query={query.text}
          selected={address}
          scrollOffset={scrollOffset}
          fill={false}
          search={addressSearch.search}
          onSelect={(picked, suggestion) => {
            Keyboard.dismiss();
            setAddressText(picked);
            onChange({ address: picked });
            onAddressPendingChange(false);
            if (!location && suggestion.place) fillCityFrom(suggestion.place);
          }}
        />
      ) : null}
    </View>
  );
}
