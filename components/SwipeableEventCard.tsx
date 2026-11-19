import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { EventCard } from '@/components/EventCard';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import type { EventItem } from '@/types/events';

type SwipeableEventCardProps = {
  event: EventItem;
  // Give only one of these for a one-way card in a vertical scroll: left-only on the Pinned list (archive),
  // right-only in its Archived section (pin again).
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  onPress?: () => void;
  // -1..1 drag progress, drives the screen backdrop
  swipeProgress?: SharedValue<number>;
  // Lets a mostly vertical drag scroll the list instead of swiping. Always on for one-way cards.
  inScrollView?: boolean;
};

// Kept low so the stack can be swiped through quickly: a short flick commits, and the card
// leaves fast because the next card only becomes swipeable once this one is gone.
const FLING_VELOCITY = 450;
const EXIT_MS = 130;
// One-way cards (the Pinned list) can only go one way, so they take a shorter drag, a softer flick and a quicker exit.
const ONE_WAY_FLING_VELOCITY = 250;
const ONE_WAY_EXIT_MS = 80;
const ONE_WAY_THRESHOLD_RATIO = 0.12;
const PANEL_GAP = 10;
const PANEL_ICON_SIZE = 28;

export function SwipeableEventCard({ event, onSwipeRight, onSwipeLeft, onPress, swipeProgress, inScrollView }: SwipeableEventCardProps) {
  const { width } = useWindowDimensions();
  const translateX = useSharedValue(0);
  const canSwipeRight = !!onSwipeRight;
  const canSwipeLeft = !!onSwipeLeft;
  const twoWay = canSwipeRight && canSwipeLeft;
  // Cards stop growing past CONTENT_MAX_WIDTH, so wide screens don't need a longer drag
  const threshold = Math.min(width, CONTENT_MAX_WIDTH) * (twoWay ? 0.22 : ONE_WAY_THRESHOLD_RATIO);
  const flingVelocity = twoWay ? FLING_VELOCITY : ONE_WAY_FLING_VELOCITY;
  const exitMs = twoWay ? EXIT_MS : ONE_WAY_EXIT_MS;

  const pan = Gesture.Pan()
    .activeOffsetX(twoWay ? [-10, 10] : canSwipeRight ? 6 : -6)
    .onUpdate((e) => {
      const x = e.translationX;
      translateX.value = twoWay ? x : canSwipeRight ? Math.max(0, x) : Math.min(0, x);
      swipeProgress?.set(Math.max(-1, Math.min(1, translateX.value / threshold)));
    })
    .onEnd((e) => {
      const toRight = translateX.value > threshold || (e.velocityX > flingVelocity && translateX.value > 20);
      const toLeft = translateX.value < -threshold || (e.velocityX < -flingVelocity && translateX.value < -20);

      if (toRight && onSwipeRight) {
        translateX.value = withTiming(width * 1.5, { duration: exitMs }, (finished) => {
          if (finished) scheduleOnRN(onSwipeRight);
        });
        swipeProgress?.set(withTiming(0, { duration: 300 }));
      } else if (toLeft && onSwipeLeft) {
        translateX.value = withTiming(-width * 1.5, { duration: exitMs }, (finished) => {
          if (finished) scheduleOnRN(onSwipeLeft);
        });
        swipeProgress?.set(withTiming(0, { duration: 300 }));
      } else {
        translateX.value = withSpring(0);
        swipeProgress?.set(withTiming(0, { duration: 200 }));
      }
    });
  // Cards in a scroll view (one-way ones always are) let a mostly vertical drag scroll instead
  if (!twoWay || inScrollView) pan.failOffsetY([-15, 15]);

  const tap =Gesture.Tap().onEnd((_e, success) => {
    if (success && onPress) scheduleOnRN(onPress);
  });

  const gesture = Gesture.Race(pan, tap);

  // One-way cards slide flat so the panel's edge stays parallel to the card
  const cardStyle =useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { rotate: `${twoWay ? interpolate(translateX.value, [-width, 0, width], [-6, 0, 6]) : 0}deg` },
    ],
  }));

  // Fills the space the card uncovers, leaving a small gap between the two
  const panelStyle = useAnimatedStyle(() => {
    const revealed = Math.max(0, Math.abs(translateX.value) - PANEL_GAP);
    return {
      width: revealed,
      opacity: interpolate(revealed, [0, PANEL_ICON_SIZE * 2], [0, 1], 'clamp'),
    };
  });

  return (
    <View>
      {twoWay ? null : canSwipeLeft ? (
        <Animated.View className="swipe-card__archive" style={panelStyle}>
          <Ionicons name="close" size={PANEL_ICON_SIZE} color="#262626" />
        </Animated.View>
      ) : (
        <Animated.View className="swipe-card__repin" style={panelStyle}>
          <Ionicons name="pin" size={PANEL_ICON_SIZE} color="#262626" />
        </Animated.View>
      )}
      <GestureDetector gesture={gesture}>
        <Animated.View style={cardStyle}>
          <EventCard event={event} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
