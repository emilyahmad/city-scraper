import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// The project URL and publishable (anon) key, from .env.local. Both are safe to bundle into the app: row level security
// (supabase/migrations) is what keeps each user's data private.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Null until the keys are set, in which case the app runs on its local data alone, as it did before the database
export const supabase = url && key
  ? createClient(url, key, {
      auth: {
        // Web's static export renders on the server first, where there's no AsyncStorage
        storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

// Sessions are only refreshed while the app is open, so stop the timer in the background and catch up on return
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
