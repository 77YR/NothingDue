import { useEffect, useState } from 'react';
import { NumberField } from '../app/number-field';
import { localDay } from '../dates';
import type { FocusItem } from '../personal-store';
import { finish, leftMs, MAX_MINUTES, minutesOn, pause, phaseOf, resume, start, stop, timerOf } from '../timer';
import { buildTodo } from '../todo';
import type { WidgetProps, WidgetType } from './types';

/** The page's own title while it shows that time is up. Shared, so that two timers on a page restore it once. */
let title: string | null = null;
function flagTitle(text: string) {
  title ??= document.title;
  document.title = text;
}
function restoreTitle() {
  if (title !== null) document.title = title;
  title = null;
}

/** Where the run last sounded is noted, so that several open pages ring once. */
const RUNG = 'focus-rung';
/** One short soft tone. False, and nothing happens, without sound or where the browser blocks it. */
function chime(): boolean {
  try {
    const context = new AudioContext();
    if (context.state === 'suspended') {
      void context.close();
      return false;
    }
    const tone = context.createOscillator();
    const volume = context.createGain();
    const end = context.currentTime + 1;
    tone.frequency.value = 660;
    volume.gain.setValueAtTime(0.0001, context.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.05);
    volume.gain.exponentialRampToValueAtTime(0.0001, end);
    tone.connect(volume);
    volume.connect(context.destination);
    tone.onended = () => void context.close();
    tone.start();
    tone.stop(end);
    return true;
  } catch {
    return false; // The title and the message still say that time is up.
  }
}

const two = (n: number) => String(n).padStart(2, '0');
const clock = (ms: number) => {
  const seconds = Math.ceil(ms / 1000);
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
};

function Focus({ data, settings, actions }: WidgetProps) {
  const timer = timerOf(data.personal.timer);
  const { run } = timer;
  const [, setTick] = useState(0);
  const now = new Date();
  const phase = phaseOf(timer, now);
  const left = run ? leftMs(run, now) : 0;
  const over = phase === 'ended' || phase === 'done';
  const busy = phase === 'running' || phase === 'paused';

  // Once a second while running, on the second.
  useEffect(() => {
    if (phase !== 'running') return;
    const next = setTimeout(() => setTick((n) => n + 1), left % 1000 || 1000);
    return () => clearTimeout(next);
  });
  // A page in the background runs its timeouts late.
  useEffect(() => {
    const catchUp = () => setTick((n) => n + 1);
    document.addEventListener('visibilitychange', catchUp);
    return () => document.removeEventListener('visibilitychange', catchUp);
  }, []);

  const [recorded] = useState(() => new Set<string>());
  useEffect(() => {
    const ended = finish(timer, new Date());
    if (!ended || recorded.has(run!.id)) return;
    recorded.add(run!.id); // Once, even if saving fails and the old run is read back.
    if (ended.session) actions.put('sessions', ended.session);
    actions.put('timer', ended.timer);
  });

  // Only a run this page saw counting is announced by title and tone. One that ended while no page was open is not.
  const [watched, setWatched] = useState<string | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  useEffect(() => {
    if (phase === 'running') setWatched(run!.id);
  }, [phase, run?.id]);
  const ringing = over && watched === run!.id && heard !== run!.id;
  const ended = !over ? '' : run!.kind === 'focus' ? 'Focus time is up.' : 'Break is over.';
  useEffect(() => {
    if (!ringing) return;
    flagTitle(ended.slice(0, -1));
    if (settings.sound !== 'off' && localStorage.getItem(RUNG) !== run!.id && chime()) localStorage.setItem(RUNG, run!.id);
    return restoreTitle;
  }, [ringing]);

  const todo = buildTodo(data, { source: 'all', sort: 'due' }).open;
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = todo.find((i) => i.id === (picked ?? run?.item?.id));
  const item: FocusItem | null = chosen ? { id: chosen.id, title: chosen.title, courseKey: chosen.courseKey } : null;
  const courseOf = (key: string | null) => data.allCanvas?.courses.find((c) => c.key === key)?.name;

  const begin = (kind: 'focus' | 'break') => {
    setPicked(chosen?.id ?? '');
    actions.put('timer', start(timer, kind, item, new Date(), crypto.randomUUID()));
  };
  const end = () => {
    const result = stop(timer, new Date());
    if (result.session) actions.put('sessions', result.session);
    actions.put('timer', result.timer);
  };
  const setLength = (key: 'focusMinutes' | 'breakMinutes', value: number | null) => {
    if (value !== null && value >= 1) actions.put('timer', { ...timer, [key]: Math.round(value) });
  };

  const breakNext = over && run!.kind === 'focus';
  const shownMs = busy ? left : (breakNext ? timer.breakMinutes : timer.focusMinutes) * 60_000;
  const kind = busy ? run!.kind : breakNext ? 'break' : 'focus';
  const course = run?.item && courseOf(run.item.courseKey);
  return (
    <div className="focus">
      <p className="hero"><b role="timer" aria-label="Time left">{clock(shownMs)}</b> {kind}{phase === 'paused' && ', paused'}</p>
      <p aria-live="polite">{ended}</p>
      {busy ? (
        <p>
          {run!.kind === 'break' ? 'Taking a break' : run!.item ? <>Working on <strong>{run!.item.title}</strong></> : 'Nothing in particular'}
          {course && <span className="detail">{course}</span>}
        </p>
      ) : (
        <label className="field">
          Working on
          <select value={chosen?.id ?? ''} onChange={(e) => setPicked(e.target.value)}>
            <option value="">Nothing in particular</option>
            {todo.map((i) => <option key={i.id} value={i.id}>{i.course ? `${i.title} (${i.course})` : i.title}</option>)}
          </select>
        </label>
      )}
      <div className="actions">
        {busy ? (
          <>
            {phase === 'running'
              ? <button type="button" className="primary" onClick={() => actions.put('timer', pause(timer, new Date()))}>Pause</button>
              : <button type="button" className="primary" onClick={() => actions.put('timer', resume(timer, new Date()))}>Resume</button>}
            <button type="button" onClick={end}>Stop</button>
          </>
        ) : breakNext ? (
          <>
            <button type="button" className="primary" onClick={() => begin('break')}>Start break</button>
            <button type="button" onClick={() => begin('focus')}>Start focus</button>
          </>
        ) : <button type="button" className="primary" onClick={() => begin('focus')}>{over ? 'Start focus' : 'Start'}</button>}
        {ringing && <button type="button" onClick={() => setHeard(run!.id)}>Dismiss</button>}
      </div>
      <p className="detail">Focused today: {minutesOn(data.personal.sessions, localDay(now))} min</p>
      {!busy && (
        <details>
          <summary>Timer lengths</summary>
          <label className="field">
            Focus minutes
            <NumberField label="Focus minutes" max={MAX_MINUTES.focus} value={timer.focusMinutes} onChange={(v) => setLength('focusMinutes', v)} />
          </label>
          <label className="field">
            Break minutes
            <NumberField label="Break minutes" max={MAX_MINUTES.break} value={timer.breakMinutes} onChange={(v) => setLength('breakMinutes', v)} />
          </label>
        </details>
      )}
    </div>
  );
}

export const focus: WidgetType = {
  type: 'focus',
  name: 'Focus timer',
  description: 'Timed work sessions with breaks.',
  size: { w: 4, h: 3, minW: 3, minH: 2, maxW: 12, maxH: 8 },
  options: [{ key: 'sound', label: 'Sound', default: 'on', choices: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }] }],
  View: Focus,
};
