import { expect, test } from 'vitest';
import { buildView } from '../src/view';

const NOW = new Date('2026-12-24T12:00:00Z');
const status = { submitted: false, state: 'unsubmitted', late: false, missing: false, excused: false };
const track = { key: 'k', origin: 'https://school.example', userId: '7', readAt: '2026-12-24T10:00:00Z', notSeenSince: null };
const as = (id: string, dueAt: any, over: object = {}) => ({ ...track, id, courseId: '101', gradingPeriodId: null, title: `A${id}`, dueAt, status, ...over });
const data = (assignments: any[], syncs: any[] = [], courses: any[] = [{ ...track, id: '101', name: 'Bio', term: null, enrollment: 'current', canOpen: true }]) =>
  ({ origin: 'https://school.example', userId: '7', courses, assignments, syncs, changes: [] });
const titles = (v: any, g: string) => v.groups.find((x: any) => x.name === g)?.items.map((i: any) => i.title);

test('groups by due date, soonest first', () => {
  const v = buildView(data([as('1', '2027-02-01T00:00:00Z'), as('2', '2027-01-01T00:00:00Z'), as('3', '2026-12-01T00:00:00Z'), as('4', null), as('5', undefined)]), NOW);
  expect(titles(v, 'Upcoming')).toEqual(['A2', 'A1']);
  expect(titles(v, 'Past due, not submitted')).toEqual(['A3']);
  expect(titles(v, 'No due date')).toEqual(['A4']);
  expect(titles(v, 'Due date unknown')).toEqual(['A5']);
});
test('finished past work is not shown as past due', () => {
  const past = '2026-12-01T00:00:00Z';
  const v = buildView(data([as('1', past, { status: { ...status, submitted: true } }), as('2', past, { status: { ...status, excused: true } }), as('3', past, { status: { ...status, state: 'graded' } })]), NOW);
  expect(titles(v, 'Past due, not submitted')).toBeUndefined();
  expect(titles(v, 'Done')).toEqual(['A1', 'A2', 'A3']);
});
test('work Canvas marks missing stays past due even when graded', () => {
  const v = buildView(data([as('1', '2026-12-01T00:00:00Z', { status: { ...status, state: 'graded', missing: true } })]), NOW);
  expect(titles(v, 'Past due, not submitted')).toEqual(['A1']);
});
test('labels status without claiming graded work was submitted', () => {
  const v = buildView(data([as('1', null, { status: { ...status, state: 'graded', late: true } })]), NOW);
  expect(v.groups[0]?.items[0]?.statusText).toBe('Graded, late');
});
test('separates records Canvas stopped listing', () => {
  const v = buildView(data([as('1', '2027-01-01T00:00:00Z', { notSeenSince: '2026-12-20T00:00:00Z' })]), NOW);
  expect(titles(v, 'No longer listed in Canvas')).toEqual(['A1']);
});
test('says when a course has never been read', () => {
  expect(buildView(data([]), NOW).courses[0]).toMatchObject({ name: 'Bio', freshness: 'Not read yet', gradesUrl: 'https://school.example/courses/101/grades' });
});
test('shows data age and the last failure', () => {
  const sync = { page: 'grades', courseId: '101', lastSuccessAt: '2026-12-22T12:00:00Z', lastAttemptAt: '2026-12-24T11:00:00Z', lastFailure: 'page-not-recognized' };
  expect(buildView(data([], [sync]), NOW).courses[0]).toMatchObject({ freshness: 'Read 2 days ago', problem: 'The last visit could not be read. Showing earlier data.' });
});
test('names a course by id until the Courses page is read', () => {
  const sync = { page: 'grades', courseId: '101', lastSuccessAt: '2026-12-24T11:58:00Z', lastFailure: null };
  expect(buildView(data([as('1', null)], [sync], []), NOW).courses[0]).toMatchObject({ name: 'Course 101', freshness: 'Read 2 minutes ago' });
});
test('notes when a course shows one grading period only', () => {
  expect(buildView(data([as('1', null, { gradingPeriodId: '3' })]), NOW).courses[0]?.partial).toBe(true);
});
test('lists a course that has not opened, without a link', () => {
  const course = { ...track, id: '9', name: 'Chem', term: null, enrollment: 'future', canOpen: false };
  expect(buildView(data([], [], [course]), NOW).courses[0]).toMatchObject({ name: 'Chem', freshness: 'Not open yet', gradesUrl: null });
});
test('hides past courses that were never read', () => {
  const course = { ...track, id: '9', name: 'Old', term: null, enrollment: 'past', canOpen: true };
  expect(buildView(data([], [], [course]), NOW).courses).toEqual([]);
});
