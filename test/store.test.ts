import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, test } from 'vitest';
import { clearAll, loadLatestUser, openStore, saveResult } from '../src/store';
import type { AssignmentFields, ReadResult } from '../src/types';

const O = 'https://school.example';
const T1 = '2026-12-24T10:00:00.000Z', T2 = '2026-12-25T10:00:00.000Z', T3 = '2026-12-26T10:00:00.000Z';
const a = (id: string, over: Partial<AssignmentFields> = {}): AssignmentFields => ({
  id, title: `A${id}`, dueAt: '2027-01-06T05:59:59.000Z',
  status: { submitted: false, state: 'unsubmitted', late: false, missing: false, excused: false }, ...over,
});
const grades = (list: AssignmentFields[], over: object = {}): ReadResult => ({
  ok: true, read: { page: 'grades', userId: '7', courseId: '101', gradingPeriodId: null, assignments: list, ...over },
});
const courses = (...ids: string[]): ReadResult => ({
  ok: true, read: { page: 'courses', userId: '7', courses: ids.map((id) => ({ id, name: `C${id}`, term: null, enrollment: 'current', canOpen: true })) },
});
const failed: ReadResult = { ok: false, page: 'grades', courseId: '101', userId: '7', reason: 'page-not-recognized' };

let db: IDBDatabase;
beforeEach(async () => { db = await openStore(new IDBFactory()); });
const list = async () => (await loadLatestUser(db))!.assignments;

test('is empty before anything is read', async () => {
  expect(await loadLatestUser(db)).toBeNull();
});
test('repeating a read creates no duplicates', async () => {
  await saveResult(db, O, grades([a('11'), a('12')]), T1);
  await saveResult(db, O, grades([a('11'), a('12')]), T2);
  expect((await list()).map((r: any) => [r.id, r.readAt])).toEqual([['11', T2], ['12', T2]]);
});
test('a failed read keeps records and the last success time', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  await saveResult(db, O, failed, T2);
  const data = await loadLatestUser(db);
  expect(data!.assignments).toHaveLength(1);
  expect(data!.syncs[0]).toMatchObject({ lastAttemptAt: T2, lastSuccessAt: T1, lastFailure: 'page-not-recognized' });
});
test('a write that fails midway changes nothing', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  const uncloneable = { ...a('12'), title: (() => {}) as unknown as string };
  await expect(saveResult(db, O, grades([a('11', { title: 'Changed' }), uncloneable]), T2)).rejects.toThrow();
  const data = await loadLatestUser(db);
  expect(data!.assignments.map((r: any) => r.title)).toEqual(['A11']);
  expect(data!.syncs[0]!.lastSuccessAt).toBe(T1);
});
test('marks a vanished assignment instead of deleting it, and keeps the first date', async () => {
  await saveResult(db, O, grades([a('11'), a('12')]), T1);
  await saveResult(db, O, grades([a('11')]), T2);
  await saveResult(db, O, grades([a('11')]), T3);
  expect((await list()).map((r: any) => r.notSeenSince)).toEqual([null, T2]);
});
test('clears the mark when the assignment returns', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  await saveResult(db, O, grades([]), T2);
  await saveResult(db, O, grades([a('11')]), T3);
  expect((await list())[0]!.notSeenSince).toBeNull();
});
test('reading one grading period does not mark assignments from elsewhere', async () => {
  await saveResult(db, O, grades([a('11')], { gradingPeriodId: '2' }), T1);
  await saveResult(db, O, grades([a('12')], { gradingPeriodId: '3' }), T2);
  expect((await list()).map((r: any) => r.notSeenSince)).toEqual([null, null]);
});
test('an unknown due date does not replace a known one', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  await saveResult(db, O, grades([a('11', { dueAt: undefined })]), T2);
  expect((await list())[0]!.dueAt).toBe('2027-01-06T05:59:59.000Z');
});
test('a grade the page did not give does not replace a known one, a removed score does', async () => {
  const grade = { score: 9, pointsPossible: 10, hidden: false, text: null };
  await saveResult(db, O, grades([a('11', { grade })]), T1);
  await saveResult(db, O, grades([a('11')]), T2);
  expect((await list())[0]!.grade).toEqual(grade);
  await saveResult(db, O, grades([a('11', { grade: { ...grade, score: null } })]), T3);
  expect((await list())[0]!.grade!.score).toBeNull();
});
test('a removed due date does replace a known one', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  await saveResult(db, O, grades([a('11', { dueAt: null })]), T2);
  expect((await list())[0]!.dueAt).toBeNull();
});
test('marks vanished courses without deleting them', async () => {
  await saveResult(db, O, courses('101', '102'), T1);
  await saveResult(db, O, courses('101'), T2);
  expect((await loadLatestUser(db))!.courses.map((c: any) => c.notSeenSince)).toEqual([null, T2]);
});
test('never mixes two users, and shows the one read last', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  await saveResult(db, O, grades([a('99')], { userId: '8' }), T2);
  expect(await loadLatestUser(db)).toMatchObject({ userId: '8', assignments: [{ id: '99' }] });
});
test('a failure with no known user does not hide cached data', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  await saveResult(db, O, { ...failed, userId: null } as ReadResult, T2);
  const data = await loadLatestUser(db);
  expect(data).toMatchObject({ userId: '7', assignments: [{ id: '11' }] });
  expect(data!.syncs.some((s: any) => s.lastFailure)).toBe(true);
});
test('clearing removes everything', async () => {
  await saveResult(db, O, grades([a('11')]), T1);
  await clearAll(db);
  expect(await loadLatestUser(db)).toBeNull();
});
