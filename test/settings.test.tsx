// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, expect, test } from 'vitest';
import { assignment, click, fill, main, openSettings, openWidget, personal, readCourses, readGrades, saved, saveLayout, until } from './app';

const place = (type: string, y = 0) => ({ id: type, type, x: 0, y, w: 4, h: 4, settings: {} });
const headings = () => [...main.querySelectorAll('h2, h3')].map((h) => h.textContent);
const openAt = async (hash: string) => { location.hash = hash; await openSettings(); };
const group = (name: string, weight: number | null = null) => ({ name, weight, dropLowest: 0, dropHighest: 0, neverDrop: [] });
const scored = (id: string, score: number, name: string, weight: number | null = null) => ({
  ...assignment(id, `Work ${id}`, '2026-10-01T00:00:00Z'), grade: { score, pointsPossible: 100, hidden: false, text: null }, group: group(name, weight), omitted: false,
});
const grading = async () => (await personal()).grading;
afterEach(() => {
  localStorage.clear();
  location.hash = '';
});

test('has five sections and opens the one in the address', async () => {
  await openAt('widgets');
  expect([...main.querySelectorAll('nav a')].map((a) => a.textContent)).toEqual(['Personal', 'Appearance', 'Courses', 'Widgets', 'Grades']);
  expect(main.querySelector('[aria-current=page]')!.textContent).toBe('Widgets');
  await act(async () => { location.hash = 'appearance'; window.dispatchEvent(new Event('hashchange')); });
  expect(headings()).toEqual(['Appearance']);
});
test('lists the courses under Grades, and marks the open one', async () => {
  await readCourses('Biology', 'History');
  await openAt('grades/2');
  expect([...main.querySelectorAll('.under a')].map((a) => a.textContent)).toEqual(['Biology', 'History']);
  expect([...main.querySelectorAll('nav [aria-current]')].map((a) => a.textContent)).toEqual(['Grades', 'History']);
  expect(headings()[0]).toBe('History');
});
test('opens Personal for an unknown section', async () => {
  await openAt('nothing');
  expect(headings()).toEqual(['Earlier semesters', 'Backup', 'Canvas data']);
});
test('offers five themes, and uses and remembers the chosen one', async () => {
  await openAt('appearance');
  expect([...main.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Light', 'Dark', 'Deep Pine', 'Midnight Blue', 'Mocha']);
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
  await openAt('widgets');
  await fill('Course', '2');
  await click('Increase width');
  await until(async () => expect((await saved())?.[0]).toMatchObject({ w: 5, settings: { course: '2' } }));
  await click('Remove Grades');
  await until(async () => expect(await saved()).toEqual([]));
});
test('clears Canvas data after a second click, and keeps grade settings', async () => {
  await readGrades('1', scored('1', 80, 'Exams'));
  await openAt('grades/1');
  await fill('Exams weight', '100');
  await act(async () => { location.hash = 'personal'; window.dispatchEvent(new Event('hashchange')); });
  await click('Clear Canvas data');
  await click('Click again to clear');
  await until(() => expect(main.textContent).toContain('Nothing read yet'));
  expect(await grading()).toHaveLength(1);
});
test('weights change the estimate, and say when they do not add up', async () => {
  await readGrades('1', scored('1', 100, 'Homework'), scored('2', 50, 'Exams'));
  await openAt('grades/1');
  expect(main.textContent).toContain('Estimate now: 75%');
  await fill('Homework weight', '20');
  expect(main.textContent).toContain('No weight for Exams');
  await fill('Exams weight', '80');
  expect(main.textContent).toContain('Estimate now: 60%');
  expect(main.textContent).toContain('add up to 100%');
  await fill('Exams weight', 'x');
  expect(main.querySelector('[aria-label="Exams weight"]')!.getAttribute('aria-invalid')).toBe('true');
  await until(async () => expect((await grading())[0]!.weights).toMatchObject([{ name: 'Homework', weight: 20 }, { name: 'Exams', weight: 80 }]));
  await click('Clear weights');
  expect(main.textContent).toContain('Estimate now: 60%');
  await click('Click again to clear yours');
  expect(main.textContent).toContain('Estimate now: 75%');
});
test('cutoffs, credits and earlier semesters change the letter and GPA', async () => {
  await readGrades('1', scored('1', 88, 'Exams'));
  await openAt('grades/1');
  expect(main.textContent).toContain('88% · B+');
  await fill('A- from', '88');
  expect(main.textContent).toContain('88% · A-');
  await fill('Credit hours', '4');
  await act(async () => { location.hash = 'personal'; window.dispatchEvent(new Event('hashchange')); });
  await fill('GPA so far', '3');
  await fill('Credit hours so far', '4');
  await until(async () => expect((await personal()).profile[0]).toMatchObject({ priorGpa: 3, priorCredits: 4 }));
});
test('copies a setup to other courses, warns about unmatched work, and undoes it', async () => {
  await readCourses('Biology', 'History', 'Physics');
  await readGrades('1', scored('1', 90, 'Homework', 30), scored('2', 80, 'Exams', 70));
  await readGrades('2', scored('3', 90, 'Homework'), scored('4', 70, 'Essays'));
  await openAt('grades/1');
  await act(async () => [...main.querySelectorAll('label')].find((l) => l.textContent === 'All courses')!.querySelector('input')!.click());
  await click('Copy to 2 courses');
  expect(main.querySelector('[role=status]')!.textContent).toMatch(/Copied to 2 courses.*History: No weight for Essays/);
  await until(async () => expect((await grading()).map((g) => g.weights.length)).toEqual([2, 2]));
  await click('Undo');
  await until(async () => expect((await grading()).map((g) => g.weights.length)).toEqual([0, 0]));
});
test('the Grades widget switches between list, graph and GPA, and its menu leads to the weights', async () => {
  await readCourses('Biology');
  await readGrades('1', scored('1', 90, 'Exams'), { ...scored('2', 95, 'Exams'), dueAt: '2026-10-09T00:00:00Z' });
  await openWidget('grades');
  const body = () => main.querySelector('.widget-body')!;
  expect(body().textContent).toMatch(/Estimate 92\.5% · A-.*Work 2.*Work 1/);
  await click('Graph');
  expect(body().querySelectorAll('circle')).toHaveLength(2);
  expect(body().querySelector('circle')!.getAttribute('aria-label')).toMatch(/^Work 1, 90%/);
  await click('GPA');
  expect(body().querySelector('.hero')!.textContent).toContain('3.67');
  expect(body().querySelectorAll('circle').length).toBeGreaterThan(1);
  await until(async () => expect((await saved())?.[0]?.settings).toEqual({ view: 'gpa' }));
  const link = [...main.querySelectorAll('.panel a')].find((a) => a.textContent === 'Weights')!;
  expect(link.getAttribute('href')).toBe('settings.html#grades');
});
