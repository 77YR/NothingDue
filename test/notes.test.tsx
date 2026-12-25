// @vitest-environment jsdom
import { expect, test } from 'vitest';
import type { Note } from '../src/personal-store';
import { click, fill, main, openWidget, ORIGIN, personal, readCourses, savePersonal, until } from './app';

const note = (id: string, text: string, day = '01'): Note => ({ id, text, updatedAt: `2026-12-${day}T10:00:00.000Z` });
const area = () => main.querySelector('textarea')!;
const texts = async () => (await personal()).notes.map((n) => n.text).sort();

test('saves a new note shortly after typing stops', async () => {
  await openWidget('notes');
  await fill('Note text', 'Room 2.410');
  expect(main.textContent).toContain('Saving');
  await until(async () => expect(await texts()).toEqual(['Room 2.410']));
  await until(() => expect(main.textContent).toContain('Saved'));
  await fill('Note text', 'Room 2.411');
  await until(async () => expect(await texts()).toEqual(['Room 2.411']));
});
test('does not save a note nobody wrote in', async () => {
  await openWidget('notes');
  await click('Add note');
  await click('Add note');
  expect(await texts()).toEqual([]);
});
test('opens the newest note and switches between notes', async () => {
  await savePersonal('notes', note('a', 'Older'), note('b', 'Newer\nmore', '02'));
  await openWidget('notes');
  expect(area().value).toBe('Newer\nmore');
  await fill('Note', 'a');
  expect(area().value).toBe('Older');
});
test('switching notes at once keeps what was typed, in the right note', async () => {
  await savePersonal('notes', note('a', 'Older'), note('b', 'Newer', '02'));
  await openWidget('notes');
  await fill('Note text', 'Newer, edited');
  await fill('Note', 'a');
  expect(area().value).toBe('Older');
  await until(async () => expect(await texts()).toEqual(['Newer, edited', 'Older']));
});
test('saves at once when the page is closed', async () => {
  await openWidget('notes');
  await fill('Note text', 'Quick');
  window.dispatchEvent(new Event('pagehide'));
  await until(async () => expect(await texts()).toEqual(['Quick']));
});
test('deletes only on the second click, and what was typed does not bring it back', async () => {
  await savePersonal('notes', note('a', 'Keep'), note('b', 'Drop', '02'));
  await openWidget('notes');
  await fill('Note text', 'Drop, edited');
  await click('Delete note');
  expect(area().value).toBe('Drop, edited');
  await click('Click again to delete');
  expect(area().value).toBe('Keep');
  await new Promise((r) => setTimeout(r, 400));
  await until(async () => expect(await texts()).toEqual(['Keep']));
});
test('an update from another page does not replace what is being typed', async () => {
  await savePersonal('notes', note('a', 'First'));
  await openWidget('notes');
  await fill('Note text', 'Typing here');
  await savePersonal('notes', note('a', 'Other page', '03'));
  new BroadcastChannel('canvas-cache-updated').postMessage(null);
  await until(async () => expect(await texts()).toEqual(['Typing here']));
  expect(area().value).toBe('Typing here');
});
test('shows a change from another page when nothing is being typed', async () => {
  await savePersonal('notes', note('a', 'First'));
  await openWidget('notes');
  await savePersonal('notes', note('a', 'Other page', '03'));
  new BroadcastChannel('canvas-cache-updated').postMessage(null);
  await until(() => expect(area().value).toBe('Other page'));
});

const key = (id: string) => `${ORIGIN}|7|${id}`;
const COURSES = ['Underwater Basketry', 'Applied Daydreaming'];
const of = (id: string, text: string, course: string | null, day = '01'): Note => ({ ...note(id, text, day), courseKey: course });
const listed = () => [...main.querySelectorAll('[aria-label="Note"] option')].map((o) => o.textContent);
const picker = () => main.querySelector<HTMLSelectElement>('[aria-label="Note course"]')!;
const stored = async () => (await personal()).notes;

test('changing the course keeps unsaved text', async () => {
  await readCourses(...COURSES);
  await savePersonal('notes', of('a', 'Old', null));
  await openWidget('notes');
  await fill('Note text', 'Old, edited');
  await fill('Note course', key('2'));
  expect(area().value).toBe('Old, edited');
  await until(async () => expect(await stored()).toMatchObject([{ id: 'a', text: 'Old, edited', courseKey: key('2') }]));
  await fill('Note text', 'Edited again');
  await until(async () => expect(await stored()).toMatchObject([{ text: 'Edited again', courseKey: key('2') }]));
});
test('a course chosen before writing is used, and saves no empty note', async () => {
  await readCourses(...COURSES);
  await openWidget('notes');
  expect(picker().options[0]!.textContent).toBe('No course');
  await fill('Note course', key('1'));
  expect(await stored()).toEqual([]);
  await fill('Note text', 'Reeds');
  await until(async () => expect(await stored()).toMatchObject([{ text: 'Reeds', courseKey: key('1') }]));
});
test('names and groups notes by course, and keeps an unknown course until changed', async () => {
  await readCourses(...COURSES);
  await savePersonal('notes', of('a', 'Lost', 'elsewhere', '03'), of('b', 'Weave', key('1'), '02'), of('c', 'Plain', null));
  await openWidget('notes');
  expect([...main.querySelectorAll('optgroup')].map((g) => g.label)).toEqual(['No course', 'Underwater Basketry', 'Unknown course']);
  expect(listed()).toEqual(['Plain', 'Weave · Underwater Basketry', 'Lost · Unknown course']);
  expect(picker().value).toBe('elsewhere');
  await fill('Note text', 'Lost, edited');
  await until(async () => expect((await stored()).find((n) => n.id === 'a')).toMatchObject({ text: 'Lost, edited', courseKey: 'elsewhere' }));
});
for (const [filter, shown, course] of [['all', ['Plain', 'Weave · Underwater Basketry'], null], ['none', ['Plain'], null], ['1', ['Weave · Underwater Basketry'], '1'], ['2', ['New note'], '2']] as const) {
  test(`the ${filter} filter lists its notes and gives new ones its course`, async () => {
    await readCourses(...COURSES);
    await savePersonal('notes', of('a', 'Weave', key('1'), '02'), of('b', 'Plain', null));
    await openWidget('notes', { course: filter });
    expect([...listed()].sort()).toEqual([...shown].sort());
    await click('Add note');
    await fill('Note text', 'Fresh');
    await until(async () => expect((await stored()).find((n) => n.text === 'Fresh')?.courseKey).toBe(course && key(course)));
  });
}
test('a note moved out of the filter stays open', async () => {
  await readCourses(...COURSES);
  await savePersonal('notes', of('a', 'Weave', key('1')));
  await openWidget('notes', { course: '1' });
  await fill('Note course', key('2'));
  expect(area().value).toBe('Weave');
  expect(listed()).toEqual(['Weave · Applied Daydreaming']);
});
test('saves a change that a closed page left behind', async () => {
  const note = { id: 'n', text: 'Room 2.410', courseKey: null, createdAt: '2026-12-24T00:00:00.000Z', updatedAt: '2026-12-24T00:00:00.000Z' };
  localStorage.setItem('unsaved:1:000000', JSON.stringify({ store: 'notes', record: note }));
  await openWidget('notes');
  await until(() => expect(main.querySelector('textarea')!.value).toBe('Room 2.410'));
  expect((await personal()).notes).toMatchObject([{ text: 'Room 2.410' }]);
  expect(Object.keys(localStorage).filter((k) => k.startsWith('unsaved:'))).toEqual([]);
});
