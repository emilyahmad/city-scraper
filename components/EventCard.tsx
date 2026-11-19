import { Text, View } from 'react-native';

import { EventImage } from '@/components/EventImage';
import { ToneGradient } from '@/components/ToneGradient';
import { eventTone } from '@/constants/tones';
import type { EventItem } from '@/types/events';

type EventCardProps = {
  event: EventItem;
};

// Events pinned before events carried their city's time zone and currency were all in New York
const DEFAULT_TIME_ZONE = 'America/New_York';
const DEFAULT_CURRENCY = 'USD';

function formatTime(date: Date, timeZone: string) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
}

// e.g. "Fri, Oct 30 · 7:00 - 9:00 PM", or "11:30 PM - 1:30 AM" when the period changes. In the event's city's time.
export function formatWhen({ startAt, endAt, timeZone = DEFAULT_TIME_ZONE }: Pick<EventItem, 'startAt' | 'endAt' | 'timeZone'>) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const day = start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  });
  const startTime = formatTime(start, timeZone);
  const endTime = formatTime(end, timeZone);
  const samePeriod = startTime.slice(-2) === endTime.slice(-2);
  return `${day} · ${samePeriod ? startTime.slice(0, -3) : startTime} - ${endTime}`;
}

// null means the source didn't list a price. e.g. "$20", "€15", "EGP 350"
export function formatPrice({ price, currency = DEFAULT_CURRENCY }: Pick<EventItem, 'price' | 'currency'>) {
  if (price === null) return 'See tickets';
  if (price === 0) return 'Free';
  return price.toLocaleString('en-US', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// e.g. "Elsewhere · Brooklyn", skipping whichever part the source left blank
export const formatPlace = (event: EventItem) => [event.venue, event.neighborhood].filter(Boolean).join(' · ');

export function EventCard({ event }: EventCardProps) {
  return (
    <View className="event-card">
      <ToneGradient tone={eventTone(event)} />
      <View className="event-card__row">
        <View className="event-card__body">
          <Text className="event-card__date">{formatWhen(event)}</Text>
          <Text className="event-card__title" numberOfLines={2}>
            {event.title}
          </Text>
          <Text className="event-card__description" numberOfLines={2}>
            {event.description}
          </Text>
        </View>
        <View className="event-card__thumb">
          <EventImage event={event} iconSize={28} />
        </View>
      </View>
      <View className="event-card__footer">
        <Text className="event-card__venue" numberOfLines={1}>
          {formatPlace(event)}
        </Text>
        <Text className="event-card__price">{formatPrice(event)}</Text>
      </View>
    </View>
  );
}
