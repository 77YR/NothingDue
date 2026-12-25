import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { loadPersonal, openPersonal, put, remove, type Layout, type Note, type Task } from '../src/personal-store';
import { clearAll, loadLatestUser, openStore, saveResult } from '../src/store';
import type { ReadResult } from '../src/types';

const O = 'https://school.example';
const KEY = `${O}|7|101|11`;
const task: Task = { id: 't1', title: 'Buy a lab coat', dueAt: null, priority: 'high', done: false, createdAt: '2026-12-24T10:00:00.000Z' };
const note: Note = { id: 'n1', text: 'Room 2.410', updatedAt: '2026-12-24T10:00:00.000Z' };
const layout: Layout = { id: 'main', widgets: [{ id: 'w1', type: 'courses', x: 0, y: 0, w: 4, h: 6, settings: {} }] };
const grades = (title: string): ReadResult => ({
  ok: true,
  read: {
    page: 'grades', userId: '7', courseId: '101', gradingPeriodId: null,
    assignments: [{ id: '11', title, dueAt: null, status: { submitted: false, state: 'unsubmitted', late: false, missing: false, excused: false } }],
  },
});

let factory: IDBFactory;
let db: IDBDatabase;
beforeEach(async () => {
  factory = new IDBFactory();
  db = await openPersonal(factory);
});
const fill = async () => {
  await put(db, 'tasks', task);
  await put(db, 'marks', { key: KEY, done: true, priority: 'low' });
  await put(db, 'notes', note);
  await put(db, 'layouts', layout);
};
const everything = {
  tasks: [task], marks: [{ key: KEY, done: true, priority: 'low' }], notes: [note], layouts: [layout], grading: [], profile: [],
  coursePrefs: [], links: [], timer: [], sessions: [], seen: [],
};

test('is empty at first', async () => {
  expect(await loadPersonal(db)).toEqual({ tasks: [], marks: [], notes: [], layouts: [], grading: [], profile: [], coursePrefs: [], links: [], timer: [], sessions: [], seen: [] });
});
test('keeps records after the database is closed and reopened', async () => {
  await fill();
  db.close();
  db = await openPersonal(factory);
  expect(await loadPersonal(db)).toEqual(everything);
});
test('a database from the first version keeps its records and gets the new stores', async () => {
  const old = new IDBFactory();
  await new Promise<void>((resolve) => {
    const request = old.open('personal', 1);
    request.onupgradeneeded = () => {
      for (const name of ['tasks', 'notes', 'layouts']) request.result.createObjectStore(name, { keyPath: 'id' });
      request.result.createObjectStore('marks', { keyPath: 'key' });
      request.transaction!.objectStore('notes').put(note);
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
  });
  const upgraded = await openPersonal(old);
  await put(upgraded, 'profile', { id: 'me', priorGpa: 3.5, priorCredits: 30 });
  expect(await loadPersonal(upgraded)).toMatchObject({ notes: [note], grading: [], profile: [{ priorGpa: 3.5 }] });
});
test('saving a known record updates it', async () => {
  await put(db, 'tasks', task);
  await put(db, 'tasks', { ...task, done: true });
  expect((await loadPersonal(db)).tasks).toEqual([{ ...task, done: true }]);
});
test('removes only the record asked for', async () => {
  await put(db, 'tasks', task);
  await put(db, 'tasks', { ...task, id: 't2' });
  await remove(db, 'tasks', 't1');
  expect((await loadPersonal(db)).tasks.map((t) => t.id)).toEqual(['t2']);
});
test('a save that fails is reported and changes nothing', async () => {
  await put(db, 'tasks', task);
  await expect(put(db, 'tasks', { ...task, title: (() => {}) as unknown as string })).rejects.toThrow();
  expect((await loadPersonal(db)).tasks).toEqual([task]);
});
test('clearing Canvas data leaves personal data alone', async () => {
  await fill();
  const canvas = await openStore(factory);
  await saveResult(canvas, O, grades('Essay'), '2026-12-24T10:00:00.000Z');
  await clearAll(canvas);
  expect(await loadPersonal(db)).toEqual(everything);
});
test('a Canvas sync and a personal mark do not change each other', async () => {
  const canvas = await openStore(factory);
  await saveResult(canvas, O, grades('Essay'), '2026-12-24T10:00:00.000Z');
  await fill();
  await saveResult(canvas, O, grades('Essay, revised'), '2026-12-25T10:00:00.000Z');
  expect((await loadLatestUser(canvas))!.assignments).toMatchObject([{ key: KEY, title: 'Essay, revised', status: { submitted: false } }]);
  expect((await loadPersonal(db)).marks).toEqual(everything.marks);
});
