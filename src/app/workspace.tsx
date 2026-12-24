import { Component, useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { GridLayout, useContainerWidth } from 'react-grid-layout';
import type { Box, Layout, PlacedWidget } from '../personal-store';
import { WIDGETS } from '../widgets';
import { ConfirmButton } from '../widgets/confirm-button';
import type { Actions, WidgetType, WorkspaceData } from '../widgets/types';
import { useWorkspaceData } from './data';
import {
  addWidget, arrange, choicesOf, cleanLayout, colsFor, defaultLayout, GAP, MAIN, nudge, removeWidget, ROW, setSetting, settingsFor,
  withArrangement, type Position,
} from './layout';
import { Popover } from './popover';
import { THEMES, useTheme } from './theme';

export function App() {
  const { loaded, error, actions, clearCanvas } = useWorkspaceData();
  const now = useNow();
  const [theme, setTheme] = useTheme();
  const [added, setAdded] = useState<string | null>(null);
  if (!loaded) return error && <p role="alert">{error}</p>;

  const layout = cleanLayout(loaded.personal.layouts.find((l) => l.id === MAIN), WIDGETS);
  const change = (next: Layout) => actions.put('layouts', next);
  const add = (type: WidgetType) => {
    const id = crypto.randomUUID();
    change(addWidget(layout, type, id));
    setAdded(id);
  };
  return (
    <>
      <header>
        <h1>{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
        <Popover id="add" label="Add widgets" buttonClass="primary" side>
          <h2>Widgets</h2>
          <ul className="catalog">
            {WIDGETS.map((type) => {
              const count = layout.widgets.filter((w) => w.type === type.type).length;
              return (
                <li key={type.type} className="row">
                  <span className="grow">
                    <strong>{type.name}</strong>
                    <span className="detail">{type.description}</span>
                    {count > 0 && <span className="detail">{count === 1 ? 'On your workspace' : `${count} on your workspace`}</span>}
                  </span>
                  <button type="button" aria-label={`Add ${type.name}`} onClick={() => add(type)}>Add</button>
                </li>
              );
            })}
          </ul>
          <ConfirmButton
            label="Reset to default layout" confirm="Click again to reset" onConfirm={() => change(defaultLayout())}
          />
        </Popover>
        <Popover id="settings" label="Settings">
          <label className="field">
            Theme
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              {THEMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          {loaded.canvas && (
            <ConfirmButton id="clear" label="Clear Canvas data" confirm="Click again to clear" onConfirm={clearCanvas} />
          )}
        </Popover>
      </header>
      {error && <p role="alert">{error}</p>}
      {!loaded.canvas && (
        <p className="notice">
          Nothing read yet. Open your <a href={`${CANVAS_ORIGIN}/courses`}>Canvas Courses page</a>, then the Grades page of
          each course.
        </p>
      )}
      {layout.widgets.length === 0 && <p className="notice">Your workspace is empty. Choose “Add widgets” to start.</p>}
      <Widgets layout={layout} change={change} data={{ ...loaded, now }} actions={actions} added={added} />
    </>
  );
}

interface WidgetsProps {
  layout: Layout;
  change(next: Layout): void;
  data: WorkspaceData;
  actions: Actions;
  /** The widget added last, to scroll to. */
  added: string | null;
}

function Widgets({ layout, change, data, actions, added }: WidgetsProps) {
  const { width, mounted, containerRef } = useContainerWidth();
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState<Position | null>(null);
  useEffect(() => {
    if (added) containerRef.current?.querySelector(`[data-id="${added}"]`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [added, containerRef]);

  // Tab goes through the widgets in reading order. The order stays put while arranging, because moving a widget within the
  // page would close its menu and lose the keyboard's place.
  const [order] = useState(() => [...layout.widgets].sort((a, b) => a.y - b.y || a.x - b.x).map((w) => w.id));
  const rank = (w: PlacedWidget) => (order.includes(w.id) ? order.indexOf(w.id) : order.length);
  const widgets = [...layout.widgets].sort((a, b) => rank(a) - rank(b));

  const cols = colsFor(width);
  const positions = arrange(layout, cols, WIDGETS);
  const save = (next: readonly (Box & { i: string })[]) => {
    setDragging(false);
    setResizing(null);
    change(withArrangement(layout, cols, next));
  };
  const step = (width + GAP) / cols;
  return (
    <div
      ref={containerRef} className={dragging || resizing ? 'workspace arranging' : 'workspace'}
      style={{ '--step': `${step}px`, '--gap': `${GAP}px` } as CSSProperties}
    >
      {mounted && (
        <GridLayout
          width={width}
          layout={positions}
          gridConfig={{ cols, rowHeight: ROW, margin: [GAP, GAP], containerPadding: [0, 0] }}
          dragConfig={{ handle: '.widget-bar', cancel: '.no-drag' }}
          resizeConfig={{ handles: ['e', 's', 'se'] }}
          onDragStart={() => setDragging(true)}
          onDragStop={save}
          onResizeStart={(_l, _old, item) => setResizing(item as Position | null)}
          onResize={(_l, _old, item) => setResizing(item as Position | null)}
          onResizeStop={save}
        >
          {widgets.map((widget) => (
            <div key={widget.id} data-id={widget.id}>
              <Frame
                widget={widget} data={data} actions={actions} position={positions.find((p) => p.i === widget.id)!}
                resizing={resizing?.i === widget.id ? resizing : null}
                onNudge={(by) => save(nudge(positions, widget.id, by, cols))}
                onRemove={() => change(removeWidget(layout, widget.id))}
                onSetting={(key, value) => change(setSetting(layout, widget.id, key, value))}
              />
            </div>
          ))}
        </GridLayout>
      )}
    </div>
  );
}

const ARROWS: Record<string, [move: Partial<Box>, resize: Partial<Box>]> = {
  ArrowLeft: [{ x: -1 }, { w: -1 }], ArrowRight: [{ x: 1 }, { w: 1 }], ArrowUp: [{ y: -1 }, { h: -1 }], ArrowDown: [{ y: 1 }, { h: 1 }],
};

interface FrameProps {
  widget: PlacedWidget;
  data: WorkspaceData;
  actions: Actions;
  position: Position;
  /** The size it would get, while its edge is being dragged. */
  resizing: Position | null;
  onNudge(by: Partial<Box>): void;
  onRemove(): void;
  onSetting(key: string, value: string): void;
}

function Frame({ widget, data, actions, position, resizing, onNudge, onRemove, onSetting }: FrameProps) {
  const type = typeOf(widget.type);
  const name = type?.name ?? 'Unknown widget';
  const settings = type ? settingsFor(widget, type, data) : {};
  const inMenu = type?.options.filter((o) => !o.inWidget) ?? [];
  const onKeyDown = (e: KeyboardEvent) => {
    const arrow = ARROWS[e.key];
    if (!arrow) return;
    e.preventDefault();
    onNudge(arrow[e.shiftKey ? 1 : 0]);
  };
  return (
    <article className="widget" data-widget={widget.type}>
      <div className="widget-bar">
        <button
          type="button" className="grip" aria-label={`Move ${name}`} onKeyDown={onKeyDown}
          title="Drag to move. With the keyboard: arrow keys move, Shift and arrow keys resize."
        >
          <Dots />
        </button>
        <h2>{name}</h2>
        <span className="no-drag">
          <Popover label="⋮" name={`${name} options`} buttonClass="icon">
            {inMenu.map((option) => (
              <label key={option.key} className="field">
                {option.label}
                <select value={settings[option.key]} onChange={(e) => onSetting(option.key, e.target.value)}>
                  {choicesOf(option, data).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </label>
            ))}
            <Stepper label="Width" value={position.w} min={position.minW} max={position.maxW} onStep={(w) => onNudge({ w })} />
            <Stepper label="Height" value={position.h} min={position.minH} max={position.maxH} onStep={(h) => onNudge({ h })} />
            <button type="button" aria-label={`Remove ${name}`} onClick={onRemove}>Remove widget</button>
          </Popover>
        </span>
      </div>
      <div className="widget-body">
        {type
          ? <CrashGuard><type.View data={data} settings={settings} actions={actions} onSetting={onSetting} /></CrashGuard>
          : <p className="detail">This version of the extension does not have this widget.</p>}
      </div>
      {resizing && (
        <output className="size">
          {resizing.w}×{resizing.h}
          <small>{resizing.minW}×{resizing.minH} to {resizing.maxW}×{resizing.maxH}</small>
        </output>
      )}
    </article>
  );
}

function Stepper({ label, value, min, max, onStep }: { label: string; value: number; min: number; max: number; onStep(by: number): void }) {
  return (
    <div className="field">
      {label}
      <span className="stepper">
        <button type="button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onStep(-1)}>−</button>
        <output>{value}</output>
        <button type="button" aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onStep(1)}>+</button>
      </span>
    </div>
  );
}

const Dots = () => (
  <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">
    {[2, 8, 14].flatMap((y) => [2, 8].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
  </svg>
);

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
