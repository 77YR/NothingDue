// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { App } from '../src/app/workspace';
import { endOfDay } from '../src/dates';
import type { Task } from '../src/personal-store';
import { loadLatestUser, openStore } from '../src/store';
import { assignment, click, fill, main, openWidget, ORIGIN, personal, readCourses, readGrades, saveLayout, savePersonal, until } from './app';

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
  await click('Close Old');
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
  await click('Delete step Outline');
  await click('Click again to delete');
  await until(async () => expect((await personal()).marks).toMatchObject([{ subtasks: [] }]));
});

/** A page this file opens itself, so that it can be closed and opened again. */
let page: Root | undefined;
const unload = async () => {
  await act(async () => page?.unmount());
  page = undefined;
};
afterEach(unload);
const load = async (settings: Record<string, string> = {}) => {
  await unload();
  await saveLayout([{ id: 'todo', type: 'todo', x: 0, y: 0, w: 6, h: 4, settings }]);
  page = createRoot(main);
  await act(async () => page!.render(<App />));
  await until(() => expect(main.querySelector('.widget-body')).not.toBeNull());
};
/** A field of the open editor. The widget's menu has a "Course" list of its own. */
const field = (label: string) => {
  const found = [...main.querySelectorAll('.edit label')].find((l) => l.firstChild?.textContent === label)?.querySelector<HTMLInputElement>('input, select, textarea');
  if (!found) throw new Error(`No field "${label}"`);
  return found;
};
const set = (label: string, value: string) => act(async () => {
  const e = field(label);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value')!.set!.call(e, value);
  e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const leave = (label: string) => act(async () => { field(label).dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
const canvasRecords = async () => {
  const db = await openStore();
  try {
    return await loadLatestUser(db);
  } finally {
    db.close();
  }
};
const detail = () => main.querySelector('.widget-body > ul .detail')!.textContent;

test('saves the plan and course of a task, keeps the picked day, and shows them after a reload', async () => {
  await readCourses('Marine Studies');
  await savePersonal('tasks', task('A', { dueAt: endOfDay('2099-01-05'), plan: { day: '2099-01-01' } }));
  await load();
  await click('Edit A');
  await set('Course', `${ORIGIN}|7|1`);
  await set('Target date', '2099-01-03');
  await set('Estimate in minutes', '90');
  await leave('Estimate in minutes');
  await set('Notes', 'First line\nsecond ');
  await leave('Notes');
  await until(async () => expect((await personal()).tasks).toEqual([task('A', {
    dueAt: endOfDay('2099-01-05'), courseKey: `${ORIGIN}|7|1`,
    plan: { day: '2099-01-01', targetAt: endOfDay('2099-01-03'), estimate: 90, notes: 'First line\nsecond ' },
  })]));
  await load();
  expect(detail()).toMatch(/Target .*3.*2099 · Due .*5.*2099 · Marine Studies · about 1 h 30 min, your estimate · Has notes/);
  await click('Edit A');
  expect([field('Course').value, field('Target date').value, field('Estimate in minutes').value, field('Notes').value])
    .toEqual([`${ORIGIN}|7|1`, '2099-01-03', '90', 'First line\nsecond ']);
  await set('Target date', '');
  await set('Estimate in minutes', '');
  await leave('Estimate in minutes');
  await set('Course', '');
  await until(async () => expect((await personal()).tasks[0]).toMatchObject({
    courseKey: null, plan: { day: '2099-01-01', targetAt: null, estimate: null },
  }));
});
test('saves a plan for Canvas work without changing what Canvas said', async () => {
  await readCourses('Marine Studies');
  await readGrades('1', assignment('11', 'Essay', FUTURE));
  await savePersonal('marks', { key: KEY, done: false, priority: 'high', plan: { day: '2099-01-01' } });
  const before = await canvasRecords();
  await load();
  await click('Edit Essay');
  expect(main.querySelector('.edit select[aria-label="Priority"]')).not.toBeNull();
  expect(() => field('Course')).toThrow();
  await set('Target date', '2099-01-03');
  await set('Estimate in minutes', '45');
  await set('Notes', 'Read chapter 2');
  await click('Close Essay');
  await until(async () => expect((await personal()).marks).toEqual([{
    key: KEY, done: false, priority: 'high',
    plan: { day: '2099-01-01', targetAt: endOfDay('2099-01-03'), estimate: 45, notes: 'Read chapter 2' },
  }]));
  await load();
  expect(detail()).toMatch(/Target .* · Due .*about 45 min, your estimate · Has notes/);
  expect(await canvasRecords()).toEqual(before);
});
test('notes save on a pause, and typing is not replaced by another page', async () => {
  await savePersonal('tasks', task('A'));
  await load();
  await click('Edit A');
  await set('Notes', 'mine');
  await savePersonal('tasks', task('A', { title: 'Renamed', plan: { notes: 'theirs' } }));
  new BroadcastChannel('canvas-cache-updated').postMessage(null);
  await until(() => expect(main.textContent).toContain('Renamed'));
  expect(field('Notes').value).toBe('mine');
  await until(async () => expect((await personal()).tasks[0]).toMatchObject({ title: 'Renamed', plan: { notes: 'mine' } }));
});
test('notes typed just before the page closes are saved', async () => {
  await savePersonal('tasks', task('A'));
  await load();
  await click('Edit A');
  await set('Notes', 'last words');
  await unload();
  await until(async () => expect((await personal()).tasks[0]!.plan).toEqual({ notes: 'last words' }));
});
test('deleting a task with unsaved notes does not bring it back', async () => {
  await savePersonal('tasks', task('A'));
  await load();
  await click('Edit A');
  await set('Notes', 'gone');
  await click('Delete task');
  await click('Click again to delete');
  await until(async () => expect((await personal()).tasks).toEqual([]));
  await unload();
  expect((await personal()).tasks).toEqual([]);
});
test.each(['0', '6001', '1.5', '-3', 'soon'])('does not save "%s" as an estimate', async (bad) => {
  await savePersonal('tasks', task('A', { plan: { estimate: 30 } }));
  await load();
  await click('Edit A');
  await set('Estimate in minutes', bad);
  await leave('Estimate in minutes');
  expect(field('Estimate in minutes').getAttribute('aria-invalid')).toBe('true');
  expect(main.querySelector('.edit [role=alert]')?.textContent).toContain('1 to 6000');
  await click('Close A');
  expect((await personal()).tasks[0]!.plan).toEqual({ estimate: 30 });
});
test('keeps the key of a course that is no longer known', async () => {
  await savePersonal('tasks', task('A', { courseKey: 'gone' }));
  await load();
  expect(detail()).toContain('Unknown course');
  await click('Edit A');
  expect(field('Course').value).toBe('gone');
  await set('Target date', '2099-01-03');
  await until(async () => expect((await personal()).tasks[0]).toMatchObject({ courseKey: 'gone', plan: { targetAt: endOfDay('2099-01-03') } }));
});
test('filters by course or no course, and a new task joins the filtered course', async () => {
  await readCourses('Marine Studies', 'Map Making');
  await readGrades('1', assignment('11', 'Tides essay', FUTURE));
  await readGrades('2', assignment('21', 'Contour lab', FUTURE));
  await savePersonal('tasks', task('Loose'), task('Tides task', { courseKey: `${ORIGIN}|7|1` }), task('Old course', { courseKey: 'gone' }));
  await load({ course: '1' });
  expect(titles()).toEqual(['Tides essay', 'Tides task']);
  await fill('New task', 'Added here');
  await click('Add');
  expect(titles()).toContain('Added here');
  await until(async () => expect((await personal()).tasks.find((t) => t.title === 'Added here')?.courseKey).toBe(`${ORIGIN}|7|1`));
  await load({ course: 'none' });
  expect(titles()).toEqual(['Loose']);
  await load();
  expect(titles()).toHaveLength(6);
});
test('can hide finished items', async () => {
  await savePersonal('tasks', task('Done one', { done: true }));
  await load({ finished: 'hide' });
  expect(main.querySelector('details')).toBeNull();
  expect(titles()).toEqual([]);
});
test('draws the 50 newest finished items until asked for all', async () => {
  await savePersonal('tasks', ...Array.from({ length: 52 }, (_, i) => task(`T${i}`, { done: true, dueAt: new Date(2030, 0, i + 1).toISOString() })));
  await load();
  expect(titles('details > ul')).toHaveLength(50);
  expect(titles('details > ul')[0]).toBe('T51');
  await click('Show all');
  expect(titles('details > ul')).toHaveLength(52);
});
