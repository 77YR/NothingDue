import { localDay } from './dates';
import type { CourseGrading, Cutoff, PersonalData, Profile, WeightRule } from './personal-store';
import type { CachedData } from './store';
import type { AssignmentGroup, AssignmentRecord } from './types';
import { buildView } from './view';

/** Canvas's default letter grades with the usual 4.0 scale. A null `from` means the letter is not used. */
export const STANDARD_CUTOFFS: Cutoff[] = [
  { letter: 'A+', from: null, points: 4 }, { letter: 'A', from: 94, points: 4 }, { letter: 'A-', from: 90, points: 3.67 },
  { letter: 'B+', from: 87, points: 3.33 }, { letter: 'B', from: 84, points: 3 }, { letter: 'B-', from: 80, points: 2.67 },
  { letter: 'C+', from: 77, points: 2.33 }, { letter: 'C', from: 74, points: 2 }, { letter: 'C-', from: 70, points: 1.67 },
  { letter: 'D+', from: 67, points: 1.33 }, { letter: 'D', from: 64, points: 1 }, { letter: 'D-', from: 61, points: 0.67 },
  { letter: 'F', from: 0, points: 0 },
];
export const DEFAULT_CREDITS = 3;

/** How one kind of work counts: the student's own numbers where given, otherwise Canvas's. */
export interface Rule {
  name: string;
  weight: number | null;
  dropLowest: number;
  /** What the student entered, if anything. */
  own: WeightRule | null;
  /** What Canvas says. Null when the course has no work of this name. */
  canvas: AssignmentGroup | null;
}

export interface CourseGrade {
  /** Null when nothing counts yet. */
  percent: number | null;
  letter: string | null;
  points: number | null;
  /** Percent by rule name. */
  byRule: Map<string, number>;
}

export interface GradedCourse {
  key: string;
  id: string;
  name: string;
  /** Work Canvas still lists. */
  assignments: AssignmentRecord[];
  setup: CourseGrading;
  rules: Rule[];
  credits: number;
  inGpa: boolean;
}

/** Names match across courses whatever their capitals and spacing. */
export const same = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

export const emptySetup = (key: string): CourseGrading => ({ key, weights: [], cutoffs: null, credits: null, inGpa: null });

export function rulesFor(assignments: AssignmentRecord[], weights: WeightRule[]): Rule[] {
  const rules = new Map<string, Rule>();
  for (const { group } of assignments) {
    if (!group || rules.has(same(group.name))) continue;
    rules.set(same(group.name), { name: group.name, weight: group.weight, dropLowest: group.dropLowest, own: null, canvas: group });
  }
  for (const own of weights) {
    const known = rules.get(same(own.name));
    rules.set(same(own.name), {
      name: known?.name ?? own.name,
      weight: own.weight ?? known?.weight ?? null,
      dropLowest: own.dropLowest ?? known?.dropLowest ?? 0,
      own,
      canvas: known?.canvas ?? null,
    });
  }
  return [...rules.values()];
}

interface Item { id: string; score: number; possible: number }
const ratio = (items: Item[]) => {
  const possible = items.reduce((sum, i) => sum + i.possible, 0);
  return possible > 0 ? items.reduce((sum, i) => sum + i.score, 0) / possible : 0;
};

/**
 * Drops the items that help the total most (`sign` 1) or least (`sign` -1), as Canvas does. That is not always the lowest
 * percent when items have different points. At least one item stays.
 */
function drop(items: Item[], count: number, never: string[], sign: 1 | -1): Item[] {
  const fixed = items.filter((i) => never.includes(i.id));
  const open = items.filter((i) => !never.includes(i.id));
  const keep = Math.max(open.length - count, fixed.length > 0 ? 0 : 1);
  if (count <= 0 || keep >= open.length) return items;
  let kept = items;
  for (let round = 0, last = NaN; round < 50; round++) {
    const target = ratio(kept);
    if (target === last) break;
    last = target;
    const gain = (i: Item) => sign * (i.score - target * i.possible);
    kept = [...fixed, ...[...open].sort((a, b) => gain(b) - gain(a)).slice(0, keep)];
  }
  return kept;
}

/** An estimate from graded work only, the way Canvas works out a current grade. Nothing ungraded, hidden or excused counts. */
export function courseGrade(assignments: AssignmentRecord[], rules: Rule[], cutoffs: Cutoff[] | null): CourseGrade {
  const groups = new Map<string, Item[]>();
  for (const { id, grade, status, omitted, group, notSeenSince } of assignments) {
    if (notSeenSince || omitted || status.excused || !grade || grade.hidden || grade.score === null || grade.pointsPossible === null) continue;
    const name = same(group?.name ?? '');
    groups.set(name, [...(groups.get(name) ?? []), { id, score: grade.score, possible: grade.pointsPossible }]);
  }
  const byRule = new Map<string, number>();
  for (const rule of rules) {
    const items = groups.get(same(rule.name));
    if (!items) continue;
    const never = rule.canvas?.neverDrop ?? [];
    const kept = drop(drop(items, rule.dropLowest, never, 1), rule.canvas?.dropHighest ?? 0, never, -1);
    groups.set(same(rule.name), kept);
    if (kept.some((i) => i.possible > 0)) byRule.set(rule.name, ratio(kept) * 100);
  }
  const percent = total(groups, rules, byRule);
  const cutoff = percent === null ? null : letterFor(percent, cutoffs ?? STANDARD_CUTOFFS);
  return { percent, letter: cutoff?.letter ?? null, points: cutoff?.points ?? null, byRule };
}

function total(groups: Map<string, Item[]>, rules: Rule[], byRule: Map<string, number>): number | null {
  if (!isWeighted(rules)) {
    const items = [...groups.values()].flat();
    return items.some((i) => i.possible > 0) ? ratio(items) * 100 : null;
  }
  return weightedPercent(rules, byRule);
}

/** The course percent from an average for each kind of work, by rule name. Kinds without an average are left out. */
export function weightedPercent(rules: Rule[], byRule: Map<string, number>): number | null {
  const counted = rules.filter((r) => r.weight && byRule.has(r.name));
  const weight = counted.reduce((sum, r) => sum + r.weight!, 0);
  if (weight === 0) return null;
  // Weights above 100 are extra credit. Below 100, the graded kinds of work stand for the whole grade.
  return counted.reduce((sum, r) => sum + r.weight! * byRule.get(r.name)!, 0) / Math.min(weight, 100);
}

export const isWeighted = (rules: Rule[]) => rules.some((r) => r.weight !== null);

export function letterFor(percent: number, cutoffs: Cutoff[]): Cutoff | null {
  const rounded = Math.round(percent * 100) / 100;
  return cutoffs.filter((c) => c.from !== null && rounded >= c.from).sort((a, b) => b.from! - a.from!)[0] ?? null;
}

export function gradedCourses(canvas: CachedData | null, personal: PersonalData, now: Date): GradedCourse[] {
  if (!canvas) return [];
  return buildView(canvas, now).courses.map(({ id, name }) => {
    const key = [canvas.origin, canvas.userId, id].join('|');
    const assignments = canvas.assignments.filter((a) => a.courseId === id && !a.notSeenSince);
    const setup = personal.grading.find((g) => g.key === key) ?? emptySetup(key);
    const past = canvas.courses.find((c) => c.id === id)?.enrollment === 'past';
    return {
      key, id, name, assignments, setup, rules: rulesFor(assignments, setup.weights),
      credits: setup.credits ?? DEFAULT_CREDITS, inGpa: setup.inGpa ?? !past,
    };
  });
}

export const gradeOf = (c: GradedCourse, assignments = c.assignments) => courseGrade(assignments, c.rules, c.setup.cutoffs);

/** Null when no course has a grade and no earlier GPA was entered. */
export function gpa(grades: { points: number | null; credits: number }[], profile: Profile | undefined): number | null {
  const all = grades.filter((g) => g.points !== null);
  if (profile?.priorGpa != null && profile.priorCredits) all.push({ points: profile.priorGpa, credits: profile.priorCredits });
  const credits = all.reduce((sum, g) => sum + g.credits, 0);
  return credits > 0 ? all.reduce((sum, g) => sum + g.points! * g.credits, 0) / credits : null;
}

/**
 * The cumulative GPA after each day graded work was due, ending with today. Canvas does not give the date of a grade, so the
 * due date stands for it. Work without one counts only in the last point.
 */
export function gpaHistory(courses: GradedCourse[], profile: Profile | undefined, now: Date): { at: number; gpa: number }[] {
  const counted = courses.filter((c) => c.inGpa);
  return byDueDay(counted.flatMap((c) => c.assignments), now, (upTo) => {
    const grades = counted.map((c) => ({ credits: c.credits, points: gradeOf(c, upTo(c.assignments)).points }));
    return grades.some((g) => g.points !== null) ? gpa(grades, profile) : null;
  }).map(({ at, value }) => ({ at, gpa: value }));
}

/** One course's percent after each day graded work was due, like `gpaHistory`. */
export const courseHistory = (course: GradedCourse, now: Date) =>
  byDueDay(course.assignments, now, (upTo) => gradeOf(course, upTo(course.assignments)).percent);

function byDueDay(
  all: AssignmentRecord[], now: Date, valueOf: (upTo: (list: AssignmentRecord[]) => AssignmentRecord[]) => number | null,
): { at: number; value: number }[] {
  const dayOf = (a: AssignmentRecord) => (a.dueAt && Date.parse(a.dueAt) <= now.getTime() ? localDay(new Date(a.dueAt)) : null);
  const today = localDay(now);
  const days = new Set(all.filter((a) => a.grade?.score != null).map(dayOf));
  const past = [...days].filter((d) => d !== null && d < today).sort() as string[];
  return [...past, null].flatMap((day) => {
    const value = valueOf((list) => (day === null ? list : list.filter((a) => (dayOf(a) ?? '9') <= day)));
    return value === null ? [] : [{ at: new Date(`${day ?? today}T12:00`).getTime(), value }];
  });
}

/** This course's weights, drops and cutoffs for another course. Credits and "count in GPA" stay as they are there. */
export const copySetup = (from: GradedCourse, to: GradedCourse): CourseGrading => ({
  ...to.setup,
  weights: from.rules.filter((r) => r.weight !== null || r.own).map(({ name, weight, dropLowest }) => ({ name, weight, dropLowest })),
  cutoffs: from.setup.cutoffs,
});

/** What to check in a weighted course, in words. Null when all is well. */
export function weightProblem(rules: Rule[]): string | null {
  if (!isWeighted(rules)) return null;
  const missing = rules.filter((r) => r.weight === null).map((r) => r.name);
  if (missing.length > 0) return `No weight for ${missing.join(', ')}, so that work does not count.`;
  const sum = Math.round(rules.reduce((s, r) => s + r.weight!, 0) * 100) / 100;
  return sum === 100 ? null : `The weights add up to ${sum}%, not 100%.`;
}
