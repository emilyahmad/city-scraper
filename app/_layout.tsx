import '@/global.css';

import { DeviceType, getDeviceTypeAsync } from 'expo-device';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { lockAsync, OrientationLock } from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { startSync } from '@/lib/sync';
import { useAuthHydrated, useAuthStore } from '@/store/auth';

// app.json allows every orientation so tablets can rotate and use split view; phones stay portrait,
// where the map, card stack and tab bar fit. Not needed on web, where the window can be any shape.
if (Platform.OS !== 'web') {
  getDeviceTypeAsync()
    .then((type) => (type === DeviceType.PHONE ? lockAsync(OrientationLock.PORTRAIT_UP) : undefined))
    .catch(() => {});
}

// Mirrors each user's data to Supabase when its keys are set (see lib/sync.ts); otherwise the app stays local-only
void startSync();

const APP_THEME = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: '#121214', card: '#121214' },
};

export default function RootLayout() {
  const hydrated = useAuthHydrated();
  const signedIn = useAuthStore((state) => state.userId !== null);
  const onboarded = useAuthStore((state) => state.onboarded);

  // Wait for the saved session so a returning user doesn't see the sign-in page for a moment.
  if (!hydrated) return null;

  return (
    <GestureHandlerRootView className="flex-1">
      <ThemeProvider value={APP_THEME}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#121214' } }}>
          <Stack.Protected guard={!signedIn}>
            {/* Sign-in only appears by replacing the quiz (Back) or the tabs (sign out), so animate it like going back. */}
            <Stack.Screen name="(auth)/sign-in" options={{ animationTypeForReplace: 'pop' }} />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && !onboarded}>
            <Stack.Screen name="(auth)/quiz" options={{ gestureEnabled: false }} />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && onboarded}>
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
