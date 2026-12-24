// @vitest-environment jsdom
import { expect, test } from 'vitest';
import type { Grade } from '../src/types';
import { gradeText } from '../src/widgets/grades';
import { assignment, main, openWidget, readCourses, readGrades } from './app';

const grade = (over: Partial<Grade> = {}): Grade => ({ score: null, pointsPossible: 10, hidden: false, text: null, ...over });
const graded = (id: string, title: string, dueAt: string, over: Partial<Grade>) => ({ ...assignment(id, title, dueAt), grade: grade(over) });
const text = () => main.querySelector('.widget-body')!.textContent!;

test.each([
  ['a score', { score: 8.5 }, '8.5 / 10 · 85%'],
  ['a zero', { score: 0 }, '0 / 10 · 0%'],
  ['long decimals', { score: 9.333333 }, '9.33 / 10 · 93.33%'],
  ['extra credit without points', { score: 2, pointsPossible: 0 }, '2 / 0'],
  ['unknown points', { score: 2, pointsPossible: null }, '2'],
  ['a letter with its score', { score: 9, text: 'A-' }, 'A- (9 / 10) · 90%'],
  ['a letter only', { text: 'Complete' }, 'Complete'],
  ['a hidden grade', { hidden: true }, 'Not posted yet'],
  ['no grade', {}, null],
])('words %s', (_n, over, expected) => {
  expect(gradeText(grade(over))).toBe(expected);
});
test('lists graded work per course, newest first, and leaves ungraded work out', async () => {
  await readCourses('Biology', 'History');
  await readGrades('1',
    graded('1', 'Old', '2026-10-01T00:00:00Z', { score: 7 }), graded('2', 'New', '2026-11-01T00:00:00Z', { score: 9 }),
    graded('3', 'Ungraded', '2026-12-01T00:00:00Z', {}));
  await openWidget('grades');
  expect(text()).toMatch(/Biology.*New.*9 \/ 10.*Old.*7 \/ 10/);
  expect(text()).not.toContain('Ungraded');
  expect(text()).toMatch(/History.*Open this course's Grades page/);
});
test('asks for a new visit when a course was read before scores were saved', async () => {
  await readGrades('1', assignment('1', 'Essay'));
  await openWidget('grades');
  expect(text()).toContain("Open this course's Grades page to read its scores");
});
test('can show one course', async () => {
  await readCourses('Biology', 'History');
  await openWidget('grades', { course: '2' });
  expect(text()).toContain('History');
  expect(text()).not.toContain('Biology');
});
