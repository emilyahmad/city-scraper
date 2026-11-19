import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { TONE_GRADIENTS } from '@/constants/tones';
import type { EventTone } from '@/types/events';

type ToneGradientProps = {
  tone: EventTone;
};

// Fills its parent with the tone's glow. expo-linear-gradient has no radial or mesh gradients, so the
// soft mesh look is layered from linear ones: the vertical body, a second hue blooming from the
// bottom-right corner, a glow on both sides, and a white sheen along the top edge.
export function ToneGradient({ tone }: ToneGradientProps) {
  const { vertical, bloom, side } = TONE_GRADIENTS[tone];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={vertical} locations={[0, 0.38, 0.8, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={[`${bloom}cc`, `${bloom}55`, `${bloom}00`]}
        locations={[0, 0.3, 0.65]}
        start={{ x: 1, y: 1 }}
        end={{ x: 0.2, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[`${side}99`, `${side}26`, `${side}00`, `${side}00`, `${side}26`, `${side}99`]}
        locations={[0, 0.12, 0.3, 0.7, 0.88, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient colors={['#ffffff73', '#ffffff00']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
    </View>
  );
}
