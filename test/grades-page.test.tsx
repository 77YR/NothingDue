// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { assignment, click, fill, main, openGrades, personal, readCourses, readGrades, savePersonal, until } from './app';

const work = (id: string, title: string, score: number | null, name: string, weight: number | null, due: string | null = null) => ({
  ...assignment(id, title, due), grade: { score, pointsPossible: 100, hidden: false, text: null },
  group: { name, weight, dropLowest: 0, dropHighest: 0, neverDrop: [] }, omitted: false,
});
const go = (hash: string) => act(async () => { location.hash = hash; window.dispatchEvent(new Event('hashchange')); });
const openAt = async (hash: string) => { location.hash = hash; await openGrades(); };
const part = (name: string) => [...main.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === name)!;
const row = (section: string, name: string) => [...part(section).querySelectorAll('tr')].find((r) => r.cells[0]!.textContent!.startsWith(name))!;
const heroes = (section: string) => [...part(section).querySelectorAll('.hero')].map((h) => h.textContent);

beforeEach(async () => {
  await readCourses('Biology', 'History', 'Physics');
  await readGrades('1', work('1', 'Homework 1', 80, 'Homework', 40, '2026-10-01T00:00:00Z'), work('2', 'Final', null, 'Exams', 60));
  await readGrades('2', work('3', 'Essay', 95, 'Essays', null, '2026-10-02T00:00:00Z'));
});
afterEach(() => { location.hash = ''; });

test('starts on the overall GPA, with every course in the drop-down', async () => {
  await openAt('');
  expect([...main.querySelectorAll('[aria-label=Page] option')].map((o) => o.textContent)).toEqual(['Overall GPA', 'Biology', 'History', 'Physics']);
  expect([...main.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Overall GPA', 'GPA calculator', 'What do I need?', 'Earlier semesters']);
  expect(heroes('Overall GPA')[0]).toContain('3.33'); // B- 2.67 and A 4
  expect(part('Overall GPA').querySelector('svg')).not.toBeNull();
});
test('the calculator tries letters and future courses without saving anything', async () => {
  await openAt('');
  await fill('Try a grade in Biology', 'A');
  expect(heroes('GPA calculator')[0]).toMatch(/4\.00 what-if GPA \(\+0\.6[67]\)/);
  await fill('Try a grade in Physics', 'B');
  expect(heroes('GPA calculator')[0]).toContain('3.67');
  await click('Add a future course');
  await fill('Future course 1 grade', 'F');
  expect(heroes('GPA calculator')[0]).toContain('2.75');
  expect(heroes('Overall GPA')[0]).toContain('3.33');
  await click('Reset calculator');
  expect(heroes('GPA calculator')[0]).toContain('same as now');
  expect(await personal()).toMatchObject({ grading: [], profile: [] });
});
test('says what a target GPA takes, in one course or on average', async () => {
  await openAt('');
  await fill('Target GPA', '3.5');
  expect(part('What do I need?').textContent).toContain('average 3.50 points');
  await fill('I need, in', '1');
  expect(part('What do I need?').textContent).toContain('at least B in Biology, which is 84%');
  expect(part('What do I need?').textContent).toContain('no grade yet: Physics');
  await fill('Target GPA', '4');
  expect(part('What do I need?').textContent).toContain('at least A in Biology');
  await act(async () => savePersonal('profile', { id: 'me', priorGpa: 2, priorCredits: 90 }));
  await fill('GPA so far', '2');
  await fill('Credit hours so far', '90');
  expect(part('What do I need?').textContent).toContain('Not possible');
});
test('a course page has what-if scores, which also reach the GPA calculator but not the real grade', async () => {
  await openAt('1');
  expect([...main.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Biology', 'What-if scores', 'What do I need?', 'Grade calculator', 'Weights and cutoffs']);
  await fill('What if: Final', '100');
  expect(heroes('What-if scores')[0]).toBe('92% · A- what-if grade, now 80% · B-');
  expect(heroes('Biology')[0]).toContain('80% · B-');
  await click('Add made-up work');
  await fill('Made-up work 1 score', '0');
  expect(heroes('What-if scores')[0]).toContain('76%');
  await click('Remove Made-up work 1');
  await go('');
  expect(row('GPA calculator', 'Biology').textContent).toContain('What-if: 92% · A-');
  expect(heroes('GPA calculator')[0]).toMatch(/^3\.8[34] what-if/);
  expect(heroes('Overall GPA')[0]).toContain('3.33');
  await go('1');
  await click('Clear what-ifs');
  expect(heroes('What-if scores')[0]).toContain('same as now');
});
test('says what is needed on a test for each letter', async () => {
  await openAt('1');
  expect(row('What do I need?', 'A-').textContent).toBe('A-90%96.67 / 100 · 96.67%');
  expect(row('What do I need?', 'A').textContent).toContain('Not possible, at most 92%');
  await fill('Target percent', '32');
  expect(row('What do I need?', 'Your target').textContent).toContain('Any score');
  await fill('On', '');
  await fill('Out of', '50');
  expect(row('What do I need?', 'A-').textContent).toContain('48.34 / 50');
});
test('the calculator uses an average for each kind of work', async () => {
  await openAt('1');
  await fill('Exams average', '90');
  expect(heroes('Grade calculator')[0]).toContain('86% · B');
  await fill('Homework average', '100');
  expect(heroes('Grade calculator')[0]).toContain('94% · A');
});
test('weights at the bottom are the saved ones, and change everything on the page', async () => {
  await openAt('2');
  expect(part('Grade calculator').textContent).toContain('this course has none');
  await fill('Essays weight', '100');
  expect(row('Grade calculator', 'Essays').textContent).toContain('100%');
  await until(async () => expect((await personal()).grading[0]).toMatchObject({ key: 'https://school.example|7|2', weights: [{ name: 'Essays', weight: 100 }] }));
});
test('a course that was never read says so, and still answers for a made-up test', async () => {
  await openAt('3');
  expect(part('Physics').textContent).toContain("Open this course's Grades page in Canvas");
  expect(row('What do I need?', 'A-').textContent).toContain('90 / 100');
  await click('Add made-up work');
  await fill('Made-up work 1 score', '85');
  expect(heroes('What-if scores')[0]).toContain('85% · B');
});
