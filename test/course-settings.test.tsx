// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, expect, test } from 'vitest';
import type { CoursePrefs } from '../src/personal-store';
import { openStore, saveResult } from '../src/store';
import type { CourseFields } from '../src/types';
import { click, fill, main, openSettings, ORIGIN, personal, savePersonal, until } from './app';

afterEach(() => { location.hash = ''; });
const course = (id: string, name: string, enrollment: CourseFields['enrollment'] = 'current') => ({ id, name, term: null, enrollment, canOpen: true });
const read = async (...courses: CourseFields[]) => {
  const db = await openStore();
  await saveResult(db, ORIGIN, { ok: true, read: { page: 'courses', userId: '7', courses } }, new Date().toISOString());
  db.close();
};
const openCourses = async () => { location.hash = 'courses'; await openSettings(); };
const key = (id: string) => `${ORIGIN}|7|${id}`;
const prefs = (id: string, over: Partial<CoursePrefs> = {}): CoursePrefs => ({ key: key(id), nickname: '', hidden: false, color: null, info: '', ...over });
const saved = async () => (await personal()).coursePrefs.sort((a, b) => a.key.localeCompare(b.key));
const field = (label: string) => main.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!;

test('says when no courses have been read', async () => {
  await openCourses();
  expect(main.textContent).toContain('No courses read yet');
});
test('groups courses and keeps ones Canvas stopped listing', async () => {
  await read(course('1', 'Old Art', 'past'), course('2', 'Biology'), course('3', 'Next Math', 'future'), course('4', 'Gone'));
  await read(course('1', 'Old Art', 'past'), course('2', 'Biology'), course('3', 'Next Math', 'future'));
  await openCourses();
  expect([...main.querySelectorAll('h2, h3')].map((h) => h.textContent)).toEqual(['Courses', 'Current', 'Biology', 'Gone', 'Upcoming', 'Next Math', 'Past', 'Old Art']);
  expect(main.textContent).toContain('No longer listed in Canvas');
  expect(main.textContent).toContain('still count in the GPA');
});
test('saves each field of one course without touching another', async () => {
  await read(course('1', 'Biology'), course('2', 'History'));
  await savePersonal('coursePrefs', prefs('2', { nickname: 'Hist', info: 'Room 4' }));
  await openCourses();
  await fill('Nickname for Biology', 'Bio ');
  await fill('Color for Biology', '3');
  await fill('Details for Biology', 'Dr. Vale\nRoom 2');
  await click('Show Biology');
  await until(async () => expect(await saved()).toEqual([
    prefs('1', { nickname: 'Bio ', color: 3, info: 'Dr. Vale\nRoom 2', hidden: true }), prefs('2', { nickname: 'Hist', info: 'Room 4' }),
  ]));
  expect(main.querySelector('h3')?.textContent).toBe('Biology');
  await fill('Color for Biology', '');
  await until(async () => expect((await saved())[0]!.color).toBeNull());
});
test('keeps the text and cursor while typing, also when another page saves', async () => {
  await read(course('1', 'Biology'), course('2', 'History'));
  await openCourses();
  await fill('Nickname for Biology', 'Bology');
  const input = field('Nickname for Biology');
  input.focus();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Biology');
    input.setSelectionRange(2, 2);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect([input.value, input.selectionStart]).toEqual(['Biology', 2]);
  await savePersonal('coursePrefs', prefs('2', { nickname: 'Hist' }));
  new BroadcastChannel('canvas-cache-updated').postMessage(null);
  await until(() => expect(field('Nickname for History').value).toBe('Hist'));
  expect([input.value, input.selectionStart]).toEqual(['Biology', 2]);
});
test('hides all past courses and shows all again, keeping other choices', async () => {
  await read(course('1', 'Biology'), course('2', 'Old Art', 'past'), course('3', 'Old Music', 'past'));
  await savePersonal('coursePrefs', prefs('2', { nickname: 'Art' }));
  await openCourses();
  await click('Hide all past courses');
  await until(async () => expect(await saved()).toEqual([prefs('2', { nickname: 'Art', hidden: true }), prefs('3', { hidden: true })]));
  expect(field('Show Biology').checked).toBe(true);
  expect(main.textContent).not.toContain('Hide all past courses');
  await click('Show all courses');
  await until(async () => expect(await saved()).toEqual([prefs('2', { nickname: 'Art' }), prefs('3')]));
});
