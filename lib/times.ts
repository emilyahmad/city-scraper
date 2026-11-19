export type Time = { hour: number; minute: number; period: "AM" | "PM" };

// The first range uses the sheet's main days, so only the extra ranges carry their own.
export type TimeRange = { start: Time; end: Time; days?: string };

// Used when the saved value isn't a range yet (e.g. the old "Evening" default).
export const DEFAULT_RANGE: TimeRange = {
  start: { hour: 6, minute: 0, period: "PM" },
  end: { hour: 10, minute: 0, period: "PM" },
};

const formatTime = ({ hour, minute, period }: Time) =>
  `${hour}:${String(minute).padStart(2, "0")} ${period}`;

// Times are stored as one string, with slots separated by semicolons. Extra slots start with their days,
// e.g. "6:00 PM - 10:00 PM; Sat, Sun: 1:00 PM - 3:00 PM".
export const formatRanges = (ranges: TimeRange[]) =>
  ranges
    .map(({ start, end, days }) => {
      const range = `${formatTime(start)} - ${formatTime(end)}`;
      return days === undefined ? range : `${days}: ${range}`;
    })
    .join("; ");

const TIME_PATTERN = /(\d{1,2}):(\d{2})\s*(AM|PM)/gi;
const DAYS_PREFIX = /^\s*([A-Za-z][A-Za-z, ]*):/;

export function parseRanges(value: string): TimeRange[] {
  const ranges: TimeRange[] = [];
  for (const part of value.split(";")) {
    const days = part.match(DAYS_PREFIX)?.[1].trim();
    const times = [...part.matchAll(TIME_PATTERN)].map(
      ([, hour, minute, period]) => ({
        hour: Number(hour),
        minute: Number(minute),
        period: period.toUpperCase() as Time["period"],
      }),
    );
    for (let i = 0; i + 1 < times.length; i += 2) {
      ranges.push({
        start: times[i],
        end: times[i + 1],
        // The first range never carries days; it follows the sheet's main days.
        ...(ranges.length && days !== undefined ? { days } : {}),
      });
    }
  }
  // Extra ranges always need a days entry, even when the saved text had none.
  return ranges.length
    ? ranges.map((range, i) =>
        i && range.days === undefined ? { ...range, days: "" } : range,
      )
    : [DEFAULT_RANGE];
}

// True when an extra slot has had all of its days deselected.
export const hasEmptySlotDays = (value: string) =>
  parseRanges(value).some(
    (range) => range.days !== undefined && !range.days.trim(),
  );

const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

const toMinutes = ({ hour, minute, period }: Time) =>
  ((hour % 12) + (period === "PM" ? 12 : 0)) * 60 + minute;

const splitDays = (days: string) =>
  days
    .split(",")
    .map((day) => day.trim())
    .filter(Boolean);

// The stretches of the week (in minutes from Monday midnight) a range covers on one day. A range ending at or before
// its start runs past midnight (as ranking reads it), and Sunday night wraps round to Monday morning.
function weekIntervals(range: TimeRange, day: string): [number, number][] {
  const start = toMinutes(range.start);
  let end = toMinutes(range.end);
  if (end <= start) end += MINUTES_PER_DAY;
  const offset = WEEK_DAYS.indexOf(day) * MINUTES_PER_DAY;
  if (offset < 0) return [];
  const from = offset + start;
  const to = offset + end;
  return to > MINUTES_PER_WEEK
    ? [
        [from, MINUTES_PER_WEEK],
        [0, to - MINUTES_PER_WEEK],
      ]
    : [[from, to]];
}

// Slots that only touch (one ends at 4:00 PM, the next starts then) don't overlap.
const overlaps = (a: TimeRange, aDay: string, b: TimeRange, bDays: string[]) =>
  weekIntervals(a, aDay).some(([aFrom, aTo]) =>
    bDays.some((bDay) =>
      weekIntervals(b, bDay).some(([bFrom, bTo]) => aFrom < bTo && bFrom < aTo),
    ),
  );

// Every slot's days, with the first slot using the sheet's main days.
const slotDays = (mainDays: string, ranges: TimeRange[]) =>
  ranges.map((range) => splitDays(range.days ?? mainDays));

// Days that slot `index` can't use, because its hours on that day would overlap another slot. When `range` is given it
// stands in for that slot's hours (used to place a slot that doesn't exist yet).
export function blockedDays(
  mainDays: string,
  times: string,
  index: number,
  range?: TimeRange,
): string[] {
  const ranges = parseRanges(times);
  const days = slotDays(mainDays, ranges);
  const own = range ?? ranges[index];
  if (!own) return [];
  return WEEK_DAYS.filter((day) =>
    ranges.some(
      (other, i) => i !== index && overlaps(own, day, other, days[i]),
    ),
  );
}

// True when two slots share some hours on the same day.
export const hasOverlappingSlots = (mainDays: string, times: string) =>
  slotDays(mainDays, parseRanges(times)).some((own, index) => {
    const blocked = blockedDays(mainDays, times, index);
    return own.some((day) => blocked.includes(day));
  });
