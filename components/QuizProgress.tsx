import { View } from 'react-native';

import { AccentGradient } from '@/components/AccentGradient';

type QuizProgressProps = {
  steps: number;
  /** Zero-based index of the step being shown */
  current: number;
};

export function QuizProgress({ steps, current }: QuizProgressProps) {
  return (
    <View className="quiz-progress">
      {Array.from({ length: steps }, (_, index) => (
        <View key={index} className="quiz-progress__bar">
          {index <= current && <AccentGradient />}
        </View>
      ))}
    </View>
  );
}
