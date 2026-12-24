// @vitest-environment jsdom
import { expect, test } from 'vitest';
import type { Note } from '../src/personal-store';
import { click, fill, main, openWidget, personal, savePersonal, until } from './app';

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
  await click('New note');
  await click('New note');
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
