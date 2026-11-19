import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

type PinnedGroupHeadingProps = {
  category: string;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
};

// A pinned category's heading; tapping it shows or hides the group's cards. The chevron turns to point at the state.
export function PinnedGroupHeading({ category, count, collapsed, onToggle }: PinnedGroupHeadingProps) {
  const rotation = useSharedValue(collapsed ? -90 : 0);
  useEffect(() => {
    rotation.set(withTiming(collapsed ? -90 : 0, { duration: 180 }));
  }, [collapsed, rotation]);
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  return (
    <Pressable
      className="pinned-group__toggle"
      onPress={onToggle}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
      accessibilityLabel={`${category}, ${count} ${count === 1 ? 'event' : 'events'}`}>
      <Text className="pinned-group__title">{category}</Text>
      <Text className="pinned-group__count">{count}</Text>
      <Animated.View style={chevronStyle} className="pinned-group__chevron">
        <Ionicons name="chevron-down" size={18} color="#a3a3a3" />
      </Animated.View>
    </Pressable>
  );
}
