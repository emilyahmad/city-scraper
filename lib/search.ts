import type { EventItem } from '@/types/events';

// How much a query word counts for, by where it's found. A word must match somewhere for the event to show.
const TITLE_WORD_START = 10;
const TITLE = 6;
const PLACE_OR_HOST = 4;
const CATEGORY = 3;
const DESCRIPTION = 1;

// Fields are typed as strings, but they come from scrapers, so a missing one is treated as empty rather than throwing
const startsWord = (text: string, word: string) => text.startsWith(word) || text.includes(` ${word}`);

function scoreWord(event: EventItem, word: string): number {
  const title = (event.title ?? '').toLowerCase();
  if (startsWord(title, word)) return TITLE_WORD_START;
  if (title.includes(word)) return TITLE;
  if ([event.venue, event.neighborhood, event.host].some((field) => (field ?? '').toLowerCase().includes(word))) return PLACE_OR_HOST;
  if ((event.category ?? '').toLowerCase().includes(word)) return CATEGORY;
  if ((event.description ?? '').toLowerCase().includes(word)) return DESCRIPTION;
  return 0;
}

/**
 * Events matching every word of the query (case-insensitive), most relevant first: title matches beat venue,
 * neighborhood and host, then category, then description. Ties keep the input order, i.e. the feed's ranking.
 */
export function searchEvents(events: EventItem[], query: string): EventItem[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return events
    .map((event, index) => {
      const scores = words.map((word) => scoreWord(event, word));
      return { event, index, score: scores.includes(0) ? 0 : scores.reduce((sum, score) => sum + score, 0) };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ event }) => event);
}
