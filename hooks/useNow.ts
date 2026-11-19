import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { EventItem } from '@/types/events';

// An event is past once it has ended, so one that's on right now still counts as upcoming
export const isPast = (event: Pick<EventItem, 'endAt'>, now: number) => new Date(event.endAt).getTime() <= now;

// setTimeout overflows past about 24.8 days
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

// The current time, as of the last event to end. It moves forward when the next of `events` ends, and whenever the app
// comes back to the foreground (timers don't run in the background), so past events drop out without a reload while
// the screen doesn't re-render every minute for nothing.
export function useNow(events: Pick<EventItem, 'endAt'>[]) {
  const [now, setNow] = useState(() => Date.now());

  const nextEnd = events.reduce((soonest, event) => {
    const end = new Date(event.endAt).getTime();
    return end > now && end < soonest ? end : soonest;
  }, Infinity);

  useEffect(() => {
    if (nextEnd === Infinity) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(nextEnd - Date.now() + 1, MAX_TIMEOUT_MS));
    return () => clearTimeout(timer);
  }, [nextEnd]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => subscription.remove();
  }, []);

  return now;
}
