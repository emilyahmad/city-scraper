import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { EventItem } from '@/types/events';

type LastArchive = {
  event: EventItem;
  // Archived from the Pinned page, so undoing pins it again
  wasPinned: boolean;
};

// One user's saved events
type UserEvents = {
  pinnedEvents: EventItem[];
  archivedIds: string[];
  hasNewPin: boolean;
};

const EMPTY_USER_EVENTS: UserEvents = { pinnedEvents: [], archivedIds: [], hasNewPin: false };

type EventsState = {
  // Who the top-level pinned/archived state belongs to; null when signed out or for data saved before per-user storage
  userId: string | null;
  // Saved events of users who aren't signed in, by user id
  users: Record<string, UserEvents>;
  // Whole events, not ids, because the scraped feed changes and a pinned event may no longer be in it
  pinnedEvents: EventItem[];
  archivedIds: string[];
  // True after a pin until the user opens the Pinned tab
  hasNewPin: boolean;
  // Most recent archive that can still be undone; not persisted
  lastArchive: LastArchive | null;
  pin: (event: EventItem) => void;
  // Removes the pin and archives the event
  unpin: (id: string) => void;
  clearNewPin: () => void;
  archive: (event: EventItem) => void;
  undoArchive: () => void;
  clearLastArchive: () => void;
  // Stashes the active user's events and loads another user's (null when signing out)
  switchUser: (userId: string | null) => void;
  // Testing only: deletes a signed-out user's saved events
  removeUser: (userId: string) => void;
  // Testing only: bring every event back into the feed
  reset: () => void;
};

export const useEventsStore = create<EventsState>()(
  persist(
    (set) => ({
      userId: null,
      users: {},
      pinnedEvents: [],
      archivedIds: [],
      hasNewPin: false,
      lastArchive: null,
      pin: (event) =>
        set((state) =>
          state.pinnedEvents.some((pinned) => pinned.id === event.id)
            ? state
            : { pinnedEvents: [...state.pinnedEvents, event], hasNewPin: true },
        ),
      clearNewPin: () => set({ hasNewPin: false }),
      // Unpinning archives the event too, so it doesn't come back into the feed
      unpin: (id) =>
        set((state) => {
          const event = state.pinnedEvents.find((pinned) => pinned.id === id);
          if (!event) return state;
          return {
            pinnedEvents: state.pinnedEvents.filter((pinned) => pinned.id !== id),
            archivedIds: state.archivedIds.includes(id) ? state.archivedIds : [...state.archivedIds, id],
            lastArchive: { event, wasPinned: true },
          };
        }),
      archive: (event) =>
        set((state) =>
          state.archivedIds.includes(event.id)
            ? state
            : { archivedIds: [...state.archivedIds, event.id], lastArchive: { event, wasPinned: false } },
        ),
      undoArchive: () =>
        set((state) => {
          const last = state.lastArchive;
          if (!last) return state;
          const alreadyPinned = state.pinnedEvents.some((pinned) => pinned.id === last.event.id);
          return {
            archivedIds: state.archivedIds.filter((archivedId) => archivedId !== last.event.id),
            pinnedEvents: last.wasPinned && !alreadyPinned ? [...state.pinnedEvents, last.event] : state.pinnedEvents,
            lastArchive: null,
          };
        }),
      clearLastArchive: () => set({ lastArchive: null }),
      switchUser: (userId) =>
        set((state) => {
          if (state.userId === userId) return state;
          const current: UserEvents = {
            pinnedEvents: state.pinnedEvents,
            archivedIds: state.archivedIds,
            hasNewPin: state.hasNewPin,
          };
          const users = state.userId ? { ...state.users, [state.userId]: current } : state.users;
          // Unowned data (from before per-user storage) goes to the next user who has nothing saved
          const next = userId ? (users[userId] ?? (state.userId === null ? current : EMPTY_USER_EVENTS)) : EMPTY_USER_EVENTS;
          return { userId, users, ...next, lastArchive: null };
        }),
      removeUser: (userId) =>
        set((state) => {
          const { [userId]: _removed, ...users } = state.users;
          return { users };
        }),
      reset: () => set({ ...EMPTY_USER_EVENTS, lastArchive: null }),
    }),
    {
      name: 'events',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ userId, users, pinnedEvents, archivedIds, hasNewPin }) => ({
        userId,
        users,
        pinnedEvents,
        archivedIds,
        hasNewPin,
      }),
      // Version 0 stored ids of the old sample events, which no longer exist. v2 stores events per user;
      // v1 data is left unowned so the next user to sign in claims it.
      version: 2,
      migrate: (persisted, version) => {
        const kept = version < 1 ? EMPTY_USER_EVENTS : (persisted as UserEvents);
        return { ...kept, userId: null, users: {} } as unknown as EventsState;
      },
    },
  ),
);
