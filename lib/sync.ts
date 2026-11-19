import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';
import { useEventsStore } from '@/store/events';
import { usePreferencesStore } from '@/store/preferences';
import { useProfileStore } from '@/store/profile';
import type { EventItem } from '@/types/events';
import type { PreferenceValues } from '@/types/preferences';

// Keeps the signed-in user's data (preferences, pins, archives, profile) in their row of Supabase's user_data table,
// so it follows their email account to any phone.
//
// The stores stay what the app runs on, offline included, and every change is pushed shortly after. On sign-in and
// whenever the app comes back to the foreground, the row is compared with this device's copy: if the row changed since
// this device last synced (e.g. on another phone), it's loaded into the stores; otherwise this device's copy is pushed.
// When both changed, the row wins.

const PUSH_DELAY_MS = 1500;
// When each user's data last matched their row on this device (the row's updated_at), by user id
const SYNCED_KEY = 'supabase-synced';

type Row = {
  user_id: string;
  // Kept for the column the first migration created; the same as display_name
  first_name: string;
  display_name: string;
  onboarded: boolean;
  preferences: PreferenceValues;
  pinned_events: EventItem[];
  archived_ids: string[];
  archived_events: EventItem[];
  updated_at?: string;
};

// The user whose row the stores are mirrored to. Null while signed out or switching, so a push never sends one user's
// data to another's account.
let connected: string | null = null;
// Set while copying the row into the stores, so that copy isn't pushed straight back
let applying = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
// Connecting and disconnecting run one at a time, in order
let queue: Promise<void> = Promise.resolve();

const enqueue = (task: () => Promise<void>) => {
  queue = queue.then(task).catch((error: unknown) => console.warn(`[sync] ${error instanceof Error ? error.message : error}`));
  return queue;
};

async function syncedAt(userId: string): Promise<string | null> {
  const saved = await AsyncStorage.getItem(SYNCED_KEY);
  return saved ? ((JSON.parse(saved) as Record<string, string>)[userId] ?? null) : null;
}

async function setSyncedAt(userId: string, at: string) {
  const saved = await AsyncStorage.getItem(SYNCED_KEY);
  await AsyncStorage.setItem(SYNCED_KEY, JSON.stringify({ ...(saved ? JSON.parse(saved) : {}), [userId]: at }));
}

function currentRow(userId: string): Row {
  const { pinnedEvents, archivedIds, archivedEvents } = useEventsStore.getState();
  const name = useProfileStore.getState().name;
  return {
    user_id: userId,
    first_name: name,
    display_name: name,
    onboarded: useAuthStore.getState().onboarded,
    preferences: usePreferencesStore.getState().values,
    pinned_events: pinnedEvents,
    archived_ids: archivedIds,
    archived_events: archivedEvents,
  };
}

async function push() {
  clearTimeout(pushTimer);
  pushTimer = undefined;
  const userId = connected;
  if (!supabase || !userId) return;
  const { data, error } = await supabase.from('user_data').upsert(currentRow(userId)).select('updated_at').single();
  // Nothing is lost: the next change, or the app coming back to the foreground, pushes everything again
  if (error) return console.warn(`[sync] push failed: ${error.message}`);
  await setSyncedAt(userId, data.updated_at);
}

function schedulePush() {
  if (!connected || applying) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), PUSH_DELAY_MS);
}

function applyRow(row: Row) {
  applying = true;
  try {
    usePreferencesStore.getState().setValues(row.preferences);
    useProfileStore.getState().setName(row.display_name);
    useEventsStore.setState({ pinnedEvents: row.pinned_events, archivedIds: row.archived_ids, archivedEvents: row.archived_events });
    if (row.onboarded && !useAuthStore.getState().onboarded) useAuthStore.getState().completeOnboarding();
  } finally {
    applying = false;
  }
}

// Brings the stores and the row in line, whichever changed
async function reconcile(userId: string) {
  if (!supabase) return;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  // The session ran out or was revoked: sign out locally too, so the user signs in again
  if (!session || session.user.id !== userId) {
    useAuthStore.getState().signOut();
    return;
  }
  const { data: row, error } = await supabase.from('user_data').select('*').eq('user_id', userId).maybeSingle<Row>();
  if (error) throw error;
  // Signed out (or someone else signed in) while this was running
  if (useAuthStore.getState().userId !== userId) return;
  connected = userId;
  const lastSynced = await syncedAt(userId);
  // Changed elsewhere since this device last synced, or never synced here (a new phone, or the first sign-in after
  // the upgrade to email)
  if (row?.updated_at && (lastSynced === null || row.updated_at > lastSynced)) {
    clearTimeout(pushTimer);
    pushTimer = undefined;
    applyRow(row);
    await setSyncedAt(userId, row.updated_at);
  } else await push();
}

/** The signed-in user's row, or null for a brand-new account. Used by the sign-in screen right after the code checks out. */
export async function fetchRow(userId: string) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('user_data').select('*').eq('user_id', userId).maybeSingle<Row>();
  if (error) throw error;
  return data;
}

/**
 * Loads a returning user's row into the stores straight after signIn, before the first render, so they go to their
 * feed instead of flashing the quiz while the regular sync catches up.
 */
export function loadSignedInRow(row: Row) {
  applyRow(row);
  if (row.updated_at) void setSyncedAt(row.user_id, row.updated_at);
}

export type { Row as UserDataRow };

/** Testing only (AdminModal): deletes the signed-in user's row, before their local data is deleted. */
export async function deleteSignedInUserData() {
  const userId = useAuthStore.getState().userId;
  if (!supabase || !userId) return;
  connected = null;
  clearTimeout(pushTimer);
  pushTimer = undefined;
  const { error } = await supabase.from('user_data').delete().eq('user_id', userId);
  if (error) console.warn(`[sync] delete failed: ${error.message}`);
}

// Resolves once a persisted store has loaded from AsyncStorage
const hydrated = (store: { persist: { hasHydrated: () => boolean; onFinishHydration: (done: () => void) => () => void } }) =>
  new Promise<void>((resolve) => {
    if (store.persist.hasHydrated()) return resolve();
    const unsubscribe = store.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });

let started = false;

/** Starts syncing once every store has loaded, so defaults are never pushed over saved data. Does nothing without Supabase keys. */
export async function startSync() {
  if (started || !supabase) return;
  const client = supabase;
  started = true;
  await Promise.all([useAuthStore, usePreferencesStore, useEventsStore, useProfileStore].map(hydrated));

  let userId = useAuthStore.getState().userId;
  if (userId) void enqueue(() => reconcile(userId!));

  useAuthStore.subscribe((state) => {
    if (state.userId === userId) return schedulePush();
    const previous = userId;
    userId = state.userId;
    // switchUser has already swapped the stores to the new user, so stop pushing to the old account right away. A change
    // made in the last moment before signing out is still saved on the device, and goes up when that user next signs in.
    connected = null;
    clearTimeout(pushTimer);
    pushTimer = undefined;
    const next = userId;
    void enqueue(async () => {
      if (previous && !next) await client.auth.signOut();
      if (next) await reconcile(next);
    });
  });
  usePreferencesStore.subscribe((state, previous) => state.values !== previous.values && schedulePush());
  useProfileStore.subscribe(schedulePush);
  useEventsStore.subscribe(
    (state, previous) =>
      (state.pinnedEvents !== previous.pinnedEvents ||
        state.archivedIds !== previous.archivedIds ||
        state.archivedEvents !== previous.archivedEvents) &&
      schedulePush(),
  );

  // Supabase signs out on its own when a session can't be refreshed (e.g. it was revoked), so follow it
  client.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') useAuthStore.getState().signOut();
  });

  // Send waiting changes before the app is suspended, and pick up changes made on another phone when it comes back
  AppState.addEventListener('change', (state) => {
    const current = useAuthStore.getState().userId;
    if (state === 'active' && current) void enqueue(() => reconcile(current));
    else if (state !== 'active' && pushTimer) void push();
  });
}
