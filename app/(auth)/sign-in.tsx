import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentGradient } from '@/components/AccentGradient';
import { supabase } from '@/lib/supabase';
import { fetchRow, loadSignedInRow } from '@/lib/sync';
import { useAuthStore } from '@/store/auth';
import { useProfileStore } from '@/store/profile';

// Share of the screen height above the title, so the hero and form sit in the upper-middle rather than dead center
const HERO_OFFSET = 0.2;
// Supabase allows one code per email every 60 seconds
const RESEND_AFTER_S = 60;
// Supabase projects send 6-digit codes by default, and can be set to send up to 8
const MIN_CODE_LENGTH = 6;
const MAX_CODE_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Step = 'email' | 'code' | 'name';

const HERO: Record<Step, { title: string; subtitle: (email: string) => string }> = {
  email: { title: 'Find your next event', subtitle: () => 'Sign in with your email to get event recommendations' },
  code: { title: 'Check your email', subtitle: (email) => `Enter the code we sent to ${email}` },
  name: { title: 'Welcome!', subtitle: () => 'What should we call you?' },
};

// Supabase's messages are written for developers, so the common ones get friendlier wording
function friendly(message: string) {
  if (/rate limit|security purposes|only request this/i.test(message)) return 'Too many tries. Wait a minute, then try again.';
  if (/expired|invalid/i.test(message)) return "That code didn't work. Check it, or send a new one.";
  if (/network|fetch/i.test(message)) return "Couldn't connect. Check your internet and try again.";
  return message;
}

// Email sign-in in three steps: the email, the code sent to it, and (for a brand-new account) a first name
export default function SignInScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const signIn = useAuthStore((state) => state.signIn);
  const setName = useProfileStore((state) => state.setName);
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Seconds until another code can be sent
  const [resendIn, setResendIn] = useState(0);
  // The verified account, waiting for a first name
  const [newUserId, setNewUserId] = useState<string | null>(null);

  const trimmedEmail = email.trim().toLowerCase();
  const trimmedName = firstName.trim();
  const valid = {
    email: EMAIL_PATTERN.test(trimmedEmail),
    code: code.length >= MIN_CODE_LENGTH,
    name: trimmedName.length > 0,
  }[step];

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // Runs one step's network call, showing the spinner and any error
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (caught) {
      setError(friendly(caught instanceof Error ? caught.message : String(caught)));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      if (!supabase) throw new Error("Sign-in isn't set up yet: the Supabase keys are missing from .env.local.");
      const { error: sendError } = await supabase.auth.signInWithOtp({ email: trimmedEmail, options: { shouldCreateUser: true } });
      if (sendError) throw sendError;
      setCode('');
      setStep('code');
      setResendIn(RESEND_AFTER_S);
    });

  const verifyCode = () =>
    run(async () => {
      if (!supabase) return;
      const { data, error: verifyError } = await supabase.auth.verifyOtp({ email: trimmedEmail, token: code, type: 'email' });
      if (verifyError) throw verifyError;
      const userId = data.user?.id;
      if (!userId) throw new Error('Something went wrong. Try again.');
      const row = await fetchRow(userId);
      if (row) {
        // A returning user: their saved name, quiz answers and pins come with them
        signIn(userId, trimmedEmail, false);
        loadSignedInRow(row);
      } else {
        setNewUserId(userId);
        setStep('name');
      }
    });

  const finishName = () => {
    if (!newUserId || !trimmedName) return;
    // Shown on the Settings profile card
    setName(trimmedName);
    signIn(newUserId, trimmedEmail, true);
  };

  const submit = { email: sendCode, code: verifyCode, name: finishName }[step];
  const buttonLabel = { email: 'Send code', code: 'Sign in', name: 'Continue' }[step];
  const enabled = valid && !busy;

  const startOver = () => {
    // A verified but unnamed account stays signed in to Supabase until it finishes, so sign it out again
    if (step === 'name') void supabase?.auth.signOut();
    setStep('email');
    setCode('');
    setError(null);
    setNewUserId(null);
  };

  return (
    <ScrollView
      className="auth-screen"
      contentContainerClassName="auth-screen__content"
      contentContainerStyle={{ paddingTop: top + height * HERO_OFFSET, paddingBottom: bottom + 16 }}
      showsVerticalScrollIndicator={false}
      // Lifts the content above the keyboard, and dragging down hides the keyboard again.
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
      <View className="auth-screen__hero">
        <Text className="auth-screen__title">{HERO[step].title}</Text>
        <Text className="auth-screen__subtitle">{HERO[step].subtitle(trimmedEmail)}</Text>
      </View>
      {step === 'email' ? (
        <TextInput
          key="email"
          className="auth-screen__input"
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor="#6b7280"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          returnKeyType="go"
          onSubmitEditing={() => enabled && void submit()}
        />
      ) : step === 'code' ? (
        <TextInput
          key="code"
          className={code ? 'auth-screen__input auth-screen__input--code auth-screen__input--code-filled' : 'auth-screen__input auth-screen__input--code'}
          value={code}
          // Digits only, so a pasted "123 456" still works
          onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, MAX_CODE_LENGTH))}
          placeholder="Code"
          placeholderTextColor="#6b7280"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={MAX_CODE_LENGTH}
          autoFocus
          returnKeyType="go"
          onSubmitEditing={() => enabled && void submit()}
        />
      ) : (
        <TextInput
          key="name"
          className="auth-screen__input"
          value={firstName}
          onChangeText={setFirstName}
          placeholder="First name"
          placeholderTextColor="#6b7280"
          autoCapitalize="words"
          autoCorrect={false}
          autoComplete="given-name"
          textContentType="givenName"
          autoFocus
          returnKeyType="go"
          onSubmitEditing={() => enabled && void submit()}
        />
      )}
      {error ? <Text className="auth-screen__error">{error}</Text> : null}
      <Pressable
        className={enabled ? 'auth-screen__button' : 'auth-screen__button auth-screen__button--disabled'}
        disabled={!enabled}
        onPress={() => void submit()}>
        {enabled && <AccentGradient />}
        {busy ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text className={enabled ? 'auth-screen__button-label accent-label' : 'auth-screen__button-label'}>{buttonLabel}</Text>
        )}
      </Pressable>
      {step === 'code' ? (
        <View className="auth-screen__links">
          <Pressable className="auth-screen__link" onPress={startOver} hitSlop={8} disabled={busy}>
            <Text className="auth-screen__link-label">Use a different email</Text>
          </Pressable>
          <Pressable className="auth-screen__link" onPress={() => void sendCode()} hitSlop={8} disabled={busy || resendIn > 0}>
            <Text className={resendIn > 0 ? 'auth-screen__link-label auth-screen__link-label--muted' : 'auth-screen__link-label'}>
              {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}
