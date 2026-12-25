import { Component, useState, type ReactNode } from 'react';
import { dateTimeText, localDay } from '../dates';
import type { PersonalData, PlacedWidget } from '../personal-store';
import { minutesOn } from '../timer';
import { CanvasLink } from '../widgets/canvas-link';
import { ConfirmButton } from '../widgets/confirm-button';
import { focus } from '../widgets/focus';
import { links } from '../widgets/links';
import { notes } from '../widgets/notes';
import { todo } from '../widgets/todo';
import type { Actions, WidgetType, WorkspaceData } from '../widgets/types';
import { useWorkspaceData } from './data';
import { MAIN, settingsFor } from './layout';
import { Popover } from './popover';
import { useTheme } from './theme';
import { useNow } from './use-now';
import { menuOptions, OptionFields } from './widget-fields';

/** The id its settings are saved under, beside the layout of the workspace. */
const WORK = 'work';

/** The timer with the things to work on beside it, and the history of focus time. Needs nothing from Canvas. */
export function WorkPage() {
  const { loaded, error, actions } = useWorkspaceData();
  const now = useNow();
  useTheme(); // Follows a theme change.
  if (!loaded) return error && <p role="alert">{error}</p>;
  const data = { ...loaded, now };
  const own = loaded.personal.layouts.find((l) => l.id === WORK)?.widgets ?? [];
  const onWorkspace = loaded.personal.layouts.find((l) => l.id === MAIN)?.widgets ?? [];
  const part = (type: WidgetType, name: string, defaults: Record<string, string> = {}) => {
    const widget: PlacedWidget = {
      id: type.type, type: type.type, x: 0, y: 0, w: type.size.w, h: type.size.h,
      settings: { ...defaults, ...own.find((w) => w.type === type.type)?.settings },
    };
    const save = (key: string, value: string) => actions.put('layouts', {
      id: WORK, grid: 3, widgets: [...own.filter((w) => w.type !== type.type), { ...widget, settings: { ...widget.settings, [key]: value } }],
    });
    return <WidgetPart type={type} name={name} settings={settingsFor(widget, type, data)} data={data} actions={actions} onSetting={save} />;
  };
  // Until it is set here, the timer sounds as the one on the workspace does.
  const sound = onWorkspace.find((w) => w.type === 'focus')?.settings?.sound;
  return (
    <div className="work">
      <header>
        <h1>Work</h1>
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
          {part(focus, 'Focus timer', sound ? { sound } : {})}
          {part(todo, 'Tasks', { source: 'personal' })}
        </div>
        <div>
          {part(notes, 'Notes')}
          {part(links, 'Quick links')}
        </div>
      </div>
      <History data={data} actions={actions} />
    </div>
  );
}

const Part = ({ name, menu, children }: { name: string; menu?: ReactNode; children: ReactNode }) => (
  <section className="group">
    <div className="part-bar"><h2>{name}</h2>{menu}</div>
    {children}
  </section>
);

interface PartProps {
  type: WidgetType;
  name: string;
  settings: Record<string, string>;
  data: WorkspaceData;
  actions: Actions;
  onSetting(key: string, value: string): void;
}

/** A widget outside the grid, with the same menu as on the workspace apart from its size. */
function WidgetPart({ type, name, settings, data, actions, onSetting }: PartProps) {
  const menu = menuOptions(type).length > 0 && (
    <Popover label="⋮" name={`${name} options`} buttonClass="icon"><OptionFields type={type} settings={settings} data={data} onSetting={onSetting} /></Popover>
  );
  return (
    <Part name={name} menu={menu}>
      <div className={`work-view work-${type.type}`}>
        <CrashGuard><type.View data={data} settings={settings} actions={actions} onSetting={onSetting} /></CrashGuard>
      </div>
    </Part>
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
                      className="quiet" label="Delete" name={`Delete session of ${dateTimeText(s.startedAt)}`} confirm="Click again to delete"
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
