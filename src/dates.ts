/** Dates as the student sees them: by local calendar day. */

const two = (n: number) => String(n).padStart(2, '0');

/** The local day as YYYY-MM-DD, which is also what date inputs use. */
export const localDay = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

const parts = (day: string) => day.split('-').map(Number) as [number, number, number];

/** The last minute of a local day, as an ISO timestamp. Null for an empty or impossible day. */
export function endOfDay(day: string): string | null {
  const [y, m, d] = parts(day);
  const date = new Date(y, m - 1, d, 23, 59);
  return Number.isNaN(date.getTime()) || localDay(date) !== day ? null : date.toISOString();
}

/** Calendar days from now to then: 0 is today, 1 tomorrow, -1 yesterday. */
export function daysUntil(iso: string, now: Date): number {
  const number = (date: Date) => {
    const [y, m, d] = parts(localDay(date));
    return Date.UTC(y, m - 1, d) / 86_400_000;
  };
  return number(new Date(iso)) - number(now);
}

/** Such as "today", "tomorrow", "in 5 days" or "3 days ago". */
export const relativeDay = (iso: string, now: Date) =>
  new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(daysUntil(iso, now), 'day');

export const dateText = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
export const dateTimeText = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
