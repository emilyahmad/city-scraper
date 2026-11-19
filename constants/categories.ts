import type { Ionicons } from '@expo/vector-icons';

import type { EventCategory, EventSource, EventTone } from '@/types/events';

type CategoryStyle = { tone: EventTone; icon: keyof typeof Ionicons.glyphMap };

// Card color and map pin icon for each category. Related categories share a color family, so a card's color
// says what kind of event it is: pink nights out, orange food and stage, yellow comedy and money, green active,
// teal calm, blue tech and games, violet arts, sand anything else.
export const CATEGORY_STYLES: Record<EventCategory, CategoryStyle> = {
  Music: { tone: 'pink', icon: 'musical-notes-outline' },
  Nightlife: { tone: 'pink', icon: 'wine-outline' },
  Dance: { tone: 'pink', icon: 'sparkles-outline' },
  Food: { tone: 'orange', icon: 'restaurant-outline' },
  Theater: { tone: 'orange', icon: 'ticket-outline' },
  Comedy: { tone: 'yellow', icon: 'happy-outline' },
  Finance: { tone: 'yellow', icon: 'trending-up-outline' },
  Outdoors: { tone: 'green', icon: 'leaf-outline' },
  Fitness: { tone: 'green', icon: 'barbell-outline' },
  Running: { tone: 'green', icon: 'walk-outline' },
  Yoga: { tone: 'teal', icon: 'body-outline' },
  Wellness: { tone: 'teal', icon: 'flower-outline' },
  Books: { tone: 'teal', icon: 'book-outline' },
  Tech: { tone: 'blue', icon: 'hardware-chip-outline' },
  Networking: { tone: 'blue', icon: 'people-outline' },
  Gaming: { tone: 'blue', icon: 'game-controller-outline' },
  Art: { tone: 'violet', icon: 'color-palette-outline' },
  Photography: { tone: 'violet', icon: 'camera-outline' },
  Movies: { tone: 'violet', icon: 'film-outline' },
  Fashion: { tone: 'violet', icon: 'shirt-outline' },
  Other: { tone: 'sand', icon: 'calendar-outline' },
};

// Shown next to the event link, so every event credits where it came from
export const SOURCE_LABELS: Record<EventSource, string> = {
  luma: 'Luma',
  ticketmaster: 'Ticketmaster',
  eventbrite: 'Eventbrite',
  meetup: 'Meetup',
  seatgeek: 'SeatGeek',
  predicthq: 'PredictHQ',
  nycparks: 'NYC Parks',
  residentadvisor: 'Resident Advisor',
  quefaireaparis: 'Que faire à Paris',
};
