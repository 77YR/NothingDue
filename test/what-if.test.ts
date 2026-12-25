import { expect, test } from 'vitest';
import { courseHistory, emptySetup, gradeOf, rulesFor, STANDARD_CUTOFFS, type GradedCourse } from '../src/grading';
import { applyWhatIf, hasWhatIf, letterWorth, neededPoints, neededScore, NO_WHAT_IF, type AddedWork } from '../src/what-if';
import type { AssignmentGroup, AssignmentRecord } from '../src/types';

const group = (name: string, weight: number | null = null, dropLowest = 0): AssignmentGroup => ({ name, weight, dropLowest, dropHighest: 0, neverDrop: [] });
const work = (id: string, score: number | null, possible: number | null, g?: AssignmentGroup, dueAt: string | null = null): AssignmentRecord => ({
  id, key: id, title: id, courseId: '1', origin: '', userId: '7', readAt: '', notSeenSince: null, gradingPeriodId: null, dueAt,
  status: { submitted: false, state: '', late: false, missing: false, excused: false },
  grade: { score, pointsPossible: possible, hidden: false, text: null }, group: g, omitted: false,
});
const course = (...assignments: AssignmentRecord[]): GradedCourse =>
  ({ key: '1', id: '1', name: 'C', assignments, setup: emptySetup('1'), rules: rulesFor(assignments, []), credits: 3, inGpa: true });
const percent = (c: GradedCourse, list?: AssignmentRecord[]) => gradeOf(c, list).percent;

test('made-up scores change the estimate and leave the real records alone', () => {
  const c = course(work('hw', 80, 100, group('Homework', 40)), work('final', null, 100, group('Exams', 60)));
  const before = structuredClone(c);
  const added: AddedWork = { id: 'new', kind: 'Homework', score: 100, possible: 100 };
  expect(percent(c, applyWhatIf(c, { scores: { final: 90 }, added: [added] }))).toBeCloseTo(0.4 * 90 + 0.6 * 90);
  expect(c).toEqual(before);
  expect(percent(c)).toBeCloseTo(80);
});
test('added work without a score or points does not count', () => {
  const c = course(work('hw', 80, 100, group('Homework')));
  const added = [{ id: 'a', kind: 'Homework', score: null, possible: 100 }, { id: 'b', kind: 'Homework', score: 5, possible: null }];
  expect(hasWhatIf({ scores: {}, added })).toBe(false);
  expect(percent(c, applyWhatIf(c, { scores: {}, added }))).toBeCloseTo(80);
});
test('finds the score needed on a final', () => {
  const c = course(work('hw', 80, 100, group('Homework', 40)), work('final', null, 100, group('Exams', 60)));
  // 0.4 × 80 + 0.6 × x = 86
  expect(neededScore(c, NO_WHAT_IF, 'final', 86)).toEqual({ kind: 'score', score: 90 });
  expect(neededScore(c, NO_WHAT_IF, 'final', 93)).toEqual({ kind: 'impossible', best: 92 });
  expect(neededScore(c, NO_WHAT_IF, 'final', 30)).toEqual({ kind: 'any' });
  expect(neededScore(c, { scores: { hw: 100, final: 5 }, added: [] }, 'final', 94)).toEqual({ kind: 'score', score: 90 });
});
test('works by points without weights, and for a test that is not listed', () => {
  const c = course(work('a', 80, 100, group('Tests')));
  expect(neededScore(c, NO_WHAT_IF, { id: 'x', kind: 'Tests', score: null, possible: 50 }, 85)).toEqual({ kind: 'score', score: 47.5 });
  expect(neededScore(course(), NO_WHAT_IF, { id: 'x', kind: null, score: null, possible: 50 }, 90)).toEqual({ kind: 'score', score: 45 });
});
test('says when the work has no weight', () => {
  const c = course(work('hw', 80, 100, group('Homework', 100)), work('x', null, 10, group('Survey')), work('y', null, 10));
  expect(neededScore(c, NO_WHAT_IF, 'x', 85)).toEqual({ kind: 'no-weight' });
  expect(neededScore(c, NO_WHAT_IF, 'y', 85)).toEqual({ kind: 'no-weight' });
});
test('the needed score is enough and a hundredth less is not, also with dropped scores', () => {
  let seed = 11, found = 0;
  const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  for (let round = 0; round < 200; round++) {
    const g = group('A', 50, random(3)), h = group('B', 50);
    const c = course(...Array.from({ length: 4 }, (_, i) => work(`a${i}`, random(60), 60, g)), work('b', random(100), 100, h), work('t', null, 20 + random(80), g));
    const target = 30 + random(60);
    const need = neededScore(c, NO_WHAT_IF, 't', target);
    if (need.kind !== 'score') continue;
    found++;
    const at = (s: number) => percent(c, applyWhatIf(c, { scores: { t: s }, added: [] }))! + 1e-9;
    expect(at(need.score)).toBeGreaterThanOrEqual(target);
    expect(at(need.score - 0.01)).toBeLessThan(target);
  }
  expect(found).toBeGreaterThan(20);
});
test('stays quick with 500 assignments and dropped scores', () => {
  const g = group('A', 50, 3), h = group('B', 50);
  const c = course(...Array.from({ length: 500 }, (_, i) => work(`a${i}`, i % 60, 60, i % 2 ? g : h)), work('t', null, 100, h));
  const start = performance.now();
  for (const { from } of STANDARD_CUTOFFS) if (from) neededScore(c, NO_WHAT_IF, 't', from / 2);
  expect(performance.now() - start).toBeLessThan(500);
});
test('points and letters needed for a GPA', () => {
  expect(neededPoints(3.5, [{ points: 3, credits: 3 }], 3)).toBeCloseTo(4);
  expect(neededPoints(3, [], 3)).toBeCloseTo(3);
  expect(letterWorth(3.2, STANDARD_CUTOFFS)?.letter).toBe('B+');
  expect(letterWorth(4, STANDARD_CUTOFFS)?.letter).toBe('A');
  expect(letterWorth(4.1, STANDARD_CUTOFFS)).toBeNull();
  expect(letterWorth(-1, STANDARD_CUTOFFS)?.letter).toBe('F');
});
test('course history ends today with everything graded', () => {
  const g = group('A'), at = (d: number) => new Date(2027, 0, d, 23, 59).toISOString();
  const history = courseHistory(course(work('1', 90, 100, g, at(2)), work('2', 70, 100, g, at(4)), work('3', 100, 100, g)), new Date(2027, 0, 9, 9));
  expect(history.map((p) => [new Date(p.at).getDate(), Math.round(p.value)])).toEqual([[2, 90], [4, 80], [9, 87]]);
});
