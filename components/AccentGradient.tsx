import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';

import { ACCENT_GRADIENT } from '@/constants/tones';

// Fills its parent with the app's green-to-blue accent. Put it first so it sits behind the content,
// in a parent with overflow-hidden so the parent's rounding clips it.
export function AccentGradient() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={ACCENT_GRADIENT}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={StyleSheet.absoluteFill}
    />
  );
}
