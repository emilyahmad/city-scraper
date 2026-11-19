import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentGradient } from '@/components/AccentGradient';
import { AboutFields } from '@/components/AboutFields';
import { InterestChips } from '@/components/InterestChips';
import { QuizAvailabilityStep } from '@/components/QuizAvailabilityStep';
import { QuizLocationStep } from '@/components/QuizLocationStep';
import { QuizProgress } from '@/components/QuizProgress';
import { ScreenHeader } from '@/components/ScreenHeader';
import { QUIZ_STEPS } from '@/data/quiz';
import { aboutError } from '@/lib/audience';
import { hasEmptySlotDays, hasOverlappingSlots } from '@/lib/times';
import { useAuthStore } from '@/store/auth';
import { usePreferencesStore } from '@/store/preferences';
import type { PreferenceValues } from '@/types/preferences';

// Starts blank so nothing is pre-selected, except a sensible distance and evening hours.
const INITIAL_ANSWERS: PreferenceValues = {
  location: '',
  address: '',
  distance: '5',
  days: '',
  times: '6:00 PM - 10:00 PM',
  interests: '',
  age: '',
  gender: '',
  culture: '',
  school: '',
  university: '',
  company: '',
};

export default function QuizScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const setValues = usePreferencesStore((state) => state.setValues);
  const completeOnboarding = useAuthStore((state) => state.completeOnboarding);
  const signOut = useAuthStore((state) => state.signOut);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<PreferenceValues>(INITIAL_ANSWERS);
  // An address is typed but no suggestion has been picked for it yet
  const [addressPending, setAddressPending] = useState(false);
  const interestsScroll = useSharedValue(0);
  // The About step only scrolls when its content doesn't fit (a small phone, or the keyboard is open),
  // so on most screens it stays put instead of sliding under the heading.
  const [aboutHeights, setAboutHeights] = useState({ frame: 0, content: 0 });

  const step = QUIZ_STEPS[stepIndex];
  const isLast = stepIndex === QUIZ_STEPS.length - 1;
  // On the About and Interests steps the button scrolls with the content, which runs to the screen's bottom edge
  // instead of being cut off above the padding. That padding goes inside the scroll content instead.
  const buttonScrolls = step.id === 'about' || isLast;
  const update = (values: Partial<PreferenceValues>) => setAnswers((current) => ({ ...current, ...values }));

  // Same rules as the settings sheets: an age and gender, a city, at least one day, and at least one interest.
  // The address is optional, but a typed one has to be picked from the suggestions too.
  const blocker = {
    about: aboutError(answers),
    location: !answers.location ? 'Select a suggested city' : addressPending ? 'Select a suggested address' : null,
    availability:
      !answers.days.trim() || hasEmptySlotDays(answers.times)
        ? 'Select a day'
        : hasOverlappingSlots(answers.days, answers.times)
          ? 'Timeslots overlap'
          : null,
    interests: answers.interests.trim() ? null : 'Select an interest',
  }[step.id];

  const next = () => {
    if (!isLast) return setStepIndex(stepIndex + 1);
    setValues(answers);
    completeOnboarding();
  };

  // On the first step, Back returns to sign-in: clearing the session lets the root guards route there.
  const back = () => (stepIndex === 0 ? signOut() : setStepIndex(stepIndex - 1));

  const button = (
    <Pressable
      className={blocker ? 'quiz-screen__button quiz-screen__button--disabled' : 'quiz-screen__button'}
      disabled={blocker !== null}
      onPress={next}>
      {blocker === null && <AccentGradient />}
      <Text className={blocker === null ? 'quiz-screen__button-label accent-label' : 'quiz-screen__button-label'}>{blocker ?? (isLast ? 'Finish' : 'Continue')}</Text>
    </Pressable>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="quiz-screen"
      style={{ paddingTop: top + 12, paddingBottom: buttonScrolls ? 0 : bottom + 16 }}>
      <View className="quiz-screen__column">
      <QuizProgress steps={QUIZ_STEPS.length} current={stepIndex} />
      <View className="quiz-screen__top">
        <Pressable className="quiz-screen__back" hitSlop={12} onPress={back}>
          <Text className="quiz-screen__back-label">Back</Text>
        </Pressable>
        <Text className="quiz-screen__count">
          {stepIndex + 1} of {QUIZ_STEPS.length}
        </Text>
      </View>
      <View className="mt-4">
        <ScreenHeader title={step.title} subtitle={step.subtitle} />
      </View>
      {/* Keyed by step so each page starts fresh (scroll position, open pickers). */}
      <View key={step.id} className="quiz-screen__body">
        {step.id === 'about' ? (
          <ScrollView
            className="shrink"
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={aboutHeights.content > aboutHeights.frame}
            onLayout={(event) => {
              const frame = event.nativeEvent.layout.height;
              setAboutHeights((current) => ({ ...current, frame }));
            }}
            onContentSizeChange={(_, content) => setAboutHeights((current) => ({ ...current, content }))}
            contentContainerStyle={{ paddingBottom: bottom + 16 }}>
            <AboutFields values={answers} onChange={update} />
            {button}
          </ScrollView>
        ) : step.id === 'location' ? (
          <QuizLocationStep
            location={answers.location}
            address={answers.address}
            distance={answers.distance}
            onChange={update}
            onAddressPendingChange={setAddressPending}
          />
        ) : step.id === 'availability' ? (
          <QuizAvailabilityStep days={answers.days} times={answers.times} onChange={update} />
        ) : (
          <InterestChips value={answers.interests} scrollOffset={interestsScroll} onChange={(interests) => update({ interests })} footer={button} bottomInset={bottom + 16} />
        )}
      </View>
      {buttonScrolls ? null : button}
      </View>
    </KeyboardAvoidingView>
  );
}
