import { expect, test } from 'vitest';
import { daysUntil, endOfDay, localDay, relativeDay } from '../src/dates';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

test('a day survives the round trip through its end', () => {
  for (const day of ['2027-01-01', '2027-03-14', '2027-11-07', '2028-02-29']) expect(localDay(new Date(endOfDay(day)!))).toBe(day);
});
test('rejects days that do not exist', () => {
  expect([endOfDay(''), endOfDay('2027-02-30'), endOfDay('soon')]).toEqual([null, null, null]);
});
test('counts calendar days, not 24-hour periods', () => {
  expect(daysUntil(at(2027, 1, 6, 0, 5).toISOString(), at(2027, 1, 5, 23, 55))).toBe(1);
  expect(daysUntil(at(2027, 1, 5, 0, 5).toISOString(), at(2027, 1, 5, 23, 55))).toBe(0);
});
test('counts right across both daylight saving changes', () => {
  expect(daysUntil(at(2027, 3, 15).toISOString(), at(2027, 3, 13))).toBe(2);
  expect(daysUntil(at(2027, 11, 8).toISOString(), at(2027, 11, 6))).toBe(2);
});
test('names nearby days', () => {
  const now = at(2027, 1, 5, 12);
  expect([0, 1, 5, -3].map((n) => relativeDay(at(2027, 1, 5 + n, 9).toISOString(), now))).toEqual(['today', 'tomorrow', 'in 5 days', '3 days ago']);
});
