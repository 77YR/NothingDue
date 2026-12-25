import { gradeOf, isWeighted, same, type GradedCourse } from './grading';
import type { Cutoff } from './personal-store';
import type { AssignmentRecord } from './types';

/** Made-up scores for one course. They are kept only while the page is open and never saved with real grades. */
export interface WhatIf {
  /** By assignment id. */
  scores: Record<string, number>;
  added: AddedWork[];
}

export interface AddedWork {
  id: string;
  /** The name of its rule. Null when the course has none. */
  kind: string | null;
  score: number | null;
  possible: number | null;
}

export const NO_WHAT_IF: WhatIf = { scores: {}, added: [] };
export const hasWhatIf = ({ scores, added }: WhatIf) => Object.keys(scores).length > 0 || added.some((a) => a.score !== null && a.possible !== null);

/** The course's work with the made-up scores in place. The records given are not changed. */
export function applyWhatIf(course: GradedCourse, { scores, added }: WhatIf): AssignmentRecord[] {
  const real = course.assignments.map((a) => (a.id in scores ? withScore(a, scores[a.id]!) : a));
  return [...real, ...added.filter((a) => a.possible !== null).map((a) => asRecord(course, a))];
}

const withScore = (a: AssignmentRecord, score: number | null): AssignmentRecord =>
  ({ ...a, grade: { score, pointsPossible: a.grade?.pointsPossible ?? null, hidden: false, text: null } });

function asRecord(course: GradedCourse, { id, kind, score, possible }: AddedWork): AssignmentRecord {
  const rule = course.rules.find((r) => r.name === kind);
  return {
    id, key: id, courseId: course.id, title: '', origin: '', userId: '', readAt: '', notSeenSince: null, gradingPeriodId: null, dueAt: null,
    status: { submitted: false, state: 'unsubmitted', late: false, missing: false, excused: false }, omitted: false,
    grade: { score, pointsPossible: possible, hidden: false, text: null },
    group: rule && (rule.canvas ?? { name: rule.name, weight: null, dropLowest: 0, dropHighest: 0, neverDrop: [] }),
  };
}

/** Whether a score for this work can change the course grade by the student's or Canvas's rules. */
export const canCount = (a: AssignmentRecord) => !a.omitted && !a.status.excused && !a.notSeenSince;

export type Need =
  | { kind: 'score'; score: number }
  /** Even a zero is enough. */
  | { kind: 'any' }
  /** Full points are not enough. `best` is the percent they give. */
  | { kind: 'impossible'; best: number }
  /** This work has no weight, so no score changes the grade. */
  | { kind: 'no-weight' };

/** The lowest score, to a hundredth of a point, on one piece of work that brings the course to `target` percent. */
export function neededScore(course: GradedCourse, whatIf: WhatIf, work: string | AddedWork, target: number): Need {
  const id = typeof work === 'string' ? work : work.id;
  const others = applyWhatIf(course, { ...whatIf, added: whatIf.added.filter((a) => a.id !== id) }).filter((a) => a.id !== id);
  const item = typeof work === 'string' ? course.assignments.find((a) => a.id === work)! : asRecord(course, work);
  const rule = course.rules.find((r) => same(r.name) === same(item.group?.name ?? ''));
  const possible = item.grade?.pointsPossible ?? 0;
  if (isWeighted(course.rules) && !rule?.weight) return { kind: 'no-weight' };
  // Not rounded to the target: advice should hold where the instructor does not round up. The tiny part is for floating point.
  const percentWith = (score: number) => (gradeOf(course, [...others, withScore(item, score)]).percent ?? 0) + 1e-9;
  if (percentWith(0) >= target) return { kind: 'any' };
  const best = percentWith(possible);
  if (best < target) return { kind: 'impossible', best: Math.floor(best * 100) / 100 };
  let low = 0, high = Math.round(possible * 100);
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (percentWith(middle / 100) >= target) high = middle; else low = middle;
  }
  return { kind: 'score', score: high / 100 };
}

interface Counted { points: number; credits: number }

/** The grade points that `credits` more hours must average to bring the GPA to `target`. */
export function neededPoints(target: number, others: Counted[], credits: number): number {
  const total = others.reduce((sum, g) => sum + g.credits, 0) + credits;
  return (target * total - others.reduce((sum, g) => sum + g.points * g.credits, 0)) / credits;
}

/** The lowest letter worth at least `points`. Null when even the best is not enough. */
export const letterWorth = (points: number, cutoffs: Cutoff[]): Cutoff | null =>
  cutoffs.filter((c) => c.from !== null && c.points >= points - 1e-9).sort((a, b) => a.from! - b.from!)[0] ?? null;
