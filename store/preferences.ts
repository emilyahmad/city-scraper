import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PreferenceValues } from '@/types/preferences';

type PreferencesState = {
  // Who `values` belongs to; null when signed out or for data saved before per-user storage
  userId: string | null;
  // Saved preferences of users who aren't signed in, by user id
  users: Record<string, PreferenceValues>;
  values: PreferenceValues;
  setValues: (values: Partial<PreferenceValues>) => void;
  // Stashes the active user's preferences and loads another user's (null when signing out). `claimFrom` is another
  // local account whose preferences a brand-new account takes over when it has none of its own.
  switchUser: (userId: string | null, claimFrom?: string | null) => void;
  // Testing only: deletes a signed-out user's saved preferences
  removeUser: (userId: string) => void;
};

const DEFAULT_VALUES: PreferenceValues = {
  location: 'New York, NY',
  address: '',
  distance: '5',
  days: 'Fri, Sat, Sun',
  times: '6:00 PM - 10:00 PM',
  interests: 'Running, Movies, Finance',
  age: '',
  gender: '',
  culture: '',
  school: '',
  university: '',
  company: '',
};

// Fills in fields added after the values were saved
const withDefaults = (values: Partial<PreferenceValues>): PreferenceValues => ({ ...DEFAULT_VALUES, ...values });

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      userId: null,
      users: {},
      values: DEFAULT_VALUES,
      setValues: (values) => set((state) => ({ values: { ...state.values, ...values } })),
      switchUser: (userId, claimFrom) =>
        set((state) => {
          if (state.userId === userId) return state;
          let users = state.userId ? { ...state.users, [state.userId]: state.values } : state.users;
          const claimed = userId && !users[userId] && claimFrom ? users[claimFrom] : undefined;
          if (claimed && claimFrom) {
            const { [claimFrom]: _taken, ...rest } = users;
            users = rest;
          }
          // Unowned data (from before per-user storage) goes to the next user who has nothing saved
          const values = userId
            ? withDefaults(users[userId] ?? claimed ?? (state.userId === null ? state.values : DEFAULT_VALUES))
            : DEFAULT_VALUES;
          return { userId, users, values };
        }),
      removeUser: (userId) =>
        set((state) => {
          const { [userId]: _removed, ...users } = state.users;
          return { users };
        }),
    }),
    {
      name: 'preferences',
      storage: createJSONStorage(() => AsyncStorage),
      version: 3,
      // v1 added the optional home address. v2 stores preferences per user; older data is left unowned
      // so the next user to sign in claims it. v3 added age, gender and the optional culture, school, university and company.
      migrate: (persisted, version) => {
        const state = persisted as { values: Omit<PreferenceValues, 'address'> & { address?: string } };
        if (version < 1) state.values = { ...state.values, address: '' };
        if (version < 2) Object.assign(state, { userId: null, users: {} });
        if (version < 3) state.values = withDefaults(state.values);
        return state as PreferencesState;
      },
    },
  ),
);
