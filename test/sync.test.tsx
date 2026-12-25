// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, expect, test, vi } from 'vitest';
import { SyncButton } from '../src/app/sync-button';
import type { CachedData } from '../src/store';
import { ago, dueCourses, isDue, syncText, type LastSync } from '../src/sync';
import { assignment, main, readCourses, readGrades, until } from './app';

const O = 'https://school.example';
const now = new Date('2026-12-24T12:00:00.000Z');
const before = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const course = (id: string, over: object = {}) => ({ id, name: `Course ${id}`, enrollment: 'current', canOpen: true, notSeenSince: null, ...over });
const read = (courseId: string | null, hours: number, over: object = {}) =>
  ({ page: courseId ? 'grades' : 'courses', courseId, lastAttemptAt: before(hours), lastSuccessAt: before(hours), lastFailure: null, ...over });
const data = (courses: object[], syncs: object[]) => ({ origin: O, userId: '7', courses, syncs }) as unknown as CachedData;

test('picks current courses that can be opened and were not tried lately', () => {
  const canvas = data(
    [course('1'), course('2'), course('3'), course('4', { canOpen: false }), course('5', { enrollment: 'past' }), course('6', { notSeenSince: 'x' }), course('7')],
    [read(null, 2), read('1', 0.5), read('2', 3), read('7', 0.5, { lastSuccessAt: before(90), lastFailure: 'page-not-recognized' })],
  );
  expect(dueCourses(canvas, before(1))).toEqual(['2', '3']);
  expect([isDue(canvas, null, before(1)), isDue(canvas, null, before(3)), isDue(null, null, before(1))]).toEqual([true, false, true]);
});
test('ages', () => {
  expect([0, 0.5, 1, 1.9, 23, 47, 48, 80].map((h) => ago(before(h), now))).toEqual(
    ['just now', '30 min ago', '1 hr ago', '1 hr ago', '23 hrs ago', '47 hrs ago', '2 days ago', '3 days ago']);
});
test('the button gives the oldest time, and counts courses that were missed', () => {
  const label = (canvas: CachedData | null, last: Partial<LastSync> | null = null) =>
    syncText(canvas, last && { startedAt: before(1), missed: [], stopped: false, ...last }, now);
  expect(label(null).label).toBe('Sync with Canvas');
  expect(label(data([course('1'), course('2')], [read(null, 2), read('1', 2), read('2', 5)])).label).toBe('Synced 5 hrs ago');
  // Never read, and failed on the last try.
  const some = data([course('1'), course('2'), course('3')], [read(null, 2), read('1', 2), read('2', 1, { lastSuccessAt: before(50), lastFailure: 'x' })]);
  expect(label(some).label).toBe('Synced 2 hrs ago, 2 missed');
  expect(label(some).title).toContain('Not read: Course 2, Course 3.');
  // Led elsewhere, which leaves no trace in the data, until it is read again.
  const two = data([course('1'), course('2')], [read(null, 0.5), read('1', 0.5), read('2', 9)]);
  expect(label(two, { missed: ['2'] }).label).toBe('Synced 30 min ago, 1 missed');
  expect(label(two, { missed: ['2'], startedAt: before(10) }).label).toBe('Synced 9 hrs ago');
  expect(label(two, { stopped: true })).toMatchObject({ label: 'Synced 9 hrs ago', title: expect.stringContaining('stopped early') });
});

/** A browser with storage and tabs, where `pages` says what each new tab does. */
function fakeBrowser(session: Record<string, unknown> = {}, pages: (url: string, id: number) => void = () => {}) {
  const area = (items: Record<string, unknown>) => ({
    items,
    get: vi.fn(async (keys: string | string[]) => Object.fromEntries([keys].flat().filter((k) => k in items).map((k) => [k, items[k]]))),
    set: vi.fn(async (more: object) => void Object.assign(items, structuredClone(more))),
    remove: vi.fn(async (keys: string | string[]) => { for (const k of [keys].flat()) delete items[k]; }),
  });
  const open = new Map<number, { id: number; status: string; active: boolean }>();
  let next = 10;
  const browser = {
    storage: { session: area(session), local: area({}), onChanged: { addListener: vi.fn(), removeListener: vi.fn() } },
    tabs: {
      open,
      create: vi.fn(async ({ url, active }: { url: string; active?: boolean }) => {
        const tab = { id: next++, status: 'complete', active: active ?? true };
        open.set(tab.id, tab);
        setTimeout(() => pages(url, tab.id), 5);
        return tab;
      }),
      get: vi.fn(async (id: number) => { if (!open.has(id)) throw new Error('No tab'); return open.get(id); }),
      remove: vi.fn(async (id: number) => void open.delete(id)),
    },
  };
  vi.stubGlobal('chrome', browser);
  return browser;
}
const urls = (b: ReturnType<typeof fakeBrowser>) => b.tabs.create.mock.calls.map(([c]) => c.url.replace(O, ''));

let run: typeof import('../src/sync-run');
beforeEach(async () => {
  vi.resetModules();
  run = await import('../src/sync-run');
});
/** Saves a read as the background script does, then reports it. */
const answer = async (url: string, id: number) => {
  const courseId = /courses\/(\d+)/.exec(url)?.[1];
  if (courseId) await readGrades(courseId, assignment('1', 'Essay'));
  else await readCourses('Biology', 'History');
  run.report(id, 'read');
};

test('reads Courses, then the courses found there, closes its tabs, and then rests', async () => {
  const b = fakeBrowser({}, answer);
  await run.syncIfDue('7');
  expect(urls(b)).toEqual(['/courses', '/courses/1/grades', '/courses/2/grades']);
  expect(b.tabs.create.mock.calls.every(([c]) => c.active === false)).toBe(true);
  expect(b.tabs.open.size).toBe(0);
  expect(b.storage.local.items.lastSync).toMatchObject({ missed: [], stopped: false });
  expect(Object.keys(b.storage.session.items)).toEqual(['ranAt']);
  await run.syncIfDue('7');
  expect(b.tabs.create).toHaveBeenCalledTimes(3);
  // The button asks for all of it again.
  b.storage.session.items.wanted = new Date(Date.now() + 1).toISOString();
  await new Promise((r) => setTimeout(r, 5));
  await run.syncIfDue('7');
  expect(b.tabs.create).toHaveBeenCalledTimes(6);
});
test('stops at a sign-in, goes on after a missed course, and leaves a tab the student went to', async () => {
  await readCourses('Biology', 'History');
  const wanted = () => ({ wanted: new Date(Date.now() + 1).toISOString() });
  let b = fakeBrowser(wanted(), (_url, id) => run.report(id, 'signed-out'));
  await run.syncIfDue('7');
  expect(urls(b)).toEqual(['/courses']);
  expect(b.storage.local.items.lastSync).toMatchObject({ stopped: true });

  b = fakeBrowser(wanted(), async (url, id) => {
    if (!url.includes('/1/')) return answer(url, id);
    b.tabs.open.get(id)!.active = true;
    run.report(id, 'missed');
  });
  await new Promise((r) => setTimeout(r, 5));
  await run.syncIfDue('7');
  expect(b.storage.local.items.lastSync).toMatchObject({ missed: ['1'], stopped: false });
  expect([...b.tabs.open.values()].map((t) => t.active)).toEqual([true]);
});
test('closes what a sync that was cut short left open', async () => {
  const b = fakeBrowser({ tabs: [3, 4], ranAt: Date.now() });
  b.tabs.open.set(3, { id: 3, status: 'complete', active: false }).set(4, { id: 4, status: 'complete', active: true });
  await run.syncIfDue('7');
  expect([...b.tabs.open.keys()]).toEqual([4]);
  expect(b.tabs.create).not.toHaveBeenCalled();
});
test('the button opens Canvas and asks for a sync, and shows one that is going on', async () => {
  const b = fakeBrowser();
  await readCourses('Biology');
  const root = createRoot(main);
  await act(async () => root.render(<SyncButton />));
  await until(() => expect(main.textContent).toBe('Synced just now, 1 missed'));
  await act(async () => main.querySelector('button')!.click());
  await until(() => expect(b.tabs.create.mock.calls).toEqual([[{ url: `${O}/courses` }]]));
  expect(b.storage.session.items.wanted).toBeTruthy();
  b.storage.session.items.progress = { done: 1, total: 4, at: Date.now() };
  await act(async () => b.storage.onChanged.addListener.mock.calls[0]![0]());
  await until(() => expect(main.textContent).toBe('Syncing 2 of 4'));
  await act(async () => root.unmount());
});
