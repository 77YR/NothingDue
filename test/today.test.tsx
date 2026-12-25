// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { endOfDay, localDay } from '../src/dates';
import type { Plan, Task } from '../src/personal-store';
import { buildToday } from '../src/today';
import type { WorkspaceData } from '../src/widgets/types';
import { assignment, click, main, openWidget, ORIGIN, personal, readCourses, readGrades, savePersonal, until } from './app';

const FUTURE = '2099-01-05T12:00:00.000Z', PAST = '2020-01-05T12:00:00.000Z';
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, dueAt: null, priority: 'none', done: false, createdAt: PAST, ...over });
/** A local time, so that day boundaries hold in any time zone. */
const at = (month: number, day: number, hour = 12, minute = 0, year = 2030) => new Date(year, month - 1, day, hour, minute).toISOString();
const data = (now: string, ...tasks: Task[]): WorkspaceData => ({
  canvas: null, allCanvas: null, now: new Date(now),
  personal: { tasks, marks: [], notes: [], layouts: [], grading: [], profile: [], coursePrefs: [], links: [], timer: [], sessions: [], seen: [] },
});
const ids = (now: string, days: number, ...tasks: Task[]) => {
  const { overdue, today, tomorrow, later } = buildToday(data(now, ...tasks), days);
  return [overdue, today, tomorrow, later].map((list) => list.map((i) => i.id));
};
const due = (id: string, dueAt: string, plan?: Plan) => task(id, { dueAt, ...(plan && { plan }) });

test('splits at midnight, by local calendar day', () => {
  const now = at(3, 10, 23, 30);
  expect(ids(now, 7,
    due('passed', at(3, 10, 23, 29)), due('tonight', at(3, 10, 23, 59)), due('after midnight', at(3, 11, 0, 0)),
    due('tomorrow night', at(3, 11, 23, 59)), due('day two', at(3, 12, 0, 0)), due('last', at(3, 17, 23, 59)), due('too far', at(3, 18, 0, 0)),
  )).toEqual([['passed'], ['tonight'], ['after midnight', 'tomorrow night'], ['day two', 'last']]);
});
test('counts days across a month and year end, with the chosen look ahead', () => {
  const tasks = [due('eve', at(1, 1, 9, 0, 2031)), due('third', at(1, 3, 9, 0, 2031)), due('fourth', at(1, 4, 9, 0, 2031))];
  expect(ids(at(12, 31), 3, ...tasks)).toEqual([[], [], ['eve'], ['third']]);
  expect(ids(at(12, 31), 7, ...tasks)[3]).toEqual(['third', 'fourth']);
});
test('uses the earlier of the target and due dates, and keeps overdue for the real due date', () => {
  expect(ids(at(3, 10), 7,
    due('target first', at(3, 20), { targetAt: at(3, 11) }),
    due('due first', at(3, 11), { targetAt: at(3, 20) }),
    due('target passed', at(3, 20), { targetAt: at(3, 8) }),
    due('due passed', at(3, 9), { targetAt: at(3, 20) }),
  )).toEqual([['due passed'], ['target passed'], ['due first', 'target first'], []]);
});
test('shows undated work only when planned for today, and each item once', () => {
  const day = localDay(new Date(at(3, 10)));
  const result = buildToday(data(at(3, 10),
    task('planned', { plan: { day } }), task('undated'), task('planned before', { plan: { day: '2030-03-09' } }),
    due('planned later', at(4, 30), { day }), due('planned overdue', at(3, 1), { day }), task('done', { done: true, plan: { day } }),
  ), 7);
  expect(result.today.map((i) => i.id)).toEqual(['planned later', 'planned']);
  expect(result.counts).toEqual({ overdue: 1, today: 2, tomorrow: 0, later: 0 });
});

const KEY = `${ORIGIN}|7|1|11`;
const summary = () => main.querySelector('.today-summary')?.textContent;
const age = () => main.querySelector('.today-age')?.textContent;
const tonight = () => endOfDay(localDay(new Date()))!;

test('says so when there is nothing, and when nothing has been read', async () => {
  await openWidget('today');
  expect(summary()).toBe('Nothing due today');
  expect(age()).toBe('No Canvas Grades pages have been read yet.');
});
test('shows the age of the Canvas data and the courses never read', async () => {
  await readCourses('Biology', 'History', 'Painting');
  await readGrades('1');
  await openWidget('today');
  expect(age()).toContain('Oldest Canvas Grades read: just now. 2 courses have never been read.');
});
test('folds away more than five overdue items', async () => {
  await savePersonal('tasks', ...[1, 2, 3, 4, 5].map((n) => task(`Old ${n}`, { dueAt: PAST })));
  await openWidget('today');
  expect(main.querySelector('.today details')).toBeNull();
  expect(summary()).toBe('5 overdue · Nothing due today');
});
test('keeps six overdue items closed', async () => {
  await savePersonal('tasks', ...[1, 2, 3, 4, 5, 6].map((n) => task(`Old ${n}`, { dueAt: PAST })));
  await openWidget('today');
  expect(main.querySelector<HTMLDetailsElement>('.today details')!.open).toBe(false);
  expect(main.querySelector('.today summary')!.textContent).toBe('Overdue (6)');
});
test('names both dates when a target is set', async () => {
  await savePersonal('tasks', task('Essay', { dueAt: FUTURE, plan: { targetAt: PAST } }));
  await openWidget('today');
  expect(main.querySelector('.today li .detail')?.textContent).toMatch(/^Target .*2020.* · Due .*2099/);
});
test('ticking Canvas work saves only the personal mark', async () => {
  await readCourses('Biology');
  await readGrades('1', assignment('11', 'Essay', tonight()));
  await savePersonal('marks', { key: KEY, done: false, priority: 'high', plan: { notes: 'Start early' } });
  await openWidget('today');
  expect(main.querySelector('.today a')?.textContent).toBe('Essay');
  await click('Done: Essay');
  await until(async () => expect((await personal()).marks).toEqual([{ key: KEY, done: true, priority: 'high', plan: { notes: 'Start early' } }]));
  expect((await personal()).tasks).toEqual([]);
  expect(main.querySelector('.today li')).toBeNull();
});
test('ticking a task saves it as done', async () => {
  await savePersonal('tasks', task('Mine', { dueAt: PAST }));
  await openWidget('today');
  await click('Done: Mine');
  await until(async () => expect((await personal()).tasks).toEqual([task('Mine', { dueAt: PAST, done: true })]));
});
test('plans work for today and removes it, keeping the due date and other plan fields', async () => {
  const plan = { estimate: 30 };
  await savePersonal('tasks', task('Essay', { dueAt: PAST, plan }));
  await openWidget('today');
  await click('Plan Essay for today');
  await until(async () => expect((await personal()).tasks[0]).toMatchObject({ dueAt: PAST, plan: { estimate: 30, day: localDay(new Date()) } }));
  await click('Remove Essay from today');
  await until(async () => expect((await personal()).tasks[0]!.plan).toEqual({ estimate: 30, day: null }));
});
test('leaves out hidden courses and uses nicknames', async () => {
  await readCourses('Biology', 'History');
  await readGrades('1', assignment('11', 'Cells', tonight()));
  await readGrades('2', assignment('21', 'Treaty', tonight()));
  const prefs = { color: null, info: '' };
  await savePersonal('coursePrefs',
    { ...prefs, key: `${ORIGIN}|7|1`, nickname: 'Bio', hidden: false },
    { ...prefs, key: `${ORIGIN}|7|2`, nickname: '', hidden: true });
  await openWidget('today');
  expect(main.textContent).toContain('Bio · Due');
  expect(main.textContent).not.toContain('Treaty');
});
