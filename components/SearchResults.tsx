import { ScrollView, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, LinearTransition } from 'react-native-reanimated';

import { EmptyState } from '@/components/EmptyState';
import { LoadingDots } from '@/components/LoadingDots';
import { SwipeableEventCard } from '@/components/SwipeableEventCard';
import type { EventItem } from '@/types/events';

type SearchResultsProps = {
  query: string;
  // Already ranked
  results: EventItem[];
  // True while the feed is still being fetched or the typed query hasn't settled yet
  loading: boolean;
  // True while the wider search (beyond the feed) is still running, shown under the results found so far
  loadingMore: boolean;
  // Space above the list for the search bar, and below it for the tab bar
  paddingTop: number;
  paddingBottom: number;
  onPress: (event: EventItem) => void;
  onPin: (event: EventItem) => void;
  onArchive: (event: EventItem) => void;
};

// Same glide as the Pinned list when a card is swiped away
const SHIFT_UP = LinearTransition.duration(140).easing(Easing.out(Easing.cubic));

// Black page over the map listing search results like the Pinned tab. Swipe right pins, swipe left archives.
export function SearchResults({ query, results, loading, loadingMore, paddingTop, paddingBottom, onPress, onPin, onArchive }: SearchResultsProps) {
  const trimmed = query.trim();

  const renderContent = () => {
    if (!trimmed) return <Text className="search-results__hint">Search all events near you by name, venue, host or neighborhood</Text>;
    // Same loading bubble as the Explore page, instead of results for what was typed a moment ago
    if (loading) return <EmptyState title="Searching events" message={`Looking for events matching "${trimmed}".`} loading />;
    if (results.length === 0) {
      return <EmptyState icon="search-outline" title="No matching events" message={`No events near you match "${trimmed}".`} />;
    }
    return (
      <>
        {results.map((event) => (
          <Animated.View key={event.id} layout={SHIFT_UP} className="search-results__item">
            <SwipeableEventCard
              event={event}
              onSwipeRight={() => onPin(event)}
              onSwipeLeft={() => onArchive(event)}
              onPress={() => onPress(event)}
              inScrollView
            />
          </Animated.View>
        ))}
        {loadingMore && (
          <Animated.View layout={SHIFT_UP} className="search-results__more">
            <LoadingDots />
          </Animated.View>
        )}
      </>
    );
  };

  return (
    <Animated.View className="search-results" entering={FadeIn.duration(150)}>
      {/* Runtime padding goes on the content style alone: mixing it with a content class can drop one of them */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingTop, paddingBottom }}>
        <View className="search-results__content">{renderContent()}</View>
      </ScrollView>
    </Animated.View>
  );
}
