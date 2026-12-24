import { useEffect, useState } from 'react';
import type { Layout } from '../personal-store';
import { WIDGETS } from '../widgets';
import { ConfirmButton } from '../widgets/confirm-button';
import { useWorkspaceData } from './data';
import { arrange, cleanLayout, colsFor, MAIN, nudge, removeWidget, setSetting, withArrangement } from './layout';
import { THEMES, useTheme } from './theme';
import { WidgetFields } from './widget-fields';

/** The page's own margins, so that sizes are the ones the workspace shows in a window this wide. */
const MARGINS = 48;

export function Settings() {
  const { loaded, error, actions, clearCanvas } = useWorkspaceData();
  const [theme, setTheme] = useTheme();
  const [now] = useState(() => new Date());
  const ready = loaded !== null;
  useEffect(() => {
    // The address names the widget whose menu was used. Its section does not exist until the data has loaded.
    const target = ready ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    target?.scrollIntoView?.({ block: 'start' });
    target?.focus();
  }, [ready]);
  if (!loaded) return error && <p role="alert">{error}</p>;

  const layout = cleanLayout(loaded.personal.layouts.find((l) => l.id === MAIN), WIDGETS);
  const change = (next: Layout) => actions.put('layouts', next);
  const cols = colsFor(window.innerWidth - MARGINS);
  const positions = arrange(layout, cols, WIDGETS);
  const inOrder = [...layout.widgets].sort((a, b) => a.y - b.y || a.x - b.x);
  return (
    <div className="settings">
      <header>
        <h1>Settings</h1>
        <a className="button" href="newtab.html">Back to workspace</a>
      </header>
      {error && <p role="alert">{error}</p>}
      <section className="group">
        <h2>Appearance</h2>
        <label className="field">
          Theme
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            {THEMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
      </section>
      {inOrder.map((widget) => {
        const type = WIDGETS.find((t) => t.type === widget.type);
        return (
          <section key={widget.id} id={widget.id} tabIndex={-1} className="group" data-settings={widget.type}>
            <h2>{type?.name ?? 'Unknown widget'}</h2>
            <WidgetFields
              widget={widget} type={type} data={{ ...loaded, now }} position={positions.find((p) => p.i === widget.id)!}
              onNudge={(by) => change(withArrangement(layout, cols, nudge(positions, widget.id, by, cols)))}
              onRemove={() => change(removeWidget(layout, widget.id))}
              onSetting={(key, value) => change(setSetting(layout, widget.id, key, value))}
            />
          </section>
        );
      })}
      <section className="group">
        <h2>Canvas data</h2>
        {loaded.canvas ? (
          <>
            <p className="detail">Removes the courses, assignments and scores saved on this device. Your tasks and notes stay.</p>
            <ConfirmButton id="clear" label="Clear Canvas data" confirm="Click again to clear" onConfirm={clearCanvas} />
          </>
        ) : <p className="detail">Nothing read yet.</p>}
      </section>
    </div>
  );
}
