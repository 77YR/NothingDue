import { useState } from 'react';
import { courseStyle } from '../colors';
import { gradedCourses } from '../grading';
import type { Layout } from '../personal-store';
import { WIDGETS } from '../widgets';
import { ConfirmButton } from '../widgets/confirm-button';
import { Backup } from './backup';
import { CourseSettings } from './course-settings';
import { useWorkspaceData, type Workspace } from './data';
import { EarlierSemesters } from './earlier-semesters';
import { GradeSettings } from './grade-settings';
import { arrange, cleanLayout, colsFor, MAIN, nudge, removeWidget, setSetting, withArrangement } from './layout';
import { Sections } from './sections';
import { THEMES, useTheme } from './theme';
import { useHash } from './use-hash';
import { WidgetFields } from './widget-fields';

const SECTIONS = [['personal', 'Personal'], ['appearance', 'Appearance'], ['courses', 'Courses'], ['widgets', 'Widgets'], ['grades', 'Grades']] as const;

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
  // Only the open Grades section lists the courses.
  const courses = current === 'grades' ? gradedCourses(loaded.allCanvas, loaded.personal, now) : [];
  const course = courses.find((c) => c.id === courseId) ?? courses.find((c) => c.assignments.length > 0) ?? courses[0];
  const sections = SECTIONS.map(([id, name]) => ({
    id, name, under: id === 'grades' ? courses.map((c) => ({ id: `grades/${c.id}`, name: c.name, style: courseStyle(loaded.allCanvas, c.id) })) : [],
  }));
  return (
    <Sections title="Settings" sections={sections} current={[current, course && `grades/${course.id}`]}>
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
        {current === 'courses' && <CourseSettings raw={loaded.raw} prefs={loaded.personal.coursePrefs} actions={actions} />}
        {current === 'widgets' && <Widgets {...data} now={now} />}
        {current === 'grades' && (
          <GradeSettings courses={courses} course={course} actions={actions} />
        )}
    </Sections>
  );
}

type SectionProps = Workspace & { loaded: NonNullable<Workspace['loaded']> };

function Personal({ loaded, actions, clearCanvas }: SectionProps) {
  return (
    <>
      <EarlierSemesters profile={loaded.personal.profile[0]} actions={actions} />
      <Backup personal={loaded.personal} actions={actions} />
      <section className="group">
        <h2>Canvas data</h2>
        {loaded.canvas ? (
          <>
            <p className="detail">Removes the courses, assignments and scores saved on this device. Your tasks, notes and grade settings stay. The next sync reads your courses and grades again.</p>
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
