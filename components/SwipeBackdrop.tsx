import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

type SwipeBackdropProps = {
  // -1 (fully swiped to archive) to 1 (fully swiped to pin); 0 when idle
  progress: SharedValue<number>;
};

const PIN_COLORS = ['rgba(168, 230, 184, 0)', 'rgba(168, 230, 184, 0.55)'] as const;
const ARCHIVE_COLORS = ['rgba(255, 184, 205, 0)', 'rgba(255, 184, 205, 0.55)'] as const;

// Colour wash over the map that grows from the bottom edge while a card is dragged.
export function SwipeBackdrop({ progress }: SwipeBackdropProps) {
  const pinStyle = useAnimatedStyle(() => ({ opacity: Math.max(progress.get(), 0) }));
  const archiveStyle = useAnimatedStyle(() => ({ opacity: Math.max(-progress.get(), 0) }));

  return (
    <>
      <Animated.View pointerEvents="none" className="swipe-backdrop" style={pinStyle}>
        <LinearGradient colors={PIN_COLORS} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View pointerEvents="none" className="swipe-backdrop" style={archiveStyle}>
        <LinearGradient colors={ARCHIVE_COLORS} style={{ flex: 1 }} />
      </Animated.View>
    </>
  );
}
