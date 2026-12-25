import { Component, useState, type ReactNode } from 'react';
import { dateTimeText, localDay } from '../dates';
import type { PersonalData } from '../personal-store';
import { minutesOn } from '../timer';
import { CanvasLink } from '../widgets/canvas-link';
import { ConfirmButton } from '../widgets/confirm-button';
import { focus } from '../widgets/focus';
import { links } from '../widgets/links';
import { notes } from '../widgets/notes';
import { Segments } from '../widgets/segments';
import { todo } from '../widgets/todo';
import type { Actions, WidgetType, WorkspaceData } from '../widgets/types';
import { useWorkspaceData } from './data';
import { useTheme } from './theme';
import { useNow } from './use-now';

/** The timer with the things to work on beside it, and the history of focus time. Needs nothing from Canvas. */
export function WorkPage() {
  const { loaded, error, actions } = useWorkspaceData();
  const now = useNow();
  useTheme(); // Follows a theme change.
  const [sound, setSound] = useState<string | null>(null);
  if (!loaded) return error && <p role="alert">{error}</p>;
  const data = { ...loaded, now };
  // Starts as the timer on the workspace is set. A change here lasts while the page is open.
  const savedSound = loaded.personal.layouts.flatMap((l) => l.widgets ?? []).find((w) => w.type === 'focus')?.settings?.sound;
  const soundNow = sound ?? (savedSound === 'off' ? 'off' : 'on');
  const view = (type: WidgetType, overrides?: Record<string, string>) => (
    <Reused type={type} overrides={overrides} data={data} actions={actions} />
  );
  return (
    <div className="work">
      <header>
        <h1>Work</h1>
        <a className="button" href="newtab.html">Back to workspace</a>
      </header>
      {error && <p role="alert">{error}</p>}
      {!loaded.canvas && (
        <p className="notice">
          Nothing read from Canvas yet. Your own tasks and the timer work without it. To add your Canvas work, open your{' '}
          <CanvasLink href={`${CANVAS_ORIGIN}/courses`}>Canvas Courses page</CanvasLink>, then the Grades page of each course.
        </p>
      )}
      <div className="work-columns">
        <div>
          <Part name="Focus timer">
            {view(focus, { sound: soundNow })}
            <div className="field">
              Sound
              <Segments label="Sound" value={soundNow} onChange={setSound} choices={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
            </div>
          </Part>
          <Part name="Tasks">{view(todo, { source: 'personal' })}</Part>
        </div>
        <div>
          <Part name="Notes"><div className="work-notes">{view(notes)}</div></Part>
          <Part name="Quick links">{view(links)}</Part>
        </div>
      </div>
      <History data={data} actions={actions} />
    </div>
  );
}

const Part = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className="group">
    <h2>{name}</h2>
    {children}
  </section>
);

interface ReusedProps {
  type: WidgetType;
  overrides?: Record<string, string>;
  data: WorkspaceData;
  actions: Actions;
}

/** A widget's contents outside the grid. Settings changed in it last while the page is open. */
function Reused({ type, overrides, data, actions }: ReusedProps) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const settings = { ...Object.fromEntries(type.options.map((o) => [o.key, o.default])), ...overrides, ...chosen };
  return (
    <div className="work-view">
      <CrashGuard>
        <type.View data={data} settings={settings} actions={actions} onSetting={(key, value) => setChosen((old) => ({ ...old, [key]: value }))} />
      </CrashGuard>
    </div>
  );
}

class CrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };
  static getDerivedStateFromError = () => ({ crashed: true });
  override render() {
    return this.state.crashed ? <p role="alert">This part stopped working. Your data is still saved.</p> : this.props.children;
  }
}

/** The student's own guess for a task or assignment, if they made one. */
const estimateOf = ({ tasks, marks }: PersonalData, id: string) =>
  (tasks.find((t) => t.id === id)?.plan ?? marks.find((m) => m.key === id)?.plan)?.estimate;

function History({ data: { personal, allCanvas, now }, actions }: { data: WorkspaceData; actions: Actions }) {
  const sessions = [...personal.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const courseOf = (key: string | null | undefined) => allCanvas?.courses.find((c) => c.key === key)?.name;
  const days = Array.from({ length: 7 }, (_, ago) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago);
    const name = ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    return { name, minutes: minutesOn(sessions, localDay(date)) };
  });
  const byTask = new Map<string, { title: string; courseKey: string | null; minutes: number }>();
  for (const { item, minutes } of sessions) {
    const id = item?.id ?? '';
    const known = byTask.get(id);
    // Newest first, so the first title met is the latest one.
    if (known) known.minutes += minutes;
    else byTask.set(id, { title: item?.title ?? 'Nothing in particular', courseKey: item?.courseKey ?? null, minutes });
  }
  return (
    <Part name="Focus history">
      {sessions.length === 0 ? <p className="detail">No focus time yet. It is listed here after you use the timer.</p> : (
        <>
          <h3>Last 7 days</h3>
          <table className="numbers">
            <thead><tr><th>Day</th><th>Time</th></tr></thead>
            <tbody>{days.map((d) => <tr key={d.name}><td>{d.name}</td><td>{d.minutes} min</td></tr>)}</tbody>
          </table>
          <h3>By task, all time</h3>
          <ul aria-label="Time by task">
            {[...byTask].sort(([, a], [, b]) => b.minutes - a.minutes).map(([id, task]) => {
              const estimate = estimateOf(personal, id);
              const course = courseOf(task.courseKey);
              return (
                <li key={id} className="row">
                  <span className="grow">
                    {task.title}
                    {course && <span className="detail">{course}</span>}
                  </span>
                  <span>
                    {estimate ? `${task.minutes} min of about ${estimate} min` : `${task.minutes} min`}
                    {!!estimate && <span className="detail">Your estimate</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <details>
            <summary>All sessions ({sessions.length})</summary>
            <div className="scroll">
              <ul aria-label="Sessions">
                {sessions.map((s) => (
                  <li key={s.id} className="row">
                    <span className="grow">
                      {s.item?.title ?? 'Nothing in particular'}
                      <span className="detail">{dateTimeText(s.startedAt)} · {s.minutes} min</span>
                    </span>
                    <ConfirmButton
                      label={`Delete session of ${dateTimeText(s.startedAt)}`} confirm="Click again to delete"
                      onConfirm={() => actions.remove('sessions', s.id)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </details>
        </>
      )}
    </Part>
  );
}
