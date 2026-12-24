// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest';
import { monthWeeks, weeksFrom } from '../src/calendar';
import { endOfDay } from '../src/dates';
import { assignment, click, main, openWidget, readGrades, savePersonal } from './app';

describe('monthWeeks', () => {
  test.each([
    ['4 weeks', 2026, 1, 0, '2026-02-01', '2026-02-28'],
    ['5 weeks', 2027, 3, 0, '2027-03-28', '2027-05-01'],
    ['6 weeks', 2027, 4, 0, '2027-04-25', '2027-06-05'],
    ['Monday start', 2027, 4, 1, '2027-04-26', '2027-06-06'],
    ['a year change', 2026, 11, 0, '2026-11-29', '2027-01-02'],
  ])('covers a month of %s', (_n, y, m, start, first, last) => {
    const days = monthWeeks(y, m, start).flat();
    expect([days[0], days.at(-1)]).toEqual([first, last]);
  });
  test('has every day once across daylight saving changes', () => {
    for (const month of [2, 10]) {
      const days = monthWeeks(2027, month, 0).flat();
      expect(new Set(days).size).toBe(days.length);
      expect(days.length % 7).toBe(0);
    }
  });
});

test('weeksFrom starts with the week that has the day', () => {
  expect(weeksFrom('2027-01-05', 2, 0).map((w) => [w[0], w[6]])).toEqual([['2027-01-03', '2027-01-09'], ['2027-01-10', '2027-01-16']]);
  expect(weeksFrom('2027-01-03', 1, 1)[0]![0]).toBe('2026-12-28');
});

const now = new Date(2027, 0, 5, 9);
const openAt = async (settings = {}) => {
  vi.useFakeTimers({ toFake: ['Date'], now });
  await openWidget('calendar', settings);
};
const cell = (label: string) => main.querySelector(`[aria-label^="${label}"]`)!;
const local = (d: number, h: number, min = 0) => new Date(2027, 0, d, h, min).toISOString();
const dayList = () => main.querySelector('.day')!.textContent!;

test('puts deadlines around midnight on the local day', async () => {
  await readGrades('1', assignment('1', 'Before', local(9, 23, 59)), assignment('2', 'After', local(10, 0, 0)));
  await openAt();
  expect(cell('Saturday, January 9').textContent).toContain('Before');
  expect(cell('Sunday, January 10').textContent).toContain('After');
  vi.useRealTimers();
});
test('opens on today and lists the picked day', async () => {
  await readGrades('1', assignment('1', 'Essay', local(5, 23, 59)));
  await savePersonal('tasks', { id: 't', title: 'Buy coat', dueAt: endOfDay('2027-01-07'), priority: 'none', done: false, createdAt: '' });
  await openAt();
  expect(dayList()).toMatch(/Tuesday, January 5Essay/);
  await click('Thursday, January 7, 1 due');
  expect(dayList()).toMatch(/Buy coat.*My task/);
  vi.useRealTimers();
});
test('a crowded day shows three and counts the rest, and lists all', async () => {
  await readGrades('1', ...[1, 2, 3, 4, 5].map((n) => assignment(String(n), `Quiz ${n}`, local(5, 10 + n))));
  await openAt({ view: 'month' });
  expect(cell('Tuesday, January 5').textContent).toContain('+2 more');
  expect(dayList()).toContain('Quiz 5');
  vi.useRealTimers();
});
test('moves between months across a year change, and back to today', async () => {
  await openAt({ view: 'month' });
  await click('Previous');
  expect(main.querySelector('h3')!.textContent).toBe('December 2026');
  await click('Next');
  await click('Next');
  expect(main.querySelector('h3')!.textContent).toBe('February 2027');
  await click('Today');
  expect(main.querySelector('h3')!.textContent).toBe('January 2027');
  vi.useRealTimers();
});
test('moves two weeks at a time, and switches to the month it shows', async () => {
  await openAt();
  expect(main.querySelector('h3')!.textContent).toBe('Jan 3 – Jan 16');
  await click('Next');
  await click('Next');
  expect(main.querySelector('h3')!.textContent).toBe('Jan 31 – Feb 13');
  await click('Month');
  expect(main.querySelector('h3')!.textContent).toBe('February 2027');
  vi.useRealTimers();
});
test('can start the week on Monday', async () => {
  await openAt({ weekStart: 'monday' });
  expect(main.querySelector('th')!.textContent).toBe('Mon');
  vi.useRealTimers();
});
