import type { Ionicons } from '@expo/vector-icons';

// The interest taxonomy from the quiz (INTEREST_OPTIONS in data/preferences.ts), plus 'Other' for events that match none
export type EventCategory =
  | 'Music'
  | 'Food'
  | 'Outdoors'
  | 'Art'
  | 'Fitness'
  | 'Comedy'
  | 'Books'
  | 'Nightlife'
  | 'Yoga'
  | 'Photography'
  | 'Movies'
  | 'Dance'
  | 'Tech'
  | 'Theater'
  | 'Wellness'
  | 'Gaming'
  | 'Running'
  | 'Fashion'
  | 'Networking'
  | 'Finance'
  | 'Other';

export type EventTone = 'orange' | 'pink' | 'green' | 'teal' | 'blue' | 'yellow' | 'violet' | 'sand';

export type EventSource =
  | 'luma'
  | 'ticketmaster'
  | 'eventbrite'
  | 'meetup'
  | 'seatgeek'
  | 'predicthq'
  | 'nycparks'
  | 'residentadvisor'
  | 'quefaireaparis';

export type EventItem = {
  // `${source}-${source's own id}`
  id: string;
  title: string;
  description: string;
  // Main category: picks the card color and map pin
  category: EventCategory;
  // Every category the event fits, main one first, for matching interests. Missing on events pinned before it existed.
  categories: EventCategory[];
  // The source's own genre/category labels, e.g. Ticketmaster's "Music | Rock"
  sourceTags: string[];
  venue: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  // ISO 8601, e.g. 2026-10-30T23:30:00.000Z. Shown in `timeZone`.
  startAt: string;
  // Same format as startAt. Estimated (start + 2h) when the source has no end time.
  endAt: string;
  // 0 means free, null means the source didn't say. In `currency`.
  price: number | null;
  // The city's time zone (IANA) and currency (ISO 4217), set by the API for the user's city. Missing on events pinned
  // before they existed, which were all in New York and dollars.
  timeZone?: string;
  currency?: string;
  tone: EventTone;
  icon: keyof typeof Ionicons.glyphMap;
  imageUrl: string | null;
  host: string;
  externalUrl: string;
  source: EventSource;
  // Distance from the user's location, set when the feed is ranked
  distanceMiles?: number;
};
