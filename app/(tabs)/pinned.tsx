import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { EventDetailModal } from '@/components/EventDetailModal';
import { PinnedGroupHeading } from '@/components/PinnedGroupHeading';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SwipeableEventCard } from '@/components/SwipeableEventCard';
import { images } from '@/constants/images';
import { isPast, useNow } from '@/hooks/useNow';
import { groupPinnedByInterest } from '@/lib/pinned';
import { useEventsStore } from '@/store/events';
import { usePreferencesStore } from '@/store/preferences';
import type { EventItem } from '@/types/events';

// Cards below an archived one glide up into the gap instead of jumping
const SHIFT_UP = LinearTransition.duration(140).easing(Easing.out(Easing.cubic));
// The Past and Archived sections' keys among the collapsed groups; no category uses them.
const PAST = 'Past';
const ARCHIVED = 'Archived';

export default function PinnedScreen() {
  const pinnedEvents = useEventsStore((state) => state.pinnedEvents);
  const archivedEvents = useEventsStore((state) => state.archivedEvents);
  const pin = useEventsStore((state) => state.pin);
  const unpin = useEventsStore((state) => state.unpin);
  const clearNewPin = useEventsStore((state) => state.clearNewPin);
  const clearAll = useEventsStore((state) => state.clearAll);
  const interests = usePreferencesStore((state) => state.values.interests);
  // Kept after closing so the modal still has the event while it slides away
  const [detailEvent, setDetailEvent] = useState<EventItem>();
  const [detailOpen, setDetailOpen] = useState(false);
  // Categories whose cards are hidden. Not saved, so next launch every group is open again and Past and Archived start closed.
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set([PAST, ARCHIVED]));
  // Pins move to Past once they end, including while the tab is open
  const now = useNow(pinnedEvents);
  const upcomingEvents = pinnedEvents.filter((event) => !isPast(event, now));
  // Most recently ended first
  const pastEvents = pinnedEvents.filter((event) => isPast(event, now)).sort((a, b) => b.endAt.localeCompare(a.endAt));

  const toggleGroup = (category: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(category)) next.add(category);
      return next;
    });

  const openDetail = (event: EventItem) => {
    setDetailEvent(event);
    setDetailOpen(true);
  };
  // Can't be undone, so it asks first. Alert has no buttons on web, so the browser's confirm stands in there.
  const confirmClearAll = () => {
    const message = 'This removes every pinned and archived event from this page. Cleared events won\'t come back into your feed.';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) clearAll();
      return;
    }
    Alert.alert('Clear all events?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear All', style: 'destructive', onPress: clearAll },
    ]);
  };

  const detailArchived = !!detailEvent && archivedEvents.some((event) => event.id === detailEvent.id);

  // Opening the tab counts as seeing the new pin
  useFocusEffect(
    useCallback(() => {
      clearNewPin();
    }, [clearNewPin]),
  );

  // Upcoming pins grouped by category, the user's interests first, then Past and Archived (newest first) at the bottom.
  const sections: { category: string; events: EventItem[]; archived?: boolean }[] = [
    ...groupPinnedByInterest(upcomingEvents, interests),
    ...(pastEvents.length ? [{ category: PAST, events: pastEvents }] : []),
    ...(archivedEvents.length ? [{ category: ARCHIVED, events: archivedEvents, archived: true }] : []),
  ];

  return (
    <SafeAreaView edges={['top']} className="tab-screen">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="tab-screen__content">
        <ScreenHeader title="Pinned" subtitle="Your saved events" />
        {upcomingEvents.length === 0 ? (
          <EmptyState
            icon={{ image: images.pinnedIcons }}
            title={pinnedEvents.length === 0 ? 'Nothing pinned yet' : 'No upcoming events'}
            message={
              pinnedEvents.length === 0
                ? 'Swipe right on an event to pin it and it will show up here.'
                : 'Your pinned events have all passed. Swipe right on an event to pin another.'
            }
          />
        ) : null}
        {sections.flatMap(({ category, events, archived }) => [
          <Animated.View key={`heading-${category}`} layout={SHIFT_UP} className="pinned-group__heading">
            <PinnedGroupHeading
              category={category}
              count={events.length}
              collapsed={collapsed.has(category)}
              onToggle={() => toggleGroup(category)}
            />
          </Animated.View>,
          ...(collapsed.has(category) ? [] : events).map((event) => (
            <Animated.View
              key={event.id}
              layout={SHIFT_UP}
              entering={FadeIn.duration(160)}
              exiting={FadeOut.duration(120)}
              className="pinned-item">
              {archived ? (
                // Swiping right pins it again, moving it up into its category
                <SwipeableEventCard event={event} onSwipeRight={() => pin(event)} onPress={() => openDetail(event)} />
              ) : (
                // Swiping left unpins and archives, so the event doesn't return to the feed. Past pins work the same way.
                <SwipeableEventCard event={event} onSwipeLeft={() => unpin(event.id)} onPress={() => openDetail(event)} />
              )}
            </Animated.View>
          )),
        ])}
        {sections.length > 0 && (
          <Animated.View layout={SHIFT_UP}>
            <Pressable className="pinned-clear" onPress={confirmClearAll} accessibilityRole="button">
              <Text className="pinned-clear__label">Clear All</Text>
            </Pressable>
          </Animated.View>
        )}
      </ScrollView>
      {/* A pinned event only offers swipe left (unpin and archive). An archived one also offers swipe right to pin
          it again; swiping it left just closes the sheet, since it is already archived. */}
      <EventDetailModal
        event={detailEvent}
        visible={detailOpen}
        onClose={() => setDetailOpen(false)}
        onPin={detailArchived ? pin : undefined}
        onArchive={(event) => (detailArchived ? undefined : unpin(event.id))}
      />
    </SafeAreaView>
  );
}
