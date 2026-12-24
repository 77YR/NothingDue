// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { assignment, click, fill, main, open, openWidget, readCourses, readGrades, saved, until } from './app';

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const text = () => main.querySelector('.widget-body')!.textContent!;

test('separates past due from upcoming, with relative dates', async () => {
  await readGrades('1', assignment('1', 'Lab', inDays(-3)), assignment('2', 'Essay', inDays(5)));
  await openWidget('assignments');
  expect(main.querySelector('.past-due')!.textContent).toMatch(/Past due, not submitted \(1\)Lab.*3 days ago/);
  expect(text()).toMatch(/Upcoming \(1\)Essay.*in 5 days/);
});
test('limits how far ahead it looks, but keeps past due and undated work', async () => {
  await readGrades('1', assignment('1', 'Lab', inDays(-30)), assignment('2', 'Soon', inDays(6)), assignment('3', 'Later', inDays(9)), assignment('4', 'Undated'));
  await openWidget('assignments', { ahead: '7' });
  for (const shown of ['Lab', 'Soon', 'Undated']) expect(text()).toContain(shown);
  expect(text()).not.toContain('Later');
});
test('filters by a course chosen from the courses that were read', async () => {
  await readCourses('Biology', 'History');
  await readGrades('1', assignment('1', 'Lab', inDays(1)));
  await readGrades('2', assignment('2', 'Essay', inDays(1)));
  await openWidget('assignments');
  await click('Edit layout');
  await fill('Course', '2');
  expect(text()).toContain('Essay');
  expect(text()).not.toContain('Lab');
  await until(async () => expect((await saved())?.[0]?.settings).toEqual({ course: '2' }));
});
test('shows all courses when the chosen one is no longer known', async () => {
  await readGrades('1', assignment('1', 'Lab', inDays(1)));
  await openWidget('assignments', { course: '99' });
  expect(text()).toContain('Lab');
});
test('says when an assignment has an unknown due date', async () => {
  await readGrades('1', { ...assignment('1', 'Mystery'), dueAt: undefined });
  await openWidget('assignments');
  expect(text()).toContain('Due date unknown (1)Mystery');
});
test('a course shows its next unfinished deadline and links', async () => {
  await readCourses('Biology');
  await readGrades('1', assignment('1', 'Done', inDays(1), { submitted: true }), assignment('2', 'Later', inDays(9)), assignment('3', 'Next', inDays(2)));
  await openWidget('courses');
  expect(text()).toContain('Next: Next, in 2 days');
  expect([...main.querySelectorAll('.widget-body a')].map((a) => new URL((a as HTMLAnchorElement).href).pathname))
    .toEqual(['/courses/1', '/courses/1/assignments/3', '/courses/1/assignments', '/courses/1/grades']);
});
test('widgets say so before anything has been read', async () => {
  await open();
  expect(main.textContent).toContain('No assignments read yet');
  expect(main.textContent).toContain('No courses read yet');
});
