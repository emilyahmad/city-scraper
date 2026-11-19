import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { type SharedValue, ZoomIn, useAnimatedScrollHandler } from 'react-native-reanimated';

import { AccentGradient } from '@/components/AccentGradient';
import { SHEET_SAVE_OVERLAP } from '@/constants/layout';
import { ALL_INTERESTS, INTEREST_OPTIONS, RELATED_INTERESTS } from '@/data/preferences';

// Wrapped from RN's ScrollView (not Animated.ScrollView) so className keeps working under NativeWind.
const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);

const SUGGESTIONS_PER_TAP = 2;
const MAX_SEARCH_RESULTS = 12;
// The grid grows with new suggestions until it takes this share of the screen, then scrolls.
const MAX_HEIGHT_RATIO = 0.55;
// Room under the footer (e.g. the quiz's Finish button) once the grid is long enough to scroll
const FOOTER_GAP = 32;

type InterestChipsProps = {
  /** Comma-separated interests, the same format the preferences store uses */
  value: string;
  onChange: (value: string) => void;
  /** Mirrors the grid's scroll position so the sheet's swipe-to-close can tell when the grid is scrolled */
  scrollOffset: SharedValue<number>;
  /** Scrolls with the grid, on its own row below the last chip (e.g. a continue button). Without it, the grid runs under whatever sits below it. */
  footer?: ReactNode;
  /** Extra room below the footer, for when the grid runs to the screen's bottom edge (e.g. the safe-area inset) */
  bottomInset?: number;
};

const parseInterests = (value: string) =>
  value
    .split(',')
    .map((interest) => interest.trim())
    .filter(Boolean);

// Known interests (and any already on screen) containing the query, the ones that start with it first
function searchInterests(query: string, shown: string[]) {
  const needle = query.toLowerCase();
  return [...new Set([...shown, ...ALL_INTERESTS])]
    .filter((interest) => interest.toLowerCase().includes(needle))
    .sort((a, b) => Number(!a.toLowerCase().startsWith(needle)) - Number(!b.toLowerCase().startsWith(needle)))
    .slice(0, MAX_SEARCH_RESULTS);
}

// A typed interest as it's stored: commas would split it in the saved string, and the first letter is capitalized like the built-in ones
const cleanInterest = (text: string) => {
  const cleaned = text.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

export function InterestChips({ value, onChange, scrollOffset, footer, bottomInset = 0 }: InterestChipsProps) {
  const { height } = useWindowDimensions();
  // Tracked on the UI thread so scrolling never waits on the JS thread.
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollOffset.set(event.contentOffset.y);
  });
  const selected = parseInterests(value);
  // Keep interests saved before the chip picker existed visible, so they can still be removed.
  const [options, setOptions] = useState(() => [
    ...INTEREST_OPTIONS,
    ...selected.filter((interest) => !INTEREST_OPTIONS.includes(interest)),
  ]);
  // Only chips added after opening animate in, so the initial grid doesn't all pop at once.
  const [initialOptions] = useState(options);
  const [query, setQuery] = useState('');
  const typed = cleanInterest(query);
  // While searching, the grid shows matches instead of every option, plus the typed text itself when nothing matches it exactly.
  const results = typed ? searchInterests(typed, options) : null;
  const canAddTyped = typed !== '' && !results?.some((interest) => interest.toLowerCase() === typed.toLowerCase());

  // Adds the interest's chip if it isn't shown yet (one found by searching), then suggests similar interests right after it, skipping any already shown.
  const showWithSuggestions = (interest: string) => {
    const withChip = options.includes(interest) ? options : [...options, interest];
    const fresh = (RELATED_INTERESTS[interest] ?? [])
      .filter((related) => !withChip.includes(related))
      .slice(0, SUGGESTIONS_PER_TAP);
    const index = withChip.indexOf(interest) + 1;
    setOptions([...withChip.slice(0, index), ...fresh, ...withChip.slice(index)]);
  };

  const toggle = (interest: string) => {
    if (selected.includes(interest)) {
      onChange(selected.filter((item) => item !== interest).join(', '));
      return;
    }
    onChange([...selected, interest].join(', '));
    showWithSuggestions(interest);
  };

  // Picking a search result selects it and goes back to the full grid, where its chip now sits
  const pickResult = (interest: string) => {
    if (!selected.includes(interest)) toggle(interest);
    setQuery('');
  };

  const renderChip = (interest: string, animate: boolean, onPress: () => void) => {
    const isSelected = selected.includes(interest);
    const chip = (
      <Pressable className={isSelected ? 'interest-chip interest-chip--selected' : 'interest-chip'} onPress={onPress}>
        {isSelected && <AccentGradient />}
        <Text className={isSelected ? 'interest-chip__label accent-label' : 'interest-chip__label'}>{interest}</Text>
      </Pressable>
    );
    return animate ? (
      <Animated.View key={interest} entering={ZoomIn.duration(250)}>
        {chip}
      </Animated.View>
    ) : (
      <View key={interest}>{chip}</View>
    );
  };

  return (
    <>
      <View className="interest-search">
        <Ionicons name="search" size={18} color="#9ca3af" />
        <TextInput
          className="interest-search__input"
          value={query}
          onChangeText={setQuery}
          placeholder="Search or add an interest"
          placeholderTextColor="#6b7280"
          autoCorrect={false}
          returnKeyType="done"
          // Enter picks the best match, or adds what was typed
          onSubmitEditing={() => {
            const best = results?.[0];
            if (best && best.toLowerCase().startsWith(typed.toLowerCase())) pickResult(best);
            else if (canAddTyped) pickResult(typed);
          }}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={12} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color="#9ca3af" />
          </Pressable>
        ) : null}
      </View>
      <AnimatedScrollView
        keyboardShouldPersistTaps="handled"
        className="interest-chips"
        contentContainerClassName="interest-chips__content"
        style={
          footer
            ? { flexShrink: 1 }
            : { maxHeight: height * MAX_HEIGHT_RATIO + SHEET_SAVE_OVERLAP, marginBottom: -SHEET_SAVE_OVERLAP }
        }
        contentContainerStyle={{ paddingBottom: footer ? FOOTER_GAP + bottomInset : SHEET_SAVE_OVERLAP }}
        showsVerticalScrollIndicator={false}
        bounces
        overScrollMode="always"
        decelerationRate="normal"
        scrollEventThrottle={16}
        onScroll={onScroll}
      >
        {results ? (
          <>
            {results.map((interest) => renderChip(interest, false, () => pickResult(interest)))}
            {canAddTyped ? (
              <View key="add">
                <Pressable className="interest-chip interest-chip--add" onPress={() => pickResult(typed)}>
                  <Text className="interest-chip__label">Add “{typed}”</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        ) : (
          options.map((interest) => renderChip(interest, !initialOptions.includes(interest), () => toggle(interest)))
        )}
        {footer ? <View className="w-full">{footer}</View> : null}
      </AnimatedScrollView>
    </>
  );
}
