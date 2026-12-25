import { expect, test } from 'vitest';
import { withCoursePrefs } from '../src/course-prefs';
import type { CoursePrefs } from '../src/personal-store';
import type { CachedData } from '../src/store';
import { safeUrl } from '../src/urls';

const course = (id: string) => ({ id, key: `o|7|${id}`, name: `Course ${id}` });
const canvas = {
  origin: 'o', userId: '7', courses: ['1', '2', '3'].map(course), assignments: [{ courseId: '1' }, { courseId: '2' }],
  syncs: [{ courseId: null }, { courseId: '1' }], changes: [{ courseId: '1' }],
} as unknown as CachedData;
const prefs = (id: string, over: Partial<CoursePrefs>): CoursePrefs => ({ key: `o|7|${id}`, nickname: '', hidden: false, color: null, info: '', ...over });

test('a hidden course leaves every visible list and stays in all', () => {
  const { all, visible } = withCoursePrefs(canvas, [prefs('1', { hidden: true })]);
  expect(visible).toMatchObject({ courses: [{ id: '2' }, { id: '3' }], assignments: [{ courseId: '2' }], syncs: [{ courseId: null }], changes: [] });
  expect(all!.courses).toHaveLength(3);
});
test('hiding a course does not change the colors of the others', () => {
  const colors = (list: CoursePrefs[]) => withCoursePrefs(canvas, list).visible!.colors!;
  expect(colors([prefs('1', { hidden: true })])).toEqual(colors([]));
  expect(colors([prefs('2', { color: 6 })])).toMatchObject({ 1: 0, 2: 6, 3: 2 });
  expect(colors([prefs('2', { color: 99 })])['2']).toBe(1);
});
test('a nickname replaces the shown name only', () => {
  expect(withCoursePrefs(canvas, [prefs('2', { nickname: ' Bio ' })]).all!.courses[1]!.name).toBe('Bio');
  expect(withCoursePrefs(canvas, [prefs('2', { nickname: '  ' })]).all!.courses[1]!.name).toBe('Course 2');
  expect(canvas.courses[1]!.name).toBe('Course 2');
});
test('only web addresses become links', () => {
  expect(safeUrl(' example.com/a ')).toBe('https://example.com/a');
  expect(safeUrl('http://localhost:3000/x')).toBe('http://localhost:3000/x');
  expect(safeUrl('localhost:3000')).toBe('https://localhost:3000/');
  for (const bad of ['', 'javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', 'file:///c:/x', 'chrome://settings', 'mailto:a@b.co']) expect(safeUrl(bad)).toBeNull();
});
