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
