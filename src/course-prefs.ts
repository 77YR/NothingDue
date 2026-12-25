import { automaticColor, COUNT } from './colors';
import type { CoursePrefs } from './personal-store';
import type { CachedData } from './store';

export const NO_PREFS: Omit<CoursePrefs, 'key'> = { nickname: '', hidden: false, color: null, info: '' };

/**
 * Canvas data with the student's names and colors on it, for showing. `all` has every course, for grades. `visible`
 * leaves out hidden courses and their assignments. The saved Canvas records are not changed.
 */
export function withCoursePrefs(canvas: CachedData | null, prefs: CoursePrefs[]): { all: CachedData | null; visible: CachedData | null } {
  if (!canvas) return { all: null, visible: null };
  const byKey = new Map(prefs.map((p) => [p.key, p]));
  const prefsOf = (id: string) => byKey.get([canvas.origin, canvas.userId, id].join('|'));
  const ids = new Set([...canvas.courses.map((c) => c.id), ...canvas.assignments.map((a) => a.courseId)]);
  const colors = Object.fromEntries([...ids].map((id) => {
    const own = prefsOf(id)?.color;
    return [id, Number.isInteger(own) && own! >= 0 && own! < COUNT ? own! : automaticColor(canvas, id)];
  }));
  const all = { ...canvas, colors, courses: canvas.courses.map((c) => ({ ...c, name: prefsOf(c.id)?.nickname.trim() || c.name })) };
  const shown = (id: string) => !prefsOf(id)?.hidden;
  return {
    all,
    visible: {
      ...all,
      courses: all.courses.filter((c) => shown(c.id)),
      assignments: all.assignments.filter((a) => shown(a.courseId)),
      syncs: all.syncs.filter((s) => s.courseId === null || shown(s.courseId)),
      changes: all.changes.filter((c) => shown(c.courseId)),
    },
  };
}
