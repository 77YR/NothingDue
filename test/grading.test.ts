import { describe, expect, test } from 'vitest';
import { courseGrade, gpa, gpaHistory, copySetup, emptySetup, rulesFor, weightProblem, type GradedCourse } from '../src/grading';
import type { AssignmentGroup, AssignmentRecord } from '../src/types';

const group = (name: string, weight: number | null = null, over: Partial<AssignmentGroup> = {}): AssignmentGroup =>
  ({ name, weight, dropLowest: 0, dropHighest: 0, neverDrop: [], ...over });
let next = 1;
const work = (score: number | null, possible: number, in_: AssignmentGroup | undefined, over: Partial<AssignmentRecord> = {}): AssignmentRecord => {
  const id = String(next++);
  return {
    id, key: id, title: id, courseId: '1', origin: '', userId: '7', readAt: '', notSeenSince: null, gradingPeriodId: null, dueAt: null,
    status: { submitted: true, state: 'graded', late: false, missing: false, excused: false },
    grade: { score, pointsPossible: possible, hidden: false, text: null }, group: in_, omitted: false, ...over,
  };
};
const grade = (list: AssignmentRecord[], weights: Parameters<typeof rulesFor>[1] = []) => courseGrade(list, rulesFor(list, weights), null);
const own = (name: string, weight: number | null, dropLowest: number | null = null) => ({ name, weight, dropLowest });

describe('courseGrade', () => {
  test('adds up points when there are no weights', () => {
    expect(grade([work(8, 10, group('A')), work(45, 90, group('B'))]).percent).toBeCloseTo(53);
  });
  test('uses weights, and only of work that has been graded', () => {
    const list = [work(9, 10, group('Homework', 40)), work(70, 100, group('Exams', 40)), work(null, 100, group('Final', 20))];
    expect(grade(list).percent).toBeCloseTo((40 * 90 + 40 * 70) / 80);
  });
  test('weights above 100 are extra credit', () => {
    expect(grade([work(9, 10, group('A', 100)), work(10, 10, group('Bonus', 5))]).percent).toBeCloseTo(95);
  });
  test("the student's weight replaces Canvas's, whatever the capitals", () => {
    const list = [work(10, 10, group('Homework', 50)), work(5, 10, group('Exams', 50))];
    expect(grade(list, [own('HOMEWORK ', 0), own('exams', 100)]).percent).toBeCloseTo(50);
  });
  test('leaves out hidden, excused, omitted, ungraded and no longer listed work', () => {
    const g = group('A');
    const excused = { status: { submitted: true, state: 'graded', late: false, missing: false, excused: true } };
    expect(grade([
      work(8, 10, g), work(0, 10, g, excused), work(0, 10, g, { omitted: true }), work(null, 10, g), work(0, 10, g, { notSeenSince: 'x' }),
      work(null, 10, g, { grade: { score: null, pointsPossible: 10, hidden: true, text: null } }),
    ]).percent).toBeCloseTo(80);
  });
  test('says nothing when nothing is graded', () => {
    expect(grade([work(null, 10, group('A'))])).toMatchObject({ percent: null, letter: null, points: null });
    expect(grade([])).toMatchObject({ percent: null });
  });
  test('extra credit without points adds to the score', () => {
    expect(grade([work(9, 10, group('A')), work(1, 0, group('A'))]).percent).toBeCloseTo(100);
  });
  test.each([[94, 'A', 4], [93.996, 'A', 4], [93.9, 'A-', 3.67], [60, 'F', 0]])('%f percent is %s', (score, letter, points) => {
    expect(grade([work(score, 100, group('A'))])).toMatchObject({ letter, points });
  });
});

describe('dropping the lowest', () => {
  test('finds the best total, checked against every choice', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let round = 0; round < 200; round++) {
      const items = Array.from({ length: 3 + random(5) }, () => { const p = 5 + random(95); return [random(p + 1), p] as const; });
      const count = 1 + random(2);
      let best = 0;
      for (let mask = 0; mask < 1 << items.length; mask++) {
        const kept = items.filter((_, i) => mask & (1 << i));
        if (kept.length !== items.length - count) continue;
        best = Math.max(best, (100 * kept.reduce((s, i) => s + i[0], 0)) / kept.reduce((s, i) => s + i[1], 0));
      }
      expect(grade(items.map(([s, p]) => work(s, p, group('A', null, { dropLowest: count })))).percent).toBeCloseTo(best, 6);
    }
  });
  test('never drops protected work or the last item', () => {
    const low = work(0, 10, undefined);
    const g = group('A', null, { dropLowest: 1, neverDrop: [low.id] });
    expect(grade([{ ...low, group: g }, work(5, 10, g), work(10, 10, g)]).percent).toBeCloseTo(50);
    expect(grade([work(4, 10, group('A', null, { dropLowest: 3 }))]).percent).toBeCloseTo(40);
  });
});

const course = (id: string, assignments: AssignmentRecord[], over: Partial<GradedCourse> = {}): GradedCourse => ({
  key: id, id, name: id, assignments, setup: emptySetup(id), rules: rulesFor(assignments, over.setup?.weights ?? []), credits: 3, inGpa: true, ...over,
});

describe('GPA', () => {
  test('is weighted by credit hours and includes earlier semesters', () => {
    const grades = [{ points: 4, credits: 3 }, { points: 2, credits: 1 }, { points: null, credits: 3 }];
    expect(gpa(grades, undefined)).toBeCloseTo(3.5);
    expect(gpa(grades, { id: 'me', priorGpa: 3, priorCredits: 4 })).toBeCloseTo(3.25);
    expect(gpa(grades, { id: 'me', priorGpa: 3, priorCredits: null })).toBeCloseTo(3.5);
    expect(gpa([], undefined)).toBeNull();
  });
  test('history follows due dates and ends today with everything graded', () => {
    const g = group('A');
    const due = (d: number) => ({ dueAt: new Date(2027, 0, d, 23, 59).toISOString() });
    const courses = [
      course('1', [work(95, 100, g, due(5)), work(75, 100, g, due(8)), work(100, 100, g, due(20)), work(null, 100, g, due(9))]),
      course('2', [work(95, 100, g, due(8))]), course('3', [work(0, 100, g, due(5))], { inGpa: false }),
    ];
    const history = gpaHistory(courses, undefined, new Date(2027, 0, 10, 9));
    expect(history.map((p) => new Date(p.at).getDate())).toEqual([5, 8, 10]);
    expect(history.map((p) => p.gpa)).toEqual([4, 3.5, (3.67 + 4) / 2].map((n) => expect.closeTo(n, 5)));
  });
  test('has no history before anything is graded, even with an earlier GPA', () => {
    expect(gpaHistory([course('1', [work(null, 10, group('A'))])], { id: 'me', priorGpa: 3, priorCredits: 30 }, new Date())).toEqual([]);
  });
});

test('copying takes the weights in use and the cutoffs, and leaves credits alone', () => {
  const from = course('1', [work(1, 1, group('Homework', 40, { dropLowest: 2 })), work(1, 1, group('Exams', 60))], {
    setup: { ...emptySetup('1'), credits: 4, cutoffs: [{ letter: 'A', from: 90, points: 4 }] },
  });
  const to = course('2', [work(1, 1, group('homework')), work(1, 1, group('Essays'))], { setup: { ...emptySetup('2'), credits: 1, inGpa: false } });
  const next = copySetup(from, to);
  expect(next).toEqual({ key: '2', credits: 1, inGpa: false, cutoffs: from.setup.cutoffs, weights: [own('Homework', 40, 2), own('Exams', 60, 0)] });
  expect(weightProblem(rulesFor(to.assignments, next.weights))).toBe('No weight for Essays, so that work does not count.');
});
test('weightProblem is quiet without weights and at 100', () => {
  expect(weightProblem(rulesFor([work(1, 1, group('A'))], []))).toBeNull();
  expect(weightProblem(rulesFor([work(1, 1, group('A', 100))], []))).toBeNull();
  expect(weightProblem(rulesFor([work(1, 1, group('A', 70))], []))).toBe('The weights add up to 70%, not 100%.');
});
