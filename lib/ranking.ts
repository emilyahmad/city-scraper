import { type AudienceProfile, audienceFit } from '@/lib/audience';
import { type Coordinates, distanceMiles } from '@/lib/cities';
import { type InterestMatcher, interestMatcher, matches } from '@/lib/categorize';
import { parseRanges, type Time } from '@/lib/times';
import type { EventItem } from '@/types/events';

const MINUTES_PER_DAY = 24 * 60;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type RankingPreferences = {
  center: Coordinates;
  radiusMiles: number;
  // Saved preference strings, e.g. "Fri, Sat, Sun" and "6:00 PM - 10:00 PM; Sat, Sun: 1:00 PM - 3:00 PM"
  days: string;
  times: string;
  // Only events that clearly match one of these are shown
  interests: string[];
  // Age, gender and communities: drops events explicitly not for the user, and nudges the order
  audience: AudienceProfile;
  // End of the search window
  until: Date;
  // The city's IANA time zone. Events are shown in it, so availability and "same day" are judged in it too.
  timeZone: string;
};

// Building a formatter is slow next to using one, so keep one per zone
const formatters = new Map<string, { parts: Intl.DateTimeFormat; date: Intl.DateTimeFormat }>();
function zoneFormatters(timeZone: string) {
  let found = formatters.get(timeZone);
  if (!found) {
    found = {
      parts: new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }),
      date: new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }),
    };
    formatters.set(timeZone, found);
  }
  return found;
}

// Weekday ("Fri") and minutes since midnight of a moment, in the city's time
function localTime(date: Date, timeZone: string) {
  const parts = zoneFormatters(timeZone).parts.formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { weekday: get('weekday'), minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const toMinutes = ({ hour, minute, period }: Time) => ((hour % 12) + (period === 'PM' ? 12 : 0)) * 60 + minute;

const splitDays = (days: string) =>
  days
    .split(',')
    .map((day) => day.trim())
    .filter(Boolean);

type Slot = { days: string[]; start: number; end: number };

function availabilitySlots(days: string, times: string): Slot[] {
  // No days picked means no day restriction, rather than an empty feed
  const mainDays = splitDays(days).length ? splitDays(days) : WEEKDAYS;
  return parseRanges(times).map((range) => {
    const start = toMinutes(range.start);
    let end = toMinutes(range.end);
    // e.g. 9:00 PM - 2:00 AM runs past midnight
    if (end <= start) end += MINUTES_PER_DAY;
    return { days: range.days === undefined ? mainDays : splitDays(range.days), start, end };
  });
}

// True when any part of the event falls inside one of the user's free slots
function fitsAvailability(event: EventItem, slots: Slot[], timeZone: string) {
  const start = new Date(event.startAt);
  const { weekday, minutes } = localTime(start, timeZone);
  const duration = Math.min((new Date(event.endAt).getTime() - start.getTime()) / 60000, MINUTES_PER_DAY);
  const previousDay = WEEKDAYS[(WEEKDAYS.indexOf(weekday) + 6) % 7];

  return slots.some(
    (slot) =>
      // Same day, or the tail of a slot that started the day before and runs past midnight
      (slot.days.includes(weekday) && minutes < slot.end && minutes + duration > slot.start) ||
      (slot.days.includes(previousDay) && minutes + MINUTES_PER_DAY < slot.end),
  );
}

// How well one interest matches an event, from 0 to 1. The interest itself in the title beats a synonym, which beats a
// mention in the description, which beats only sharing a broad category, so picking "Bouldering" favors bouldering over
// every other fitness class.
function matchStrength(event: EventItem, matcher: InterestMatcher): number {
  const tags = event.sourceTags.join(' | ');
  if (matches(matcher.name, event.title)) return 1;
  if (matches(matcher.name, tags)) return 0.9;
  if (matches(matcher.synonyms, event.title) || matches(matcher.synonyms, tags)) return 0.8;
  const inCategory = matcher.category !== null && event.categories.includes(matcher.category);
  const mainCategory = inCategory && event.category === matcher.category;
  // A broad interest ("Music") is the category itself, so any event mainly in it fits. A secondary category can come from
  // a stray word in the description (e.g. "runs every Sunday" → Running), so on its own it falls short of the cut.
  if (matcher.broad && mainCategory) return 0.6;
  // A passing mention in the description only counts when the event is in the interest's category, so "AI" in a
  // concert's description doesn't make it an AI event. Typed interests have no category, so the mention is enough.
  if (matches(matcher.name, event.description)) return matcher.category === null || inCategory ? 0.5 : 0.4;
  // Synonyms are looser ("run", "park", "game"), so one only in the description falls short of the cut too
  if (matches(matcher.synonyms, event.description) || (matcher.broad && inCategory)) return 0.4;
  // A niche ("Bouldering") only shares its category ("Fitness") with the event
  if (inCategory) return mainCategory ? 0.3 : 0.2;
  return 0;
}

// Each interest matched beyond the best one adds a little, so an event hitting two interests outranks one hitting one
const EXTRA_MATCH_WEIGHT = 0.15;
const MAX_INTEREST_SCORE = 1.5;
// An event needs at least the interest's name in its description (or a synonym in its title or tags, or a broad interest
// as its main category) to show.
// Only sharing a niche interest's category isn't enough, so "Bouldering" doesn't bring in every fitness class.
const MIN_INTEREST_SCORE = 0.5;

// The score, and the interest the event matches best (null with no interests), which groups it for interleaving
function interestScore(event: EventItem, matchers: InterestMatcher[]) {
  const strengths = matchers
    .map((matcher) => ({ interest: matcher.interest, strength: matchStrength(event, matcher) }))
    .sort((a, b) => b.strength - a.strength);
  const [best, ...rest] = strengths;
  const score = (best?.strength ?? 0) + rest.reduce((sum, { strength }) => sum + strength * EXTRA_MATCH_WEIGHT, 0);
  return { score: Math.min(score, MAX_INTEREST_SCORE), topInterest: best?.interest ?? null };
}

// Each event already placed for the same interest costs this many points, so one common interest ("AI") doesn't fill
// the top of the feed while the user's other interests wait. Roughly one interest's title match versus another's
// synonym match (20 points) is evened out after two picks.
const REPEAT_PENALTY = 10;

// Orders best-first, interleaving the user's interests: repeatedly takes the event with the highest score after the
// penalty for its interest. A strong match still leads, and a weak one still waits behind strong ones of other interests.
function interleave<T extends { score: number; topInterest: string | null }>(items: T[]): T[] {
  const remaining = [...items].sort((a, b) => b.score - a.score);
  const placed = new Map<string | null, number>();
  const ordered: T[] = [];
  while (remaining.length) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      const adjusted = item.score - (placed.get(item.topInterest) ?? 0) * REPEAT_PENALTY;
      // Sorted best-first, so once a raw score can't beat the best adjusted one, nothing after it can either
      if (item.score <= bestScore) break;
      if (adjusted > bestScore) {
        bestScore = adjusted;
        bestIndex = i;
      }
    }
    const [item] = remaining.splice(bestIndex, 1);
    placed.set(item.topInterest, (placed.get(item.topInterest) ?? 0) + 1);
    ordered.push(item);
  }
  return ordered;
}

// The same event is often listed on several sources. Keep the copy with the most details.
function dedupe(events: EventItem[], timeZone: string) {
  const zoneDate = zoneFormatters(timeZone).date;
  const detail = (event: EventItem) => (event.imageUrl ? 2 : 0) + (event.price !== null ? 1 : 0) + (event.description ? 1 : 0);
  const byKey = new Map<string, EventItem>();
  for (const event of events) {
    // Letters in any script, so French and Arabic titles don't all collapse to the same empty key
    const key = `${event.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')}|${zoneDate.format(new Date(event.startAt))}`;
    const existing = byKey.get(key);
    if (!existing || detail(event) > detail(existing)) byKey.set(key, event);
  }
  return [...byKey.values()];
}

export type ReachPreferences = Pick<RankingPreferences, 'center' | 'radiusMiles' | 'audience' | 'until' | 'timeZone'>;

// Deduped events within the user's distance and the window that aren't explicitly not for them, with their distance
function reachable(events: EventItem[], prefs: ReachPreferences, now: Date) {
  return dedupe(events, prefs.timeZone)
    .map((event) => ({ ...event, distanceMiles: Math.round(distanceMiles(prefs.center, event) * 10) / 10 }))
    .filter((event) => {
      const start = new Date(event.startAt);
      return start > now && start <= prefs.until && event.distanceMiles <= prefs.radiusMiles;
    })
    .map((event) => ({ event, audience: audienceFit(event, prefs.audience) }))
    .filter(({ audience }) => !audience.excluded);
}

// For search: every event the user could get to, regardless of interests and availability, soonest first
export function nearbyEvents(events: EventItem[], prefs: ReachPreferences, now = new Date()): EventItem[] {
  return reachable(events, prefs, now)
    .map(({ event }) => event)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

// Drops events the user can't make (too far, past, outside their availability) or that aren't for them (e.g. 21+ when
// they're 19, women-only when they're a man) or that don't match any of their interests. Sorts the rest best-first,
// taking turns between the user's interests.
export function rankEvents(events: EventItem[], prefs: RankingPreferences, now = new Date()): EventItem[] {
  const slots = availabilitySlots(prefs.days, prefs.times);
  const windowMs = prefs.until.getTime() - now.getTime();
  const matchers = prefs.interests.map(interestMatcher);

  const scored = reachable(events, prefs, now)
    .filter(({ event }) => fitsAvailability(event, slots, prefs.timeZone))
    .map(({ event, audience }) => ({ event, audience, interest: interestScore(event, matchers) }))
    // With no interests saved (the quiz requires one, so this shouldn't happen) nothing is filtered, rather than showing nothing
    .filter(({ interest }) => !matchers.length || interest.score >= MIN_INTEREST_SCORE)
    .map(({ event, audience, interest: { score: interest, topInterest } }) => {
      const soon = 1 - (new Date(event.startAt).getTime() - now.getTime()) / windowMs;
      const close = 1 - event.distanceMiles / prefs.radiusMiles;
      // Interest matters most (up to 150, for matching several). The audience score (up to +60 for naming the user's
      // school, company or culture) can lift a nearby event past a weaker match.
      const score = interest * 100 + audience.score + close * 30 + soon * 20 + (event.imageUrl ? 5 : 0);
      return { event, score, topInterest };
    });

  return interleave(scored).map(({ event }) => event);
}
