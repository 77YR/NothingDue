import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { GradesPage } from '../src/app/grades-page';
import { Settings } from '../src/app/settings';
import { WorkPage } from '../src/app/work-page';
import { App } from '../src/app/workspace';
import { loadPersonal, openPersonal, put, type Layout, type PersonalData, type PersonalStore } from '../src/personal-store';
import { openStore, saveResult } from '../src/store';
import type { AssignmentFields, SubmissionStatus } from '../src/types';

// jsdom measures every element as 0 wide, so these tests see the narrow, one-column layout.
let root: Root | undefined;
export let main: HTMLElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('CANVAS_ORIGIN', 'https://school.example');
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  main = document.body.appendChild(document.createElement('main'));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  main.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** React holds back updates until `act` ends, so each try gets its own. */
export const until = (check: () => void | Promise<void>) => vi.waitFor(async () => {
  await act(async () => new Promise((r) => setTimeout(r, 5)));
  await check();
}, { interval: 5 });
const show = async (page: ReactNode) => {
  root = createRoot(main);
  await act(async () => root!.render(page));
  await until(() => expect(main.querySelector('h1')).not.toBeNull());
};
export const open = () => show(<App />);
export const openGrades = () => show(<GradesPage />);
export const openWork = () => show(<WorkPage />);
export const openSettings = () => show(<Settings />);
export const click = (label: string) => act(async () => {
  const button = [...main.querySelectorAll<HTMLElement>('button, [type=checkbox]')].find((b) => (b.ariaLabel ?? b.getAttribute('aria-label') ?? b.textContent) === label);
  if (!button) throw new Error(`No button "${label}"`);
  button.click();
});
export const shown = () => [...main.querySelectorAll('[data-widget]')].map((e) => e.getAttribute('data-widget'));
export const saved = async () => {
  const db = await openPersonal();
  const { layouts } = await loadPersonal(db);
  db.close();
  return layouts[0]?.widgets;
};
export const saveLayout = async (widgets: Layout['widgets']) => {
  const db = await openPersonal();
  await put(db, 'layouts', { id: 'main', grid: 3, widgets });
  db.close();
};

/** Opens the page with only this widget on it. */
export const openWidget = async (type: string, settings: Record<string, string> = {}) => {
  await saveLayout([{ id: type, type, x: 0, y: 0, w: 6, h: 4, settings }]);
  await open();
};
export const personal = async () => {
  const db = await openPersonal();
  try {
    return await loadPersonal(db);
  } finally {
    db.close();
  }
};
export const savePersonal = async <S extends PersonalStore>(store: S, ...records: PersonalData[S][number][]) => {
  const db = await openPersonal();
  for (const record of records) await put(db, store, record);
  db.close();
};
export const ORIGIN = 'https://school.example';
export const assignment = (id: string, title: string, dueAt: string | null = null, status: Partial<SubmissionStatus> = {}): AssignmentFields => ({
  id, title, dueAt, status: { submitted: false, state: 'unsubmitted', late: false, missing: false, excused: false, ...status },
});
/** Saves a read of one course's Grades page, as if the student had opened it. */
export const readGrades = async (courseId: string, ...assignments: AssignmentFields[]) => {
  const db = await openStore();
  await saveResult(db, ORIGIN, { ok: true, read: { page: 'grades', userId: '7', courseId, gradingPeriodId: null, assignments } }, new Date().toISOString());
  db.close();
};
export const readCourses = async (...names: string[]) => {
  const db = await openStore();
  const courses = names.map((name, i) => ({ id: String(i + 1), name, term: null, enrollment: 'current' as const, canOpen: true }));
  await saveResult(db, ORIGIN, { ok: true, read: { page: 'courses', userId: '7', courses } }, new Date().toISOString());
  db.close();
};
/** Sets a field the way typing or choosing does. */
export const fill = (label: string, value: string) => act(async () => {
  const field = main.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)
    ?? [...main.querySelectorAll('label')].find((l) => l.textContent?.startsWith(label))?.querySelector<HTMLInputElement>('input, select, textarea');
  if (!field) throw new Error(`No field "${label}"`);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, value);
  field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
