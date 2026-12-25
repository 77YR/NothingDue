import type { CachedData } from './store';

/** When Canvas is open anyway, pages read longer ago than this are read again. */
export const FRESH_MS = 60 * 60_000;
/** The least time between two syncs that nobody asked for, so that a page that will not load is not tried over and over. */
export const PAUSE_MS = 10 * 60_000;

/** How the last sync went. Kept in the browser's extension storage, as it is not Canvas data. */
export interface LastSync {
  startedAt: string;
  /** Ids of the courses whose Grades page opened but could not be read. */
  missed: string[];
  /** Canvas asked for a sign-in or did not load, so the rest was not tried. */
  stopped: boolean;
}

/** A sync that is going on. `at` tells one that the browser cut short from one that is still busy. */
export interface Progress { done: number; total: number; at: number }

/** Null stands for the Courses page. */
export type Page = string | null;
export const pageUrl = (origin: string, page: Page) => (page === null ? `${origin}/courses` : `${origin}/courses/${page}/grades`);

const openCourses = (data: CachedData) => data.courses.filter((c) => c.enrollment === 'current' && c.canOpen && !c.notSeenSince);

const newest = (data: CachedData, page: Page, time: 'lastAttemptAt' | 'lastSuccessAt') =>
  data.syncs.filter((s) => s.page === (page === null ? 'courses' : 'grades') && s.courseId === page)
    .map((s) => s[time]).filter((t) => t !== null).sort().at(-1) ?? null;

/** True when the page has not been tried since then. A page that failed counts as tried. */
export const isDue = (data: CachedData | null, page: Page, since: string) => !data || (newest(data, page, 'lastAttemptAt') ?? '') < since;

/** The current courses whose Grades page is due. */
export const dueCourses = (data: CachedData, since: string) => openCourses(data).map((c) => c.id).filter((id) => isDue(data, id, since));

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
export function ago(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return minutes < 48 * 60 ? plural(Math.floor(minutes / 60), 'hr') : plural(Math.floor(minutes / 1440), 'day');
}

/**
 * What the Sync button says. The time is that of the page read longest ago, so it never makes old data look new.
 * Courses that could not be read are counted apart, because one of them would hold the time back forever.
 */
export function syncText(data: CachedData | null, last: LastSync | null, now: Date): { label: string; title: string } {
  const hint = 'Opens Canvas, where you can sign in if it asks, and reads your courses and grades.';
  if (!data) return { label: 'Sync with Canvas', title: hint };
  const missed: string[] = [];
  const times: string[] = [];
  const courses = newest(data, null, 'lastSuccessAt');
  if (courses) times.push(courses);
  for (const { id, name } of openCourses(data)) {
    const read = newest(data, id, 'lastSuccessAt');
    const failed = data.syncs.some((s) => s.page === 'grades' && s.courseId === id && s.lastFailure && s.lastAttemptAt > (read ?? ''))
      || (!!last?.missed.includes(id) && (read ?? '') < last.startedAt);
    if (!read || failed) missed.push(name);
    else times.push(read);
  }
  const oldest = times.sort()[0];
  const parts = [oldest ? `Synced ${ago(oldest, now)}` : 'Sync with Canvas', missed.length > 0 && `${missed.length} missed`];
  const title = [
    missed.length > 0 && `Not read: ${missed.join(', ')}.`,
    last?.stopped && (oldest ?? '') < last.startedAt && 'The last sync stopped early, because Canvas asked for a sign-in or did not load.',
    hint,
  ];
  return { label: parts.filter(Boolean).join(', '), title: title.filter(Boolean).join(' ') };
}
