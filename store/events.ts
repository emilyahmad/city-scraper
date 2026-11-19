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
  // The archived events themselves, newest first, for the Pinned page's Archived section. Capped, unlike
  // archivedIds (which keeps every archived event out of the feed), since swiping left adds one each time.
  archivedEvents: EventItem[];
  hasNewPin: boolean;
};

const EMPTY_USER_EVENTS: UserEvents = { pinnedEvents: [], archivedIds: [], archivedEvents: [], hasNewPin: false };
const MAX_ARCHIVED_EVENTS = 100;

const addArchived = (events: EventItem[], event: EventItem) =>
  [event, ...events.filter((archived) => archived.id !== event.id)].slice(0, MAX_ARCHIVED_EVENTS);

type EventsState = {
  // Who the top-level pinned/archived state belongs to; null when signed out or for data saved before per-user storage
  userId: string | null;
  // Saved events of users who aren't signed in, by user id
  users: Record<string, UserEvents>;
  // Whole events, not ids, because the scraped feed changes and a pinned event may no longer be in it
  pinnedEvents: EventItem[];
  archivedIds: string[];
  archivedEvents: EventItem[];
  // True after a pin until the user opens the Pinned tab
  hasNewPin: boolean;
  // Most recent archive that can still be undone; not persisted
  lastArchive: LastArchive | null;
  // Also takes an event out of the archive, so pinning an archived event moves it back
  pin: (event: EventItem) => void;
  // Removes the pin and archives the event
  unpin: (id: string) => void;
  clearNewPin: () => void;
  archive: (event: EventItem) => void;
  undoArchive: () => void;
  clearLastArchive: () => void;
  // Empties the Pinned page: removes every pin and the Archived list. Their ids stay archived so they don't return to the feed.
  clearAll: () => void;
  // Stashes the active user's events and loads another user's (null when signing out). `claimFrom` is another local
  // account whose events a brand-new account takes over when it has none of its own.
  switchUser: (userId: string | null, claimFrom?: string | null) => void;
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
      archivedEvents: [],
      hasNewPin: false,
      lastArchive: null,
      pin: (event) =>
        set((state) =>
          state.pinnedEvents.some((pinned) => pinned.id === event.id)
            ? state
            : {
                pinnedEvents: [...state.pinnedEvents, event],
                archivedIds: state.archivedIds.filter((id) => id !== event.id),
                archivedEvents: state.archivedEvents.filter((archived) => archived.id !== event.id),
                hasNewPin: true,
                // Undoing an earlier archive of this event would no longer make sense
                lastArchive: state.lastArchive?.event.id === event.id ? null : state.lastArchive,
              },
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
            archivedEvents: addArchived(state.archivedEvents, event),
            lastArchive: { event, wasPinned: true },
          };
        }),
      archive: (event) =>
        set((state) =>
          state.archivedIds.includes(event.id)
            ? state
            : {
                archivedIds: [...state.archivedIds, event.id],
                archivedEvents: addArchived(state.archivedEvents, event),
                lastArchive: { event, wasPinned: false },
              },
        ),
      undoArchive: () =>
        set((state) => {
          const last = state.lastArchive;
          if (!last) return state;
          const alreadyPinned = state.pinnedEvents.some((pinned) => pinned.id === last.event.id);
          return {
            archivedIds: state.archivedIds.filter((archivedId) => archivedId !== last.event.id),
            archivedEvents: state.archivedEvents.filter((archived) => archived.id !== last.event.id),
            pinnedEvents: last.wasPinned && !alreadyPinned ? [...state.pinnedEvents, last.event] : state.pinnedEvents,
            lastArchive: null,
          };
        }),
      clearLastArchive: () => set({ lastArchive: null }),
      clearAll: () =>
        set((state) => {
          const archivedIds = new Set(state.archivedIds);
          const newIds = state.pinnedEvents.map((event) => event.id).filter((id) => !archivedIds.has(id));
          return {
            pinnedEvents: [],
            archivedEvents: [],
            archivedIds: [...state.archivedIds, ...newIds],
            hasNewPin: false,
            lastArchive: null,
          };
        }),
      switchUser: (userId, claimFrom) =>
        set((state) => {
          if (state.userId === userId) return state;
          const current: UserEvents = {
            pinnedEvents: state.pinnedEvents,
            archivedIds: state.archivedIds,
            archivedEvents: state.archivedEvents,
            hasNewPin: state.hasNewPin,
          };
          let users = state.userId ? { ...state.users, [state.userId]: current } : state.users;
          const claimed = userId && !users[userId] && claimFrom ? users[claimFrom] : undefined;
          if (claimed && claimFrom) {
            const { [claimFrom]: _taken, ...rest } = users;
            users = rest;
          }
          // Unowned data (from before per-user storage) goes to the next user who has nothing saved
          const next = userId
            ? (users[userId] ?? claimed ?? (state.userId === null ? current : EMPTY_USER_EVENTS))
            : EMPTY_USER_EVENTS;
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
      partialize: ({ userId, users, pinnedEvents, archivedIds, archivedEvents, hasNewPin }) => ({
        userId,
        users,
        pinnedEvents,
        archivedIds,
        archivedEvents,
        hasNewPin,
      }),
      // Version 0 stored ids of the old sample events, which no longer exist. v2 stores events per user;
      // v1 data is left unowned so the next user to sign in claims it. v3 keeps archived events whole;
      // earlier archives only have ids, so they stay out of the feed but can't be listed.
      version: 3,
      migrate: (persisted, version) => {
        type Saved = Partial<UserEvents> & { userId?: string | null; users?: Record<string, Partial<UserEvents>> };
        let saved = persisted as Saved;
        if (version < 2) saved = { ...(version < 1 ? EMPTY_USER_EVENTS : saved), userId: null, users: {} };
        const withArchived = (events: Partial<UserEvents>): UserEvents => ({ ...EMPTY_USER_EVENTS, ...events });
        const users = Object.fromEntries(
          Object.entries(saved.users ?? {}).map(([id, events]) => [id, withArchived(events)]),
        );
        return { ...withArchived(saved), userId: saved.userId ?? null, users } as unknown as EventsState;
      },
    },
  ),
);
