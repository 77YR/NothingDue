import { expect, test } from 'vitest';
import type { FocusTimer } from '../src/personal-store';
import { finish, leftMs, minutesOn, pause, phaseOf, resume, start, stop, timerOf } from '../src/timer';

const at = (minutes: number, seconds = 0) => new Date(Date.UTC(2026, 2, 10, 12, minutes, seconds));
const item = { id: 't', title: 'Read chapter', courseKey: null };
const running = () => start(timerOf([]), 'focus', item, at(0), 'run');

test('starts with 25 and 5 minutes, and keeps saved lengths within limits', () => {
  expect(timerOf([])).toEqual({ id: 'timer', focusMinutes: 25, breakMinutes: 5, run: null });
  expect(timerOf([{ id: 'timer', focusMinutes: 500, breakMinutes: 0, run: null }])).toMatchObject({ focusMinutes: 180, breakMinutes: 5 });
});
test('pausing keeps what is left, and resuming counts on from there', () => {
  const paused = pause(running(), at(10));
  expect(phaseOf(paused, at(90))).toBe('paused');
  expect(leftMs(paused.run!, at(90))).toBe(15 * 60_000);
  const again = resume(paused, at(90));
  expect(phaseOf(again, at(104))).toBe('running');
  expect(phaseOf(again, at(105))).toBe('ended');
  expect(finish(again, at(105))!.session).toEqual({ id: 'run', item, startedAt: at(0).toISOString(), minutes: 25 });
});
test('counts the planned minutes however late the end is noticed, and only once', () => {
  const { timer, session } = finish(running(), at(600))!;
  expect(session!.minutes).toBe(25);
  expect(phaseOf(timer, at(601))).toBe('done');
  expect(finish(timer, at(601))).toBeNull();
  expect(stop(timer, at(601))).toEqual({ timer: timerOf([]), session: null });
});
test('stopping early saves only a whole minute or more, without pauses', () => {
  expect(stop(running(), at(0, 59)).session).toBeNull();
  expect(stop(running(), at(1)).session!.minutes).toBe(1);
  expect(stop(pause(running(), at(3, 30)), at(50)).session!.minutes).toBe(3);
  expect(stop(running(), at(40)).session!.minutes).toBe(25);
});
test('breaks save nothing', () => {
  const rest: FocusTimer = start(timerOf([]), 'break', item, at(0), 'b');
  expect(rest.run).toMatchObject({ item: null, minutes: 5 });
  expect(finish(rest, at(6))!.session).toBeNull();
  expect(stop(rest, at(3)).session).toBeNull();
});
test('a day total goes by the local day the session started', () => {
  const session = (day: number, hour: number, minutes: number) =>
    ({ id: `${day}-${hour}`, item: null, startedAt: new Date(2026, 2, day, hour, 55).toISOString(), minutes });
  const all = [session(9, 23, 20), session(10, 0, 10), session(10, 13, 5)];
  expect([minutesOn(all, '2026-03-09'), minutesOn(all, '2026-03-10')]).toEqual([20, 15]);
});
