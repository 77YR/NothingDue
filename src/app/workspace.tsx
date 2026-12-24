import { Component, useEffect, useState, type ReactNode } from 'react';
import { GridLayout, useContainerWidth } from 'react-grid-layout';
import type { Layout, PlacedWidget } from '../personal-store';
import { WIDGETS } from '../widgets';
import { ConfirmButton } from '../widgets/confirm-button';
import type { Actions, WidgetType, WorkspaceData } from '../widgets/types';
import { useWorkspaceData } from './data';
import { addWidget, applyGrid, choicesOf, cleanLayout, COLS, MAIN, nudge, removeWidget, setSetting, settingsFor } from './layout';

/** Below this width the widgets stack in one column. */
const NARROW = 800;

export function App() {
  const { loaded, error, actions, clearCanvas } = useWorkspaceData();
  const now = useNow();
  const [editing, setEditing] = useState(false);
  if (!loaded) return error && <p role="alert">{error}</p>;

  const layout = cleanLayout(loaded.personal.layouts.find((l) => l.id === MAIN), WIDGETS);
  const change = (next: Layout) => actions.put('layouts', next);
  return (
    <>
      <header>
        <h1>Workspace</h1>
        {editing && WIDGETS.map((type) => (
          <button key={type.type} type="button" onClick={() => change(addWidget(layout, type, crypto.randomUUID()))}>
            Add {type.name}
          </button>
        ))}
        <button type="button" id="edit" aria-pressed={editing} onClick={() => setEditing(!editing)}>
          {editing ? 'Done' : 'Edit layout'}
        </button>
        {loaded.canvas && <ConfirmButton id="clear" label="Clear Canvas data" confirm="Click again to clear" onConfirm={clearCanvas} />}
      </header>
      {error && <p role="alert">{error}</p>}
      {!loaded.canvas && (
        <p>
          Nothing read yet. Open your <a href={`${CANVAS_ORIGIN}/courses`}>Canvas Courses page</a>, then the Grades page of
          each course.
        </p>
      )}
      {layout.widgets.length === 0 && <p>Your workspace is empty. Choose “Edit layout” to add widgets.</p>}
      <Widgets layout={layout} editing={editing} change={change} data={{ ...loaded, now }} actions={actions} />
    </>
  );
}

interface WidgetsProps {
  layout: Layout;
  editing: boolean;
  change(next: Layout): void;
  data: WorkspaceData;
  actions: Actions;
}

function Widgets({ layout, editing, change, data, actions }: WidgetsProps) {
  const { width, mounted, containerRef } = useContainerWidth();
  const frame = (widget: PlacedWidget, inGrid = false) => (
    <Frame
      widget={widget} editing={editing} data={data} actions={actions}
      onNudge={inGrid ? (by) => change(nudge(layout, widget.id, by, typeOf(widget.type))) : undefined}
      onRemove={() => change(removeWidget(layout, widget.id))}
      onSetting={(key, value) => change(setSetting(layout, widget.id, key, value))}
    />
  );
  let content: ReactNode = null;
  if (mounted && width < NARROW) {
    const inOrder = [...layout.widgets].sort((a, b) => a.y - b.y || a.x - b.x);
    content = <div className="stack">{inOrder.map((w) => <div key={w.id}>{frame(w)}</div>)}</div>;
  } else if (mounted) {
    const save = (positions: Parameters<typeof applyGrid>[1]) => change(applyGrid(layout, positions));
    content = (
      <GridLayout
        width={width}
        layout={layout.widgets.map(({ id, type, x, y, w, h }) => {
          const { minW, minH, maxW, maxH } = typeOf(type)?.size ?? {};
          return { i: id, x, y, w, h, minW, minH, maxW, maxH };
        })}
        gridConfig={{ cols: COLS, rowHeight: 32, margin: [12, 12], containerPadding: [0, 0] }}
        dragConfig={{ enabled: editing, handle: '.widget-bar', cancel: 'button' }}
        resizeConfig={{ enabled: editing }}
        onDragStop={save}
        onResizeStop={save}
      >
        {layout.widgets.map((w) => <div key={w.id}>{frame(w, true)}</div>)}
      </GridLayout>
    );
  }
  return <div ref={containerRef} className={editing ? 'editing' : undefined}>{content}</div>;
}

type Nudge = Parameters<typeof nudge>[2];
const ARROWS: Record<string, [move: Nudge, resize: Nudge]> = {
  ArrowLeft: [{ x: -1 }, { w: -1 }], ArrowRight: [{ x: 1 }, { w: 1 }], ArrowUp: [{ y: -1 }, { h: -1 }], ArrowDown: [{ y: 1 }, { h: 1 }],
};

interface FrameProps {
  widget: PlacedWidget;
  editing: boolean;
  data: WorkspaceData;
  actions: Actions;
  /** Left out where widgets cannot be arranged. */
  onNudge: ((by: Nudge) => void) | undefined;
  onRemove(): void;
  onSetting(key: string, value: string): void;
}

function Frame({ widget, editing, data, actions, onNudge, onRemove, onSetting }: FrameProps) {
  const type = typeOf(widget.type);
  const name = type?.name ?? 'Unknown widget';
  const settings = type ? settingsFor(widget, type, data) : {};
  return (
    <article className="widget" data-widget={widget.type}>
      <div className="widget-bar">
        <h2>{name}</h2>
        {editing && onNudge && (
          <button
            type="button" className="move" aria-label={`Move ${name}`}
            title="Arrow keys move, Shift and arrow keys resize"
            onKeyDown={(e) => {
              const arrow = ARROWS[e.key];
              if (!arrow) return;
              e.preventDefault();
              onNudge(arrow[e.shiftKey ? 1 : 0]);
            }}
          >
            ✥
          </button>
        )}
        {editing && <button type="button" aria-label={`Remove ${name}`} onClick={onRemove}>Remove</button>}
      </div>
      {editing && type && type.options.length > 0 && (
        <form className="widget-options">
          {type.options.map((option) => (
            <label key={option.key}>
              {option.label}{' '}
              <select value={settings[option.key]} onChange={(e) => onSetting(option.key, e.target.value)}>
                {choicesOf(option, data).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
          ))}
        </form>
      )}
      <div className="widget-body">
        {type
          ? <CrashGuard><type.View data={data} settings={settings} actions={actions} /></CrashGuard>
          : <p className="detail">This version of the extension does not have this widget.</p>}
      </div>
    </article>
  );
}

/** Keeps one broken widget from taking down the page. */
class CrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };
  static getDerivedStateFromError = () => ({ crashed: true });
  override render() {
    return this.state.crashed ? <p role="alert">This widget stopped working. Your data is still saved.</p> : this.props.children;
  }
}

const typeOf = (type: string): WidgetType | undefined => WIDGETS.find((t) => t.type === type);

/** The current time, once a minute, so an open page keeps its due dates and ages right. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
