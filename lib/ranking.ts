import { type AudienceProfile, audienceFit } from '@/lib/audience';
import { type Coordinates, distanceMiles } from '@/lib/cities';
import { type InterestMatcher, interestMatcher, matches } from '@/lib/categorize';
import { parseRanges, type Time } from '@/lib/times';
import type { EventItem } from '@/types/events';

// Events are shown in New York time, so availability is checked there too
const TIME_ZONE = 'America/New_York';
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
};

const zoneParts = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const zoneDate = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

// Weekday ("Fri") and minutes since midnight of a moment, in New York time
function localTime(date: Date) {
  const parts = zoneParts.formatToParts(date);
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
function fitsAvailability(event: EventItem, slots: Slot[]) {
  const start = new Date(event.startAt);
  const { weekday, minutes } = localTime(start);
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
  if (matches(matcher.name, event.description)) return 0.5;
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

function interestScore(event: EventItem, matchers: InterestMatcher[]) {
  const strengths = matchers.map((matcher) => matchStrength(event, matcher)).sort((a, b) => b - a);
  const [best = 0, ...rest] = strengths;
  return Math.min(best + rest.reduce((sum, strength) => sum + strength * EXTRA_MATCH_WEIGHT, 0), MAX_INTEREST_SCORE);
}

// The same event is often listed on several sources. Keep the copy with the most details.
function dedupe(events: EventItem[]) {
  const detail = (event: EventItem) => (event.imageUrl ? 2 : 0) + (event.price !== null ? 1 : 0) + (event.description ? 1 : 0);
  const byKey = new Map<string, EventItem>();
  for (const event of events) {
    const key = `${event.title.toLowerCase().replace(/[^a-z0-9]/g, '')}|${zoneDate.format(new Date(event.startAt))}`;
    const existing = byKey.get(key);
    if (!existing || detail(event) > detail(existing)) byKey.set(key, event);
  }
  return [...byKey.values()];
}

// Drops events the user can't make (too far, past, outside their availability) or that aren't for them (e.g. 21+ when
// they're 19, women-only when they're a man) or that don't match any of their interests. Sorts the rest best-first.
export function rankEvents(events: EventItem[], prefs: RankingPreferences, now = new Date()): EventItem[] {
  const slots = availabilitySlots(prefs.days, prefs.times);
  const windowMs = prefs.until.getTime() - now.getTime();
  const matchers = prefs.interests.map(interestMatcher);

  return dedupe(events)
    .map((event) => ({ ...event, distanceMiles: Math.round(distanceMiles(prefs.center, event) * 10) / 10 }))
    .filter((event) => {
      const start = new Date(event.startAt);
      return start > now && start <= prefs.until && event.distanceMiles <= prefs.radiusMiles && fitsAvailability(event, slots);
    })
    .map((event) => ({ event, audience: audienceFit(event, prefs.audience) }))
    .filter(({ audience }) => !audience.excluded)
    .map(({ event, audience }) => ({ event, audience, interest: interestScore(event, matchers) }))
    // With no interests saved (the quiz requires one, so this shouldn't happen) nothing is filtered, rather than showing nothing
    .filter(({ interest }) => !matchers.length || interest >= MIN_INTEREST_SCORE)
    .map(({ event, audience, interest }) => {
      const soon = 1 - (new Date(event.startAt).getTime() - now.getTime()) / windowMs;
      const close = 1 - event.distanceMiles / prefs.radiusMiles;
      // Interest matters most (up to 150, for matching several). The audience score (up to +60 for naming the user's
      // school, company or culture) can lift a nearby event past a weaker match.
      const score = interest * 100 + audience.score + close * 30 + soon * 20 + (event.imageUrl ? 5 : 0);
      return { event, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ event }) => event);
}
