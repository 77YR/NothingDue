import type { CachedData } from './store';
import type { AssignmentRecord, SubmissionStatus } from './types';
import type { Choice, WorkspaceData } from './widgets/types';

export interface ViewItem {
  title: string;
  courseId: string;
  course: string;
  dueAt: string | null | undefined;
  statusText: string;
  url: string;
}

export interface ViewCourse {
  id: string;
  name: string;
  freshness: string;
  problem: string | null;
  /** True when only one grading period of the course has been read. */
  partial: boolean;
  /** Null while Canvas does not let the student open the course. */
  gradesUrl: string | null;
  courseUrl: string | null;
  assignmentsUrl: string | null;
  /** The next unfinished assignment with a due date. */
  next: ViewItem | null;
}

export interface View {
  groups: { name: GroupName; items: ViewItem[] }[];
  courses: ViewCourse[];
}

const GROUPS = [
  'Past due, not submitted', 'Upcoming', 'No due date', 'Due date unknown', 'Done', 'No longer listed in Canvas',
] as const;
export type GroupName = (typeof GROUPS)[number];

export function buildView(data: CachedData, now: Date): View {
  const names = new Map(data.courses.map((c) => [c.id, c.name]));
  const courseName = (id: string) => names.get(id) ?? `Course ${id}`;
  const sorted = [...data.assignments].sort((a, b) => byTime(a.dueAt, b.dueAt) || a.title.localeCompare(b.title));

  const groups = GROUPS.map((name) => ({
    name,
    items: sorted
      .filter((a) => groupOf(a, now) === name)
      .map((a) => ({
        title: a.title,
        courseId: a.courseId,
        course: courseName(a.courseId),
        dueAt: a.dueAt,
        statusText: statusText(a.status),
        url: `${a.origin}/courses/${a.courseId}/assignments/${a.id}`,
      })),
  })).filter((g) => g.items.length > 0);

  const upcoming = groups.find((g) => g.name === 'Upcoming')?.items ?? [];
  const closed = new Set(data.courses.filter((c) => !c.canOpen).map((c) => c.id));
  const current = data.courses.filter((c) => !c.notSeenSince && c.enrollment !== 'past').map((c) => c.id);
  const ids = new Set([...current, ...data.assignments.map((a) => a.courseId)]);
  const courses = [...ids].map((id): ViewCourse => {
    const syncs = data.syncs.filter((s) => s.page === 'grades' && s.courseId === id);
    const read = syncs.map((s) => s.lastSuccessAt).filter((t) => t !== null).sort().at(-1);
    const latest = [...syncs].sort((a, b) => a.lastAttemptAt.localeCompare(b.lastAttemptAt)).at(-1);
    const shown = data.assignments.filter((a) => a.courseId === id && !a.notSeenSince);
    return {
      id,
      name: courseName(id),
      freshness: read ? `Read ${age(read, now)}` : closed.has(id) ? 'Not open yet' : 'Not read yet',
      problem: latest?.lastFailure
        ? `The last visit could not be read.${read ? ' Showing earlier data.' : ''}`
        : null,
      partial: shown.length > 0 && shown.every((a) => a.gradingPeriodId !== null),
      gradesUrl: closed.has(id) ? null : `${data.origin}/courses/${id}/grades`,
      courseUrl: closed.has(id) ? null : `${data.origin}/courses/${id}`,
      assignmentsUrl: closed.has(id) ? null : `${data.origin}/courses/${id}/assignments`,
      next: upcoming.find((item) => item.courseId === id) ?? null,
    };
  });
  return { groups, courses: courses.sort((a, b) => a.name.localeCompare(b.name)) };
}

/** Every listed course as a choice for a widget setting, after "All courses". */
export function courseChoices({ canvas, now }: WorkspaceData): Choice[] {
  const courses = canvas ? buildView(canvas, now).courses : [];
  return [{ value: 'all', label: 'All courses' }, ...courses.map((c) => ({ value: c.id, label: c.name }))];
}

export function groupOf({ notSeenSince, status, dueAt }: AssignmentRecord, now: Date): GroupName {
  if (notSeenSince) return 'No longer listed in Canvas';
  if (status.submitted || status.excused || (status.state === 'graded' && !status.missing)) return 'Done';
  if (dueAt === undefined) return 'Due date unknown';
  if (dueAt === null) return 'No due date';
  return Date.parse(dueAt) < now.getTime() ? 'Past due, not submitted' : 'Upcoming';
}

export function statusText(s: SubmissionStatus): string {
  const base = s.excused ? 'Excused'
    : s.state === 'graded' ? 'Graded'
    : s.submitted ? 'Submitted'
    : 'Not submitted';
  return [base, s.late && 'late', s.missing && 'missing'].filter(Boolean).join(', ');
}

function age(iso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'just now';
  const [n, unit] = minutes < 60 ? [minutes, 'minute']
    : minutes < 1440 ? [Math.floor(minutes / 60), 'hour']
    : [Math.floor(minutes / 1440), 'day'];
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}

const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) : Infinity);
const byTime = (a: string | null | undefined, b: string | null | undefined) =>
  time(a) === time(b) ? 0 : time(a) - time(b);
