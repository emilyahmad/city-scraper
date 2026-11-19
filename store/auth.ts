import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useEventsStore } from '@/store/events';
import { usePreferencesStore } from '@/store/preferences';

// Loads the user's own pins, archives and preferences (or clears them when signing out). `claimFrom` is a local
// account whose data a brand-new account takes over (see legacyUserId).
function switchUserData(userId: string | null, claimFrom?: string | null) {
  useEventsStore.getState().switchUser(userId, claimFrom);
  usePreferencesStore.getState().switchUser(userId, claimFrom);
}

type AuthState = {
  /** The signed-in user's Supabase user id, or null when signed out. The session itself is kept by lib/supabase.ts. */
  userId: string | null;
  /** The signed-in user's email */
  email: string | null;
  /** True once the signed-in user has finished the preferences quiz */
  onboarded: boolean;
  /** Ids of every user who has finished the quiz on this device, so returning users skip it */
  onboardedUsers: string[];
  /** Emails of the accounts that have signed in on this device, by user id, for the admin list */
  emails: Record<string, string>;
  /**
   * Before email sign-in, accounts were first names (e.g. "emily") kept only on the device. The one signed in at the
   * upgrade is remembered here, and the first brand-new email account to sign in takes over its data and quiz answers.
   */
  legacyUserId: string | null;
  /** Called once the email code checks out. `isNew` means the account has nothing saved in the database yet. */
  signIn: (userId: string, email: string, isNew: boolean) => void;
  completeOnboarding: () => void;
  signOut: () => void;
  /** Testing only: deletes a user's saved data on this device, signing them out first if needed */
  deleteUser: (userId: string) => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      userId: null,
      email: null,
      onboarded: false,
      onboardedUsers: [],
      emails: {},
      legacyUserId: null,
      signIn: (userId, email, isNew) => {
        const { legacyUserId, onboardedUsers } = get();
        const claimFrom = isNew ? legacyUserId : null;
        switchUserData(userId, claimFrom);
        // A claimed account brings its finished quiz along
        const onboarded = onboardedUsers.includes(userId) || (!!claimFrom && onboardedUsers.includes(claimFrom));
        set((state) => ({
          userId,
          email,
          onboarded,
          onboardedUsers: onboarded && !state.onboardedUsers.includes(userId) ? [...state.onboardedUsers, userId] : state.onboardedUsers,
          emails: { ...state.emails, [userId]: email },
          legacyUserId: claimFrom ? null : state.legacyUserId,
        }));
      },
      completeOnboarding: () => {
        const { userId, onboardedUsers } = get();
        set({
          onboarded: true,
          onboardedUsers: userId && !onboardedUsers.includes(userId) ? [...onboardedUsers, userId] : onboardedUsers,
        });
      },
      signOut: () => {
        if (get().userId === null) return;
        switchUserData(null);
        set({ userId: null, email: null, onboarded: false });
      },
      deleteUser: (userId) => {
        const { userId: current, signOut } = get();
        if (current === userId) signOut();
        useEventsStore.getState().removeUser(userId);
        usePreferencesStore.getState().removeUser(userId);
        set((state) => {
          const { [userId]: _removed, ...emails } = state.emails;
          return {
            onboardedUsers: state.onboardedUsers.filter((id) => id !== userId),
            emails,
            legacyUserId: state.legacyUserId === userId ? null : state.legacyUserId,
          };
        });
      },
    }),
    {
      name: 'auth',
      storage: createJSONStorage(() => AsyncStorage),
      // v2 keyed pins and preferences by first name. v3 signs in with email: everyone is signed out once, and the
      // first-name account that was signed in is kept as legacyUserId for the next new email account to claim.
      version: 3,
      migrate: (persisted, version) => {
        const saved = (persisted ?? {}) as { firstName?: string | null; onboardedUsers?: string[] };
        const legacyUserId = version === 2 && saved.firstName ? saved.firstName.trim().toLowerCase() : null;
        return {
          userId: null,
          email: null,
          onboarded: false,
          onboardedUsers: version === 2 ? (saved.onboardedUsers ?? []) : [],
          emails: {},
          legacyUserId,
        } as unknown as AuthState;
      },
    },
  ),
);

export type Account = {
  id: string;
  /** The email, or the first name for an account from before email sign-in */
  label: string;
  onboarded: boolean;
  signedIn: boolean;
};

/**
 * Testing only: every user with data on this device. There is no account list, so it is pieced
 * together from the per-user stores.
 */
export function useAccounts(): Account[] {
  const currentId = useAuthStore((state) => state.userId);
  const onboardedUsers = useAuthStore((state) => state.onboardedUsers);
  const emails = useAuthStore((state) => state.emails);
  const eventUsers = useEventsStore((state) => state.users);
  const preferenceUsers = usePreferencesStore((state) => state.users);
  const ids = new Set([...onboardedUsers, ...Object.keys(eventUsers), ...Object.keys(preferenceUsers)]);
  if (currentId) ids.add(currentId);
  return [...ids]
    .map((id) => ({ id, label: emails[id] ?? id, onboarded: onboardedUsers.includes(id), signedIn: id === currentId }))
    .sort((a, b) => a.label.localeCompare(b.label));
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
