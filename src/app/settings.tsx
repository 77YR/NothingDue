import { useEffect, useState } from 'react';
import { gradedCourses } from '../grading';
import type { Layout, Profile } from '../personal-store';
import { WIDGETS } from '../widgets';
import { ConfirmButton } from '../widgets/confirm-button';
import { useWorkspaceData, type Workspace } from './data';
import { GradeSettings } from './grade-settings';
import { arrange, cleanLayout, colsFor, MAIN, nudge, removeWidget, setSetting, withArrangement } from './layout';
import { NumberField } from './number-field';
import { THEMES, useTheme } from './theme';
import { WidgetFields } from './widget-fields';

const SECTIONS = [['personal', 'Personal'], ['appearance', 'Appearance'], ['widgets', 'Widgets'], ['grades', 'Grades']] as const;

/** The workspace page's margins, so that sizes are the ones it shows in a window this wide. */
const MARGINS = 48;

export function Settings() {
  const workspace = useWorkspaceData();
  const { loaded, error, actions } = workspace;
  const [theme, setTheme] = useTheme();
  const [now] = useState(() => new Date());
  const [section, courseId] = useHash().split('/');
  if (!loaded) return error && <p role="alert">{error}</p>;
  const data = { ...workspace, loaded };
  const current = SECTIONS.find(([id]) => id === section)?.[0] ?? 'personal';
  return (
    <div className="settings">
      <header>
        <h1>Settings</h1>
        <a className="button" href="newtab.html">Back to workspace</a>
      </header>
      <nav aria-label="Settings">
        {SECTIONS.map(([id, name]) => <a key={id} href={`#${id}`} aria-current={id === current ? 'page' : undefined}>{name}</a>)}
      </nav>
      <div className="settings-body">
        {error && <p role="alert">{error}</p>}
        {current === 'personal' && <Personal {...data} />}
        {current === 'appearance' && (
          <section className="group">
            <h2>Appearance</h2>
            <label className="field">
              Theme
              <select value={theme} onChange={(e) => setTheme(e.target.value)}>
                {THEMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
          </section>
        )}
        {current === 'widgets' && <Widgets {...data} now={now} />}
        {current === 'grades' && (
          <GradeSettings courses={gradedCourses(loaded.canvas, loaded.personal, now)} courseId={courseId} actions={actions} />
        )}
      </div>
    </div>
  );
}

type SectionProps = Workspace & { loaded: NonNullable<Workspace['loaded']> };

function Personal({ loaded, actions, clearCanvas }: SectionProps) {
  const profile: Profile = loaded.personal.profile[0] ?? { id: 'me', priorGpa: null, priorCredits: null };
  const save = (change: Partial<Profile>) => actions.put('profile', { ...profile, ...change });
  return (
    <>
      <section className="group">
        <h2>Earlier semesters</h2>
        <p className="detail">Used for the cumulative GPA in the Grades widget. Fill in both, from your transcript.</p>
        <div className="field">
          GPA so far
          <NumberField label="GPA so far" max={10} value={profile.priorGpa} onChange={(priorGpa) => save({ priorGpa })} />
        </div>
        <div className="field">
          Credit hours so far
          <NumberField label="Credit hours so far" max={1000} value={profile.priorCredits} onChange={(priorCredits) => save({ priorCredits })} />
        </div>
      </section>
      <section className="group">
        <h2>Canvas data</h2>
        {loaded.canvas ? (
          <>
            <p className="detail">Removes the courses, assignments and scores saved on this device. Your tasks, notes and grade settings stay.</p>
            <ConfirmButton id="clear" label="Clear Canvas data" confirm="Click again to clear" onConfirm={clearCanvas} />
          </>
        ) : <p className="detail">Nothing read yet.</p>}
      </section>
    </>
  );
}

function Widgets({ loaded, actions, now }: SectionProps & { now: Date }) {
  const layout = cleanLayout(loaded.personal.layouts.find((l) => l.id === MAIN), WIDGETS);
  const change = (next: Layout) => actions.put('layouts', next);
  const cols = colsFor(window.innerWidth - MARGINS);
  const positions = arrange(layout, cols, WIDGETS);
  const inOrder = [...layout.widgets].sort((a, b) => a.y - b.y || a.x - b.x);
  if (inOrder.length === 0) return <section className="group"><h2>Widgets</h2><p className="detail">Your workspace is empty.</p></section>;
  return inOrder.map((widget) => {
    const type = WIDGETS.find((t) => t.type === widget.type);
    return (
      <section key={widget.id} className="group" data-settings={widget.type}>
        <h2>{type?.name ?? 'Unknown widget'}</h2>
        <WidgetFields
          widget={widget} type={type} data={{ ...loaded, now }} position={positions.find((p) => p.i === widget.id)!}
          onNudge={(by) => change(withArrangement(layout, cols, nudge(positions, widget.id, by, cols)))}
          onRemove={() => change(removeWidget(layout, widget.id))}
          onSetting={(key, value) => change(setSetting(layout, widget.id, key, value))}
        />
      </section>
    );
  });
}

/** What follows # in the address: the open section, and for Grades the course. */
function useHash(): string {
  const [hash, setHash] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const onChange = () => { setHash(location.hash.slice(1)); window.scrollTo?.(0, 0); };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}
