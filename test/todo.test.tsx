// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { endOfDay } from '../src/dates';
import type { Task } from '../src/personal-store';
import { assignment, click, fill, main, openWidget, ORIGIN, personal, readCourses, readGrades, savePersonal, until } from './app';

const FUTURE = '2099-01-05T12:00:00.000Z', PAST = '2020-01-05T12:00:00.000Z';
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, dueAt: null, priority: 'none', done: false, createdAt: PAST, ...over });
const KEY = `${ORIGIN}|7|1|11`;
const titles = (scope = '.widget-body > ul') => [...main.querySelectorAll(`${scope} > li > .row > .grow`)].map((e) => e.firstChild?.textContent);
const tick = (title: string) => click(`Done: ${title}`);

test('adds a task with a due date and priority', async () => {
  await openWidget('todo');
  await fill('New task', '  Buy lab coat ');
  await fill('New task due date', '2099-03-01');
  await fill('New task priority', 'high');
  await click('Add');
  expect(titles()).toEqual(['Buy lab coat']);
  await until(async () => expect((await personal()).tasks).toMatchObject([
    { title: 'Buy lab coat', dueAt: endOfDay('2099-03-01'), priority: 'high', done: false },
  ]));
});
test('ignores an empty task', async () => {
  await openWidget('todo');
  await fill('New task', '   ');
  await click('Add');
  expect(main.textContent).toContain('Nothing to do');
});
test('edits a task and keeps its other fields', async () => {
  await savePersonal('tasks', task('Old', { dueAt: endOfDay('2099-03-01'), priority: 'low' }));
  await openWidget('todo');
  await click('Edit Old');
  await fill('Title', 'New');
  await fill('Due date', '');
  await click('Save');
  await until(async () => expect((await personal()).tasks).toEqual([task('Old', { title: 'New', priority: 'low' })]));
});
test('deletes a task only on the second click', async () => {
  await savePersonal('tasks', task('Old'));
  await openWidget('todo');
  await click('Edit Old');
  await click('Delete task');
  expect(titles()).toEqual(['Old']);
  await click('Click again to delete');
  await until(async () => expect((await personal()).tasks).toEqual([]));
});
test('ticking moves a task to the finished list, and back', async () => {
  await savePersonal('tasks', task('A'));
  await openWidget('todo');
  await tick('A');
  expect([titles(), titles('details > ul')]).toEqual([[], ['A']]);
  await tick('A');
  expect(titles()).toEqual(['A']);
});
test('mixes Canvas work and tasks by due date, undated last', async () => {
  await readGrades('1', assignment('11', 'Essay', FUTURE), assignment('12', 'Undated'));
  await savePersonal('tasks', task('Late', { dueAt: PAST }));
  await openWidget('todo');
  expect(titles()).toEqual(['Late', 'Essay', 'Undated']);
  expect(main.querySelector('.overdue')?.textContent).toContain('Overdue');
});
test('sorts by priority, then due date', async () => {
  await savePersonal('tasks', task('Low', { priority: 'low', dueAt: PAST }), task('High later', { priority: 'high', dueAt: FUTURE }), task('High', { priority: 'high', dueAt: PAST }));
  await openWidget('todo', { sort: 'priority' });
  expect(titles()).toEqual(['High', 'High later', 'Low']);
});
test('can show only one source', async () => {
  await readGrades('1', assignment('11', 'Essay', FUTURE));
  await savePersonal('tasks', task('Mine'));
  await openWidget('todo', { source: 'canvas' });
  expect(titles()).toEqual(['Essay']);
  expect(main.querySelector('[aria-label="New task"]')).toBeNull();
});
test('ticking Canvas work is personal: the Canvas status stays, and a new read keeps the tick', async () => {
  await readCourses('Biology');
  await readGrades('1', assignment('11', 'Essay', FUTURE));
  await openWidget('todo');
  await tick('Essay');
  expect(main.querySelector('details')?.textContent).toContain('Biology · Not submitted in Canvas');
  await until(async () => expect((await personal()).marks).toEqual([{ key: KEY, done: true, priority: 'none' }]));
  await readGrades('1', assignment('11', 'Essay v2', FUTURE));
  new BroadcastChannel('canvas-cache-updated').postMessage(null);
  await until(() => expect(titles('details > ul')).toEqual(['Essay v2']));
});
test('work Canvas counts as done is finished without a personal tick', async () => {
  await readGrades('1', assignment('11', 'Essay', PAST, { submitted: true }));
  await openWidget('todo');
  expect(titles('details > ul')).toEqual(['Essay']);
  expect(main.querySelector<HTMLInputElement>('[type=checkbox]')?.checked).toBe(false);
});
test('work Canvas stopped listing stays only if the student added something to it', async () => {
  await readGrades('1', assignment('11', 'Marked', FUTURE), assignment('12', 'Unmarked', FUTURE));
  await savePersonal('marks', { key: KEY, done: false, priority: 'high' });
  await readGrades('1');
  await openWidget('todo');
  expect(titles()).toEqual(['Marked']);
  expect(main.textContent).toContain('No longer listed in Canvas');
});
test('adds, ticks and removes steps on Canvas work', async () => {
  await readGrades('1', assignment('11', 'Essay', FUTURE));
  await openWidget('todo');
  await click('Edit Essay');
  await fill('New step', 'Outline');
  await click('Add step');
  await until(async () => expect((await personal()).marks).toMatchObject([{ key: KEY, subtasks: [{ title: 'Outline', done: false }] }]));
  await click('Remove step Outline');
  await until(async () => expect((await personal()).marks).toMatchObject([{ subtasks: [] }]));
});
