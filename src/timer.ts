/**
 * The focus timer's rules. The saved FocusTimer is the only truth and it counts by the clock, so these take the current
 * time and are right however long no page was open.
 */
import { localDay } from './dates';
import type { FocusItem, FocusSession, FocusTimer } from './personal-store';

type Run = NonNullable<FocusTimer['run']>;

export const MAX_MINUTES = { focus: 180, break: 60 };
const DEFAULTS = { focus: 25, break: 5 };
const MINUTE = 60_000;

const length = (value: number | undefined, kind: Run['kind']) =>
  Number.isFinite(value) && value! >= 1 ? Math.min(MAX_MINUTES[kind], Math.round(value!)) : DEFAULTS[kind];

/** The saved timer, or a new one. */
export function timerOf(saved: FocusTimer[]): FocusTimer {
  const timer = saved.find((t) => t.id === 'timer');
  return { id: 'timer', focusMinutes: length(timer?.focusMinutes, 'focus'), breakMinutes: length(timer?.breakMinutes, 'break'), run: timer?.run ?? null };
}

export const leftMs = (run: Run, now: Date) =>
  Math.min(run.minutes * MINUTE, Math.max(0, run.endsAt ? Date.parse(run.endsAt) - now.getTime() : (run.leftMs ?? 0)));

/**
 * `ended` means the end time has passed and nobody has recorded it yet. `done` is a recorded run: it is kept, stopped
 * with nothing left, so that every page offers what comes next and a deleted history entry is not saved again.
 */
export type Phase = 'idle' | 'running' | 'paused' | 'ended' | 'done';
export function phaseOf({ run }: FocusTimer, now: Date): Phase {
  if (!run) return 'idle';
  const left = leftMs(run, now);
  if (run.endsAt) return left > 0 ? 'running' : 'ended';
  return left > 0 ? 'paused' : 'done';
}

export function start(timer: FocusTimer, kind: Run['kind'], item: FocusItem | null, now: Date, id: string): FocusTimer {
  const minutes = kind === 'focus' ? timer.focusMinutes : timer.breakMinutes;
  return {
    ...timer,
    run: {
      id, kind, item: kind === 'focus' ? item : null, minutes,
      startedAt: now.toISOString(), endsAt: new Date(now.getTime() + minutes * MINUTE).toISOString(), leftMs: null,
    },
  };
}

export const pause = (timer: FocusTimer, now: Date): FocusTimer =>
  phaseOf(timer, now) === 'running' ? { ...timer, run: { ...timer.run!, endsAt: null, leftMs: leftMs(timer.run!, now) } } : timer;

export const resume = (timer: FocusTimer, now: Date): FocusTimer =>
  phaseOf(timer, now) === 'paused'
    ? { ...timer, run: { ...timer.run!, endsAt: new Date(now.getTime() + leftMs(timer.run!, now)).toISOString(), leftMs: null } }
    : timer;

export interface Ended {
  timer: FocusTimer;
  /** To be saved in the history. Null for breaks and runs too short to count. */
  session: FocusSession | null;
}

const sessionOf = ({ id, kind, item, startedAt }: Run, minutes: number): FocusSession | null =>
  kind === 'focus' && minutes >= 1 ? { id, item, startedAt, minutes } : null;

/** Records a run whose end time has passed, with its planned minutes. Null when there is nothing to record. */
export function finish(timer: FocusTimer, now: Date): Ended | null {
  if (phaseOf(timer, now) !== 'ended') return null;
  const run = timer.run!;
  return { timer: { ...timer, run: { ...run, endsAt: null, leftMs: 0 } }, session: sessionOf(run, run.minutes) };
}

export function stop(timer: FocusTimer, now: Date): Ended {
  const phase = phaseOf(timer, now);
  const { run } = timer;
  // A finished run that is already recorded must not be saved again.
  const session = !run || phase === 'done' ? null : sessionOf(run, Math.floor((run.minutes * MINUTE - leftMs(run, now)) / MINUTE));
  return { timer: { ...timer, run: null }, session };
}

/** Focus time on a local day. A session counts on the day it started. */
export const minutesOn = (sessions: FocusSession[], day: string) =>
  sessions.reduce((sum, s) => (localDay(new Date(s.startedAt)) === day ? sum + s.minutes : sum), 0);
