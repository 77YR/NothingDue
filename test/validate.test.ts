import { expect, test } from 'vitest';
import { parseReadResult } from '../src/validate';
import { readPage } from '../src/readers';
import { at, coursesPage, gradesPage } from './pages';

const good = () => JSON.parse(JSON.stringify(readPage(at(gradesPage(), '/courses/101/grades')) ?? {}));

test('accepts what the page readers produce', () => {
  expect(parseReadResult(good())).toEqual(good());
  const courses = readPage(at(coursesPage(), '/courses'));
  expect(parseReadResult(courses)).toEqual(courses);
});
test('drops fields it does not know', () => {
  const m = good();
  m.read.assignments[0].comment = 'private';
  expect(parseReadResult(m)).toEqual(good());
});
test.each([
  ['null', () => null],
  ['a non-numeric course id', () => { const m = good(); m.read.courseId = '../1'; return m; }],
  ['a bad due date', () => { const m = good(); m.read.assignments[0].dueAt = 'soon'; return m; }],
  ['a non-boolean flag', () => { const m = good(); m.read.assignments[0].status.late = 'yes'; return m; }],
  ['a score that is not a number', () => { const m = good(); m.read.assignments[0].grade.score = '9'; return m; }],
  ['duplicate assignments', () => { const m = good(); m.read.assignments.push(m.read.assignments[0]); return m; }],
  ['an unknown failure reason', () => ({ ok: false, page: 'grades', courseId: '1', userId: '7', reason: 'x' })],
])('rejects %s', (_n, make) => {
  expect(parseReadResult(make())).toBeNull();
});
