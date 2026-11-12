import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useEventsStore } from '@/store/events';
import { usePreferencesStore } from '@/store/preferences';

/** Sign-in only asks for a first name, so it doubles as the user id. Swap for Clerk's user id later. */
export const toUserId = (firstName: string) => firstName.trim().toLowerCase();

// Loads the user's own pins, archives and preferences (or clears them when signing out)
function switchUserData(userId: string | null) {
  useEventsStore.getState().switchUser(userId);
  usePreferencesStore.getState().switchUser(userId);
}

type AuthState = {
  /** The signed-in user's first name, or null when signed out */
  firstName: string | null;
  /** True once the signed-in user has finished the preferences quiz */
  onboarded: boolean;
  /** Ids of every user who has finished the quiz on this device, so returning users skip it */
  onboardedUsers: string[];
  signIn: (firstName: string) => void;
  completeOnboarding: () => void;
  signOut: () => void;
  /** Testing only: deletes a user's saved data on this device, signing them out first if needed */
  deleteUser: (userId: string) => void;
};

// Local stand-in for Clerk: swap signIn/signOut for Clerk's session once it is set up.
export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      firstName: null,
      onboarded: false,
      onboardedUsers: [],
      signIn: (firstName) => {
        const userId = toUserId(firstName);
        switchUserData(userId);
        set({ firstName, onboarded: get().onboardedUsers.includes(userId) });
      },
      completeOnboarding: () => {
        const { firstName, onboardedUsers } = get();
        const userId = firstName === null ? null : toUserId(firstName);
        set({
          onboarded: true,
          onboardedUsers: userId && !onboardedUsers.includes(userId) ? [...onboardedUsers, userId] : onboardedUsers,
        });
      },
      signOut: () => {
        switchUserData(null);
        set({ firstName: null, onboarded: false });
      },
      deleteUser: (userId) => {
        const { firstName, signOut } = get();
        if (firstName !== null && toUserId(firstName) === userId) signOut();
        useEventsStore.getState().removeUser(userId);
        usePreferencesStore.getState().removeUser(userId);
        set((state) => ({ onboardedUsers: state.onboardedUsers.filter((id) => id !== userId) }));
      },
    }),
    {
      name: 'auth',
      storage: createJSONStorage(() => AsyncStorage),
      // v2 keys pins and preferences by user. Older sessions are signed out once; the next sign-in
      // claims the data saved before then.
      version: 2,
      migrate: () => ({ firstName: null, onboarded: false, onboardedUsers: [] }) as unknown as AuthState,
    },
  ),
);

export type Account = {
  id: string;
  onboarded: boolean;
  signedIn: boolean;
};

/**
 * Testing only: every user with data on this device. There is no account list, so it is pieced
 * together from the per-user stores.
 */
export function useAccounts(): Account[] {
  const firstName = useAuthStore((state) => state.firstName);
  const onboardedUsers = useAuthStore((state) => state.onboardedUsers);
  const eventUsers = useEventsStore((state) => state.users);
  const preferenceUsers = usePreferencesStore((state) => state.users);
  const currentId = firstName === null ? null : toUserId(firstName);
  const ids = new Set([...onboardedUsers, ...Object.keys(eventUsers), ...Object.keys(preferenceUsers)]);
  if (currentId) ids.add(currentId);
  return [...ids].sort().map((id) => ({ id, onboarded: onboardedUsers.includes(id), signedIn: id === currentId }));
}

/** False until the saved session has been read from AsyncStorage, so the app doesn't flash the sign-in page. */
export function useAuthHydrated() {
  const [hydrated, setHydrated] = useState(useAuthStore.persist.hasHydrated());
  useEffect(() => {
    const unsubscribe = useAuthStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useAuthStore.persist.hasHydrated());
    return unsubscribe;
  }, []);
  return hydrated;
}
