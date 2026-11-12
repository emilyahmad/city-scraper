import { categoryForInterest } from '@/lib/categorize';
import type { EventCategory, EventItem } from '@/types/events';

export type PinnedGroup = { category: EventCategory; events: EventItem[] };

/**
 * Groups pinned events by category. Categories matching the user's interests come first, in the
 * order the interests are listed, then the rest alphabetically, with 'Other' last. Each group is
 * sorted by start time.
 */
export function groupPinnedByInterest(events: EventItem[], interests: string): PinnedGroup[] {
  const interestOrder: EventCategory[] = [];
  for (const interest of interests.split(',').map((item) => item.trim()).filter(Boolean)) {
    const category = categoryForInterest(interest);
    if (category && !interestOrder.includes(category)) interestOrder.push(category);
  }

  const rank = (category: EventCategory) => {
    const index = interestOrder.indexOf(category);
    if (index !== -1) return index;
    return category === 'Other' ? Number.MAX_SAFE_INTEGER : interestOrder.length;
  };

  const byCategory = new Map<EventCategory, EventItem[]>();
  for (const event of [...events].sort((a, b) => a.startAt.localeCompare(b.startAt))) {
    byCategory.set(event.category, [...(byCategory.get(event.category) ?? []), event]);
  }

  return [...byCategory]
    .map(([category, grouped]) => ({ category, events: grouped }))
    .sort((a, b) => rank(a.category) - rank(b.category) || a.category.localeCompare(b.category));
}
