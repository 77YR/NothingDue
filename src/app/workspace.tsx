import { Component, useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { GridLayout, useContainerWidth } from 'react-grid-layout';
import type { Box, Layout, PlacedWidget } from '../personal-store';
import { WIDGETS } from '../widgets';
import { ConfirmButton } from '../widgets/confirm-button';
import type { Actions, WidgetType, WorkspaceData } from '../widgets/types';
import { useWorkspaceData } from './data';
import {
  addWidget, arrange, cleanLayout, colsFor, defaultLayout, GAP, MAIN, nudge, removeWidget, ROW, setSetting, settingsFor,
  withArrangement, type Position,
} from './layout';
import { Popover } from './popover';
import { useTheme } from './theme';
import { WidgetFields } from './widget-fields';

export function App() {
  const { loaded, error, actions } = useWorkspaceData();
  const now = useNow();
  useTheme();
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
        <a id="settings" className="button" href="settings.html">Settings</a>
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
      style={{ '--step': `${step}px`, '--gap': `${GAP}px`, '--row': `${ROW}px` } as CSSProperties}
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
          {type?.menuOnSettingsPage ? (
            <a className="button icon" href={`settings.html#${encodeURIComponent(widget.id)}`} aria-label={`${name} settings`} title={`${name} settings`}>⋮</a>
          ) : <Popover label="⋮" name={`${name} options`} buttonClass="icon">
            <WidgetFields
              widget={widget} type={type} data={data} position={position}
              onNudge={onNudge} onRemove={onRemove} onSetting={onSetting}
            />
          </Popover>}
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
