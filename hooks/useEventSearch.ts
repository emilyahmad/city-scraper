import { useEffect, useState } from 'react';

import { usePreferencesStore } from '@/store/preferences';
import type { EventItem } from '@/types/events';

type SearchResult = {
  // The query these events are for, so results for an older query are never shown as the current one's
  query: string;
  events: EventItem[];
  loading: boolean;
};

type EventsResponse = { events: EventItem[] } | { error: string };

// Searches every event within the user's location and distance (not just their recommended feed) via /api/events?q=.
// Pass the settled (debounced) query; an empty one makes no request.
export function useEventSearch(query: string) {
  const values = usePreferencesStore((state) => state.values);
  const [result, setResult] = useState<SearchResult>({ query: '', events: [], loading: false });
  const params = query ? new URLSearchParams({ ...values, q: query }).toString() : '';

  useEffect(() => {
    if (!params) {
      setResult({ query: '', events: [], loading: false });
      return;
    }
    const controller = new AbortController();
    setResult({ query, events: [], loading: true });

    fetch(`/api/events?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const data: EventsResponse = await response.json();
        if ('error' in data) throw new Error(data.error);
        setResult({ query, events: data.events, loading: false });
      })
      .catch(() => {
        // A newer search replaced this one. Otherwise fall back to matches from the feed alone.
        if (controller.signal.aborted) return;
        setResult({ query, events: [], loading: false });
      });

    return () => controller.abort();
  }, [params, query]);

  return result;
}
