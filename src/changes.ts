import { number } from './grade-text';
import type { AssignmentRecord, ChangeRecord, Grade } from './types';

/**
 * Whether earlier reads of a course can tell that an assignment is new to it. They cannot when they only listed
 * some grading periods and this read is of another one, or of the whole course. Null stands for the whole course.
 */
export const covers = (periodsRead: (string | null)[], period: string | null) =>
  periodsRead.includes(null) || (period !== null && periodsRead.includes(period));

/**
 * What is different between the saved assignments of a course and the same ones just read. `next` is what is about
 * to be saved, so anything the page did not say already has its old value.
 */
export function findChanges(known: AssignmentRecord[], next: AssignmentRecord[], canTellNew: boolean, at: string): ChangeRecord[] {
  const byKey = new Map(known.map((r) => [r.key, r]));
  return next.flatMap((now) => {
    const change = (kind: ChangeRecord['kind'], before: string | null, after: string | null): ChangeRecord => ({
      key: `${now.key}|${at}|${kind}`,
      origin: now.origin, userId: now.userId, courseId: now.courseId, assignmentKey: now.key, title: now.title,
      at, kind, before, after,
    });
    const old = byKey.get(now.key);
    if (!old) return canTellNew ? [change('new', null, null)] : [];

    const found: ChangeRecord[] = [];
    if (old.dueAt !== undefined && now.dueAt !== undefined && instant(old.dueAt) !== instant(now.dueAt)) {
      found.push(change('due', old.dueAt, now.dueAt));
    }
    if (old.grade && now.grade) {
      const before = shownGrade(old.grade);
      const after = shownGrade(now.grade);
      // Points possible alone is not a new grade.
      const same = old.grade.hidden === now.grade.hidden && old.grade.score === now.grade.score && old.grade.text === now.grade.text;
      if (after !== null && !same) found.push(change('grade', before, after));
    }
    return found;
  });
}

const instant = (iso: string | null) => (iso === null ? null : Date.parse(iso));

/** Such as "18 / 20" or "B". Null when there is nothing to show. */
function shownGrade({ score, pointsPossible, hidden, text }: Grade): string | null {
  if (hidden) return null;
  if (score === null) return text;
  const points = pointsPossible === null ? number(score) : `${number(score)} / ${number(pointsPossible)}`;
  return text ? `${text} (${points})` : points;
}
