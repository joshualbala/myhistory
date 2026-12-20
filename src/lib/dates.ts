const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const MONTH_NAMES = MONTHS;

/** "1998", "June 1998" or "June 14, 1998", at the precision it was entered. */
export function formatPinDate(year: number, month?: number | null, day?: number | null): string {
  if (!month) return String(year);
  if (!day) return `${MONTHS[month - 1]} ${year}`;
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

/** Returns an error message, or null when the date is valid. */
export function validatePinDate(year: unknown, month: unknown, day: unknown): string | null {
  if (year === null || year === undefined || year === "") return "Year is required";
  if (!Number.isInteger(year)) return "Year must be a whole number";
  const y = year as number;
  if (y < 1000 || y > 2200) return "Year looks wrong";
  if (month !== null && month !== undefined) {
    if (!Number.isInteger(month) || (month as number) < 1 || (month as number) > 12) return "Month must be 1–12";
  }
  if (day !== null && day !== undefined) {
    if (month === null || month === undefined) return "Pick a month before a day";
    if (!Number.isInteger(day) || (day as number) < 1) return "Day is not valid";
    const daysInMonth = new Date(Date.UTC(y, month as number, 0)).getUTCDate();
    if ((day as number) > daysInMonth) return `That month has only ${daysInMonth} days`;
  }
  return null;
}

/** A pin's dates: a start (year required) and an optional end, or "still going". */
export type PinDates = {
  year: number;
  month: number | null;
  day: number | null;
  endYear: number | null;
  endMonth: number | null;
  endDay: number | null;
  ongoing: boolean;
};

const dayNumber = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Earliest and latest day a partial date could mean ("1998" spans the whole year). */
function dayRange(y: number, m: number | null, d: number | null): [number, number] {
  if (!m) return [dayNumber(y, 1, 1), dayNumber(y, 12, 31)];
  if (!d) return [dayNumber(y, m, 1), dayNumber(y, m, lastDay(y, m))];
  return [dayNumber(y, m, d), dayNumber(y, m, d)];
}

const today = () => {
  const n = new Date();
  return dayNumber(n.getFullYear(), n.getMonth() + 1, n.getDate());
};

/** The widest span of days a pin might cover. */
export function pinSpan(p: PinDates): [number, number] {
  const [start, startEnd] = dayRange(p.year, p.month, p.day);
  if (p.ongoing) return [start, Math.max(today(), startEnd)];
  if (p.endYear) return [start, dayRange(p.endYear, p.endMonth, p.endDay)[1]];
  return [start, startEnd];
}

export function hasRange(p: PinDates) {
  return p.ongoing || Boolean(p.endYear);
}

/** True when the two could have happened at the same time, so either may come first. */
export function pinsOverlap(a: PinDates, b: PinDates) {
  const [as, ae] = pinSpan(a);
  const [bs, be] = pinSpan(b);
  return as <= be && bs <= ae;
}

/**
 * Checks a hand-made timeline order. Something that surely ended before another began
 * cannot come after it. Returns the first pair that breaks this, or null.
 */
export function findOrderProblem<T extends PinDates>(ordered: T[]): { earlier: T; later: T } | null {
  for (let i = 0; i < ordered.length; i++) {
    for (let j = i + 1; j < ordered.length; j++) {
      if (pinSpan(ordered[j])[1] < pinSpan(ordered[i])[0]) return { earlier: ordered[j], later: ordered[i] };
    }
  }
  return null;
}

/** Validates the whole date, including the end of a range. */
export function validatePinDates(p: {
  year?: unknown;
  month?: unknown;
  day?: unknown;
  endYear?: unknown;
  endMonth?: unknown;
  endDay?: unknown;
  ongoing?: unknown;
}): string | null {
  const startErr = validatePinDate(p.year, p.month ?? null, p.day ?? null);
  if (startErr) return startErr;
  const hasEnd = p.endYear !== null && p.endYear !== undefined && p.endYear !== "";
  if (!hasEnd) {
    if ((p.endMonth ?? null) !== null || (p.endDay ?? null) !== null) return "Add the end year";
    return null;
  }
  if (p.ongoing) return "A range that is still going has no end date";
  const endErr = validatePinDate(p.endYear, p.endMonth, p.endDay);
  if (endErr) return `End date: ${endErr.charAt(0).toLowerCase()}${endErr.slice(1)}`;
  const start = dayRange(p.year as number, (p.month as number) ?? null, (p.day as number) ?? null)[0];
  const end = dayRange(p.endYear as number, (p.endMonth as number) ?? null, (p.endDay as number) ?? null)[1];
  if (end < start) return "The end date is before the start date";
  return null;
}

/**
 * "1998", "June – August 1998", "June 3–14, 1998", "1998 – 2004", "2015 – present".
 * Each end is shown at the precision it was entered.
 */
export function formatPinRange(p: PinDates): string {
  const start = formatPinDate(p.year, p.month, p.day);
  if (p.ongoing) return `${start} – present`;
  if (!p.endYear) return start;
  const end = formatPinDate(p.endYear, p.endMonth, p.endDay);
  if (end === start) return start;
  if (p.endYear === p.year && p.month && p.endMonth) {
    const m1 = MONTHS[p.month - 1];
    const m2 = MONTHS[p.endMonth - 1];
    if (p.day && p.endDay) {
      return p.month === p.endMonth ? `${m1} ${p.day}–${p.endDay}, ${p.year}` : `${m1} ${p.day} – ${m2} ${p.endDay}, ${p.year}`;
    }
    if (!p.day && !p.endDay) return p.month === p.endMonth ? `${m1} ${p.year}` : `${m1} – ${m2} ${p.year}`;
  }
  return `${start} – ${end}`;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** "6 years", "2 years, 3 months", "5 months", "12 days", or "" when there is no range. */
export function formatDuration(p: PinDates): string {
  if (!hasRange(p)) return "";
  const now = new Date();
  const ey = p.ongoing ? now.getFullYear() : p.endYear!;
  const em = p.ongoing ? now.getMonth() + 1 : p.endMonth;
  const ed = p.ongoing ? now.getDate() : p.endDay;
  if (p.month && p.day && em && ed && !p.ongoing) {
    const days = dayNumber(ey, em, ed) - dayNumber(p.year, p.month, p.day) + 1;
    if (days < 62) return plural(days, "day");
  }
  if (p.month && em) {
    const months = (ey - p.year) * 12 + (em - p.month);
    if (months <= 0) return "";
    if (months < 12) return plural(months, "month");
    const y = Math.floor(months / 12);
    const m = months % 12;
    return m ? `${plural(y, "year")}, ${plural(m, "month")}` : plural(y, "year");
  }
  const years = ey - p.year;
  return years > 0 ? plural(years, "year") : "";
}

/** The overall span of a list of pins, for the story title card. */
export function formatOverallRange(pins: PinDates[]): string {
  if (!pins.length) return "";
  let first = pins[0];
  let last = pins[0];
  for (const p of pins) {
    if (pinSpan(p)[0] < pinSpan(first)[0]) first = p;
    if (pinSpan(p)[1] > pinSpan(last)[1]) last = p;
  }
  const start = formatPinDate(first.year, first.month, first.day);
  const end = last.ongoing
    ? "present"
    : last.endYear
      ? formatPinDate(last.endYear, last.endMonth, last.endDay)
      : formatPinDate(last.year, last.month, last.day);
  return start === end ? start : `${start} – ${end}`;
}

type Sortable = { year: number; month: number | null; day: number | null; createdAt: string | Date };

/** Year, then month, then day, then creation time. Missing month/day sort first within a year. */
export function comparePinDates(a: Sortable, b: Sortable): number {
  return (
    a.year - b.year ||
    (a.month ?? 0) - (b.month ?? 0) ||
    (a.day ?? 0) - (b.day ?? 0) ||
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

/** Diary dates are stored as YYYY-MM-DD strings. */
export function formatEntryDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
