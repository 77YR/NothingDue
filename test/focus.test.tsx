// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { WorkPage } from '../src/app/work-page';
import type { FocusTimer, Task } from '../src/personal-store';
import { click, fill, main, openWidget, personal, savePersonal, until } from './app';

const NOW = new Date(2026, 2, 10, 14, 0, 0);
const task: Task = { id: 't', title: 'Read chapter', dueAt: null, priority: 'none', done: false, createdAt: NOW.toISOString() };
let tones = 0;
class Tone {
  state = 'running';
  currentTime = 0;
  destination = {};
  createOscillator = () => ({ frequency: { value: 0 }, connect() {}, start: () => { tones++; }, stop() {} });
  createGain = () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} });
  close = async () => {};
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubGlobal('AudioContext', Tone);
  tones = 0;
  document.title = 'Workspace';
});
afterEach(() => { vi.useRealTimers(); });

/** Moves the clock on, and lets the page look at it as it does when it is shown again. */
const pass = (minutes: number) => act(async () => {
  vi.setSystemTime(Date.now() + minutes * 60_000);
  document.dispatchEvent(new Event('visibilitychange'));
});
const left = () => main.querySelector('[role=timer]')!.textContent;
const live = () => main.querySelector('[aria-live]')!.textContent;
const ran = (minutesAgo: number): FocusTimer => ({
  id: 'timer', focusMinutes: 25, breakMinutes: 5,
  run: {
    id: 'old', kind: 'focus', item: null, minutes: 25, leftMs: null,
    startedAt: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
    endsAt: new Date(NOW.getTime() - (minutesAgo - 25) * 60_000).toISOString(),
  },
});

test('records a run that ended while no page was open, without ringing', async () => {
  await savePersonal('timer', ran(300));
  await openWidget('focus');
  await until(async () => expect((await personal()).sessions).toMatchObject([{ id: 'old', minutes: 25 }]));
  expect((await personal()).timer[0]!.run).toMatchObject({ endsAt: null, leftMs: 0 });
  expect(live()).toBe('Focus time is up.');
  expect(left()).toBe('05:00');
  expect([document.title, tones]).toEqual(['Workspace', 0]);
});
test('rings once when a run ends on an open page, and restores the title at the next start', async () => {
  await openWidget('focus');
  await click('Start');
  expect(left()).toBe('25:00');
  await pass(25);
  expect([document.title, tones, live()]).toEqual(['Focus time is up', 1, 'Focus time is up.']);
  await pass(1);
  expect(tones).toBe(1);
  await click('Start break');
  expect([document.title, left(), live()]).toEqual(['Workspace', '05:00', '']);
  await pass(5);
  expect(document.title).toBe('Break is over');
  await click('Dismiss');
  expect(document.title).toBe('Workspace');
  await until(async () => expect((await personal()).sessions).toHaveLength(1));
});
test('pauses and resumes by the clock', async () => {
  await openWidget('focus');
  await click('Start');
  await pass(10);
  await click('Pause');
  await pass(60);
  expect(left()).toBe('15:00');
  await click('Resume');
  await pass(14);
  expect(left()).toBe('01:00');
  await pass(1);
  await until(async () => expect((await personal()).sessions).toMatchObject([{ minutes: 25 }]));
});
test('stopping saves a session only after a minute', async () => {
  await openWidget('focus');
  await click('Start');
  await pass(0.5);
  await click('Stop');
  await click('Start');
  await pass(3.5);
  await click('Stop');
  expect(left()).toBe('25:00');
  await until(async () => expect((await personal()).sessions).toMatchObject([{ minutes: 3 }]));
  expect((await personal()).timer[0]!.run).toBeNull();
});
test('keeps the title of a task deleted during the run', async () => {
  await savePersonal('tasks', task);
  await openWidget('focus');
  await fill('Working on', 't');
  await click('Start');
  await savePersonal('tasks', { ...task, done: true });
  await act(async () => new BroadcastChannel('canvas-updated').postMessage(null));
  await pass(25);
  await until(async () => expect((await personal()).sessions).toMatchObject([{ item: { id: 't', title: 'Read chapter' } }]));
});
test('two open pages save one session', async () => {
  await openWidget('focus');
  await click('Start');
  const other = document.body.appendChild(document.createElement('div'));
  const root = createRoot(other);
  await act(async () => root.render(<WorkPage />));
  await until(() => expect(other.querySelector('[role=timer]')!.textContent).toBe('25:00'));
  await until(() => expect(other.textContent).toContain('Pause'));
  await pass(26);
  await until(async () => expect((await personal()).sessions).toHaveLength(1));
  await until(() => expect(other.textContent).toContain('Start break'));
  expect(main.textContent).toContain('Start break');
  expect((await personal()).sessions).toHaveLength(1);
  await act(async () => root.unmount());
  other.remove();
  expect(tones).toBe(1);
});
test('today starts over at midnight', async () => {
  vi.setSystemTime(new Date(2026, 2, 11, 0, 30));
  const session = (id: string, at: Date, minutes: number) => ({ id, item: null, startedAt: at.toISOString(), minutes });
  await savePersonal('sessions', session('a', new Date(2026, 2, 10, 23, 50), 20), session('b', new Date(2026, 2, 11, 0, 10), 10));
  await openWidget('focus');
  expect(main.textContent).toContain('Focused today: 10 min');
});
test('lengths can be changed when nothing is running', async () => {
  await openWidget('focus');
  await fill('Focus minutes', '50');
  expect(left()).toBe('50:00');
  await fill('Focus minutes', '0');
  expect(left()).toBe('50:00');
  await click('Start');
  expect(main.querySelector('[aria-label="Focus minutes"]')).toBeNull();
});
test('stays quiet when sound is off or the browser has none', async () => {
  await openWidget('focus', { sound: 'off' });
  await click('Start');
  await pass(25);
  expect([tones, document.title]).toEqual([0, 'Focus time is up']);
  vi.stubGlobal('AudioContext', undefined);
  await click('Start focus');
  await pass(25);
  expect(document.title).toBe('Focus time is up');
});
