// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { assignment, click, fill, main, openSettings, personal, readCourses, readGrades, saved, saveLayout, until } from './app';

const place = (type: string, y = 0) => ({ id: type, type, x: 0, y, w: 4, h: 4, settings: {} });
const sections = () => [...main.querySelectorAll('h2')].map((h) => h.textContent);
afterEach(() => {
  localStorage.clear();
  location.hash = '';
});

test('lists the theme, every widget on the workspace and the Canvas data', async () => {
  await saveLayout([place('grades', 4), place('courses')]);
  await openSettings();
  expect(sections()).toEqual(['Appearance', 'Courses', 'Grades', 'Canvas data']);
});
test('offers five themes, and uses and remembers the chosen one', async () => {
  await openSettings();
  const themes = [...main.querySelectorAll('section:first-of-type option')].map((o) => o.textContent);
  expect(themes).toEqual(['Light', 'Dark', 'Deep Pine', 'Midnight Blue', 'Mocha']);
  await fill('Theme', 'mocha');
  expect(document.documentElement.dataset.theme).toBe('mocha');
  expect(localStorage.getItem('theme')).toBe('mocha');
});
test('keeps a theme chosen under its first name', async () => {
  localStorage.setItem('theme', 'sage-dark');
  await openSettings();
  expect(document.documentElement.dataset.theme).toBe('dark');
});
test('changes and removes a widget', async () => {
  await readCourses('Biology', 'History');
  await saveLayout([place('grades')]);
  await openSettings();
  await fill('Course', '2');
  await click('Increase width');
  await until(async () => expect((await saved())?.[0]).toMatchObject({ w: 5, settings: { course: '2' } }));
  await click('Remove Grades');
  await until(async () => expect(await saved()).toEqual([]));
});
test('goes to the widget named in the address', async () => {
  await saveLayout([place('courses'), place('grades', 4)]);
  location.hash = '#grades';
  await openSettings();
  expect(document.activeElement?.id).toBe('grades');
});
test('clears Canvas data after a second click, and keeps personal data', async () => {
  await readGrades('1', assignment('1', 'Essay'));
  await saveLayout([place('grades')]);
  await openSettings();
  await click('Clear Canvas data');
  await click('Click again to clear');
  await until(() => expect(main.textContent).toContain('Nothing read yet'));
  expect((await personal()).layouts).toHaveLength(1);
});
