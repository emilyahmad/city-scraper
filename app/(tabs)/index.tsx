import { useFocusEffect, useNavigation } from 'expo-router';
import type { BottomTabNavigationProp } from 'expo-router/tabs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { EmptyState } from '@/components/EmptyState';
import { EventDetailModal } from '@/components/EventDetailModal';
import { EventMap } from '@/components/EventMap';
import { EventStack } from '@/components/EventStack';
import { MapSearchBar } from '@/components/MapSearchBar';
import { SearchResults } from '@/components/SearchResults';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SwipeBackdrop } from '@/components/SwipeBackdrop';
import { GAP_ABOVE_TAB_BAR, TAB_BAR_HEIGHT } from '@/constants/layout';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useEventSearch } from '@/hooks/useEventSearch';
import { useEvents } from '@/hooks/useEvents';
import { isPast, useNow } from '@/hooks/useNow';
import { searchEvents } from '@/lib/search';
import { useEventsStore } from '@/store/events';
import type { EventItem } from '@/types/events';

const HEADER_HIDE_DELAY_MS = 3000;
const HEADER_SLIDE_DISTANCE = 24;
// The search bar's top padding, height and the gap below it, where search results start
const SEARCH_BAR_SPACE = 16 + 48 + 20;
// Pause after typing before showing results, with the loading dots in the meantime
const SEARCH_DELAY_MS = 400;

// Keeps events that are neither pinned nor archived
const unseenFilter = (pinned: EventItem[], archived: string[]) => {
  const seen = new Set([...pinned.map((event) => event.id), ...archived]);
  return (event: EventItem) => !seen.has(event.id);
};

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const swipeProgress = useSharedValue(0);
  const [recenterKey, setRecenterKey] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [focusCount, setFocusCount] = useState(0);
  const [promotedIds, setPromotedIds] = useState<string[]>([]);
  const headerProgress = useSharedValue(1);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  // While the search is in use, keep the header away so it doesn't cover the bar mid-typing
  const searchActive = searchFocused || searchQuery.trim() !== '';
  // Mirrors searchActive for the UI thread (bar opacity) and for showHeader, which must keep a stable identity
  const searchOpen = useSharedValue(0);
  const searchActiveRef = useRef(false);
  const centeredRef = useRef(true);
  const stackBottom = Math.max(insets.bottom - 6, 6) + TAB_BAR_HEIGHT + GAP_ABOVE_TAB_BAR;
  const { events, center, loading, error, refresh } = useEvents();
  const pinnedEvents = useEventsStore((state) => state.pinnedEvents);
  const archivedIds = useEventsStore((state) => state.archivedIds);
  const pin = useEventsStore((state) => state.pin);
  const archive = useEventsStore((state) => state.archive);
  // The feed only has events that hadn't started when it loaded, but it can sit open for hours, so ended ones drop out
  const now = useNow(events);

  // Unseen events as of when the feed loaded
  const loadedEvents = useMemo(() => {
    const { pinnedEvents: pinnedNow, archivedIds: archivedNow } = useEventsStore.getState();
    return events.filter(unseenFilter(pinnedNow, archivedNow));
  }, [events]);
  // Memoized with Set lookups so a big feed doesn't get rescanned on every render (e.g. each header show/hide)
  const feed = useMemo(() => {
    const isUnseen = unseenFilter(pinnedEvents, archivedIds);
    const baseFeed = loadedEvents.filter((event) => isUnseen(event) && !isPast(event, now));
    // Events picked from the map go first (latest on top), so the previous top card stays right underneath.
    const byId = new Map(baseFeed.map((event) => [event.id, event]));
    const promoted = promotedIds.flatMap((id) => byId.get(id) ?? []);
    const promotedSet = new Set(promotedIds);
    return [...promoted, ...baseFeed.filter((event) => !promotedSet.has(event.id))];
  }, [loadedEvents, pinnedEvents, archivedIds, promotedIds, now]);
  // Ranked by relevance
  const settledQuery = useDebouncedValue(searchQuery.trim(), SEARCH_DELAY_MS);
  const searchPending = searchQuery.trim() !== settledQuery;
  // Matches from the feed show right away and go first. The wider search (every event in the user's area, whatever
  // their interests and availability) adds the rest below once it arrives.
  const wideSearch = useEventSearch(settledQuery);
  const searchResults = useMemo(() => {
    const fromFeed = searchEvents(feed, settledQuery);
    const shown = new Set(fromFeed.map((event) => event.id));
    const isUnseen = unseenFilter(pinnedEvents, archivedIds);
    const extra =
      wideSearch.query === settledQuery ? wideSearch.events.filter((event) => !shown.has(event.id) && isUnseen(event) && !isPast(event, now)) : [];
    return [...fromFeed, ...extra];
  }, [feed, settledQuery, wideSearch, pinnedEvents, archivedIds, now]);
  const searchingMore = searchPending || wideSearch.loading;
  // Kept after closing so the modal still has the event while it slides away
  const [searchDetail, setSearchDetail] = useState<EventItem>();
  const [searchDetailOpen, setSearchDetailOpen] = useState(false);
  const openSearchDetail = (event: EventItem) => {
    setSearchDetail(event);
    setSearchDetailOpen(true);
  };
  const searchListTop = insets.top + SEARCH_BAR_SPACE;

  const topId = feed[0]?.id;

  // Swiping in the open details moves on to the next event; once none are left, go back to the map.
  if (detailOpen && !topId) setDetailOpen(false);

  // Bump on every visit to this tab so the header re-appears.
  useFocusEffect(useCallback(() => { setFocusCount((count) => count + 1); }, []));

  // Show the header, then hide it after a while. Each call restarts the countdown.
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showHeader = useCallback(() => {
    if (searchActiveRef.current) return;
    headerProgress.set(withTiming(1, { duration: 200 }));
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => headerProgress.set(withTiming(0, { duration: 400 })), HEADER_HIDE_DELAY_MS);
  }, [headerProgress]);

  // Opening the search pins the header away and keeps the bar fully visible until it closes
  useEffect(() => {
    searchActiveRef.current = searchActive;
    searchOpen.set(searchActive ? 1 : 0);
    if (searchActive) {
      clearTimeout(hideTimer.current);
      headerProgress.set(0);
    }
  }, [searchActive, searchOpen, headerProgress]);

  // The × button and the Explore tab: clear and close the search, then bring the header back as on any other interaction
  const closeSearch = useCallback(() => {
    searchActiveRef.current = false;
    Keyboard.dismiss();
    setSearchQuery('');
    setSearchFocused(false);
    showHeader();
  }, [showHeader]);

  // Pressing the Explore tab while searching goes back to the map
  const navigation = useNavigation<BottomTabNavigationProp<Record<string, undefined>>>();
  useEffect(
    () =>
      navigation.addListener('tabPress', () => {
        if (searchActiveRef.current) closeSearch();
      }),
    [navigation, closeSearch],
  );

  // Re-shows on tab focus, modal close and swipes.
  useEffect(() => {
    if (detailOpen) return;
    showHeader();
    return () => clearTimeout(hideTimer.current);
  }, [focusCount, detailOpen, topId, showHeader]);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerProgress.value,
    transform: [{ translateY: (1 - headerProgress.value) * -HEADER_SLIDE_DISTANCE }],
  }));
  // The search bar only takes taps once it's mostly faded in
  useAnimatedReaction(
    () => headerProgress.value < 0.5,
    (hidden, wasHidden) => {
      if (hidden !== wasHidden) scheduleOnRN(setHeaderHidden, hidden);
    },
  );
  // The search bar crossfades in as the header fades out, and stays fully visible while the search is open
  const searchStyle = useAnimatedStyle(() => ({ opacity: Math.max(searchOpen.value, 1 - headerProgress.value) }));

  // First tap brings the map back to the event; once it's centered, tapping again opens the details.
  const handleCardPress = () => {
    if (centeredRef.current) setDetailOpen(true);
    else setRecenterKey((key) => key + 1);
  };

  // Stable so the map's memoized pins don't re-render with every screen render.
  // Tapping the active pin is handled inside the map, so this only promotes other events.
  const handleSelectEvent = useCallback((id: string) => {
    setPromotedIds((ids) => [id, ...ids.filter((existing) => existing !== id)]);
  }, []);
  const handleCenteredChange = useCallback((centered: boolean) => {
    centeredRef.current = centered;
  }, []);
  const handleMapInteract = useCallback(() => {
    if (!detailOpen) showHeader();
  }, [detailOpen, showHeader]);

  const renderBody = () => {
    if (feed.length > 0) {
      return (
        <EventStack events={feed} swipeProgress={swipeProgress} onPressTop={handleCardPress} onPin={pin} onArchive={archive} />
      );
    }
    if (loading) {
      return <EmptyState title="Finding events near you" message="Checking Luma, Meetup, Eventbrite, Resident Advisor and more for events that fit your preferences." loading />;
    }
    if (error) {
      return <EmptyState icon="cloud-offline-outline" title="Couldn't load events" message={error} action={{ label: 'Try again', onPress: refresh }} />;
    }
    if (events.length === 0) {
      return (
        <EmptyState
          icon="calendar-clear-outline"
          title="No events match yet"
          message="Nothing fits your interests, availability and distance right now. Try adding interests or widening them in Settings."
          action={{ label: 'Refresh', onPress: refresh }}
        />
      );
    }
    return (
      <EmptyState
        icon="checkmark-circle-outline"
        title="You're all caught up"
        message="You've gone through every event for now. Check back soon for more."
      />
    );
  };

  return (
    <View className="discover-screen">
      <EventMap events={feed} activeId={feed[0]?.id} center={center} recenterKey={recenterKey} onSelect={handleSelectEvent} onCenteredChange={handleCenteredChange} onInteract={handleMapInteract} />
      <SwipeBackdrop progress={swipeProgress} />
      <View className="discover-screen__overlay"
        style={{ paddingTop: insets.top, paddingBottom: stackBottom }}
        pointerEvents="box-none">
        <View className="discover-screen__header">
          <Animated.View style={headerStyle} pointerEvents="none">
            <ScreenHeader title="Explore" subtitle={`${feed.length.toLocaleString('en-US')} ${feed.length === 1 ? 'new event' : 'new events'} discovered matching your interests, availability, location, and commutable distance`} lightSubtitle />
          </Animated.View>
        </View>
        {/* Hidden rather than unmounted while searching, so the stack comes back exactly as it was */}
        <View className="discover-screen__body" style={{ opacity: searchActive ? 0 : 1 }} pointerEvents={searchActive ? 'none' : 'auto'}>
          {renderBody()}
        </View>
      </View>
      {/* Its own layer after the header and stack, with the bar drawn last so the black results page can't cover it */}
      <View className="discover-screen__search-layer" pointerEvents="box-none">
        {searchActive && (
          <SearchResults
            query={searchQuery}
            results={searchResults}
            loading={searchPending || (searchingMore && (loading || searchResults.length === 0))}
            loadingMore={searchingMore}
            paddingTop={searchListTop}
            paddingBottom={stackBottom}
            onPress={openSearchDetail}
            onPin={pin}
            onArchive={archive}
          />
        )}
        <Animated.View className="discover-screen__search"
          style={[{ top: insets.top }, searchStyle]}
          pointerEvents={headerHidden || searchActive ? 'box-none' : 'none'}>
          <MapSearchBar value={searchQuery} onChangeText={setSearchQuery} onFocusChange={setSearchFocused} active={searchActive} onClose={closeSearch} />
        </Animated.View>
      </View>
      <EventDetailModal event={feed[0]} visible={detailOpen} onClose={() => setDetailOpen(false)} onPin={pin} onArchive={archive} advanceOnSwipe />
      <EventDetailModal
        event={searchDetail}
        visible={searchDetailOpen}
        onClose={() => setSearchDetailOpen(false)}
        onPin={pin}
        onArchive={archive}
      />
    </View>
  );
}
