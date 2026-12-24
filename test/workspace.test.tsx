// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { WIDGETS } from '../src/widgets';
import { assignment, click, fill, main, open, openWidget, personal, readGrades, saved, saveLayout, shown, until } from './app';

const ALL = ['calendar', 'notes', 'todo', 'assignments', 'courses', 'grades'];
const place = (type: string, y = 0) => ({ id: type, type, x: 0, y, w: 4, h: 2, settings: {} });

test('first run shows the default widgets and how to start, and saves nothing', async () => {
  await open();
  expect(shown()).toEqual(ALL);
  expect(main.textContent).toContain('Nothing read yet');
  expect(await saved()).toBeUndefined();
});
test('adds and removes widgets, and saves the result', async () => {
  await open();
  await click('Remove Courses');
  await click('Remove Notes');
  await click('Add Courses');
  expect(shown()).toEqual(['calendar', 'todo', 'assignments', 'grades', 'courses']);
  await until(async () => expect((await saved())?.map((w) => w.type)).toEqual(['calendar', 'todo', 'assignments', 'grades', 'courses']));
});
test('changes a size from the widget menu, within its limits', async () => {
  await openWidget('notes');
  const button = (name: string) => main.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!;
  expect(button('Decrease width').disabled).toBe(true); // The test page has one column.
  expect(button('Increase width').disabled).toBe(true);
  await click('Increase height');
  await click('Increase height');
  expect(button('Increase height').disabled).toBe(true);
  await until(async () => expect((await personal()).layouts[0]?.narrow?.[1]?.notes).toMatchObject({ w: 1, h: 4 }));
  expect((await saved())?.[0]).toMatchObject({ w: 6, h: 2 });
});
test('resetting the layout asks first and puts the default widgets back', async () => {
  await saveLayout([place('courses')]);
  await open();
  await click('Reset to default layout');
  expect(shown()).toEqual(['courses']);
  await click('Click again to reset');
  await until(() => expect(shown().sort()).toEqual([...ALL].sort()));
});
test('the chosen theme is used and remembered', async () => {
  await open();
  await fill('Theme', 'mocha');
  expect(document.documentElement.dataset.theme).toBe('mocha');
  expect(localStorage.getItem('theme')).toBe('mocha');
  localStorage.clear();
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
  await click('Pending');
  expect(main.textContent).toContain('Nothing to show with these settings');
  await until(async () => expect((await saved())?.[0]?.settings).toEqual({ show: 'open' }));
});
test('goes in reading order and shows a widget of an unknown type', async () => {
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
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new Error('disk full'); });
  await click('Remove Courses');
  await until(() => expect(main.querySelector('[role=alert]')?.textContent).toContain('could not be saved'));
  await until(() => expect(shown()).toEqual(ALL));
});
