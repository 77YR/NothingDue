// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { WIDGETS } from '../src/widgets';
import { assignment, click, fill, main, open, openWidget, readGrades, saved, saveLayout, shown, until } from './app';

const ALL = ['todo', 'assignments', 'courses', 'calendar', 'notes', 'grades'];
const place = (type: string, y = 0) => ({ id: type, type, x: 0, y, w: 4, h: 6, settings: {} });

test('first run shows the default widgets and how to start, and saves nothing', async () => {
  await open();
  expect(shown()).toEqual(ALL);
  expect(main.textContent).toContain('Nothing read yet');
  expect(await saved()).toBeUndefined();
});
test('adds and removes widgets, and saves the result', async () => {
  await open();
  await click('Edit layout');
  await click('Remove Courses');
  await click('Remove Notes');
  await click('Add Courses');
  expect(shown()).toEqual(['todo', 'assignments', 'courses', 'calendar', 'grades']);
  await until(async () => expect((await saved())?.map((w) => w.type)).toEqual(['todo', 'assignments', 'calendar', 'grades', 'courses']));
});
test('an emptied workspace stays empty when reopened', async () => {
  await saveLayout([]);
  await open();
  expect(shown()).toEqual([]);
  expect(main.textContent).toContain('Your workspace is empty');
});
test('a changed setting is saved and used', async () => {
  await readGrades('1', assignment('1', 'Essay', null, { submitted: true, state: 'graded' }));
  await openWidget('assignments');
  expect(main.textContent).toContain('Essay');
  await click('Edit layout');
  await fill('Show', 'open');
  expect(main.textContent).toContain('Nothing to show with these settings');
  await until(async () => expect((await saved())?.[0]?.settings).toEqual({ show: 'open' }));
});
test('stacks in reading order and shows a widget of an unknown type', async () => {
  await saveLayout([place('later', 9), place('courses')]);
  await open();
  expect(shown()).toEqual(['courses', 'later']);
  expect(main.textContent).toContain('does not have this widget');
});
test('one crashing widget does not take down the others', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(WIDGETS.find((w) => w.type === 'courses')!, 'View', 'get').mockReturnValue(() => { throw new Error('broken'); });
  await open();
  expect(main.textContent).toContain('This widget stopped working');
  expect(main.textContent).toContain('No assignments read yet');
});
test('shows changes made in another open page', async () => {
  await open();
  await saveLayout([place('courses')]);
  const other = new BroadcastChannel('canvas-cache-updated');
  other.postMessage(null);
  await until(() => expect(shown()).toEqual(['courses']));
  other.close();
});
test('says so when a change cannot be saved, and shows what is really saved', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await open();
  await click('Edit layout');
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new Error('disk full'); });
  await click('Remove Courses');
  await until(() => expect(main.querySelector('[role=alert]')?.textContent).toContain('could not be saved'));
  await until(() => expect(shown()).toEqual(ALL));
});
