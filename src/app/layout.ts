import { moveElement, verticalCompactor } from 'react-grid-layout/core';
import type { Box, Layout, PlacedWidget } from '../personal-store';
import type { Choice, WidgetOption, WidgetType, WorkspaceData } from '../widgets/types';

export const MAIN = 'main';
/** Pixels. In a window of about 1300 pixels a cell is then about square. */
export const ROW = 86;
export const GAP = 20;

/** How many columns fit. The layout is saved for 12. Fewer columns start from it and can be arranged on their own. */
export type Cols = 12 | 6 | 1;
export const colsFor = (width: number): Cols => (width < 480 ? 1 : width < 960 ? 6 : 12);

/** A widget's place and limits, in the form the grid library uses. */
export interface Position extends Box {
  i: string;
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
}

export const defaultLayout = (): Layout => ({
  id: MAIN,
  grid: 3,
  widgets: [
    { id: 'today', type: 'today', x: 0, y: 0, w: 7, h: 4, settings: {} },
    { id: 'changes', type: 'changes', x: 7, y: 0, w: 5, h: 4, settings: {} },
    { id: 'calendar', type: 'calendar', x: 0, y: 4, w: 8, h: 4, settings: {} },
    { id: 'notes', type: 'notes', x: 8, y: 4, w: 4, h: 4, settings: {} },
    { id: 'todo', type: 'todo', x: 0, y: 8, w: 6, h: 4, settings: {} },
    { id: 'assignments', type: 'assignments', x: 6, y: 8, w: 6, h: 4, settings: {} },
    { id: 'courses', type: 'courses', x: 0, y: 12, w: 8, h: 4, settings: {} },
    { id: 'grades', type: 'grades', x: 8, y: 12, w: 4, h: 4, settings: {} },
  ],
});

/** Pixels from one row to the next in earlier versions of the grid. */
const oldStep = (grid: unknown) => (grid === 3 ? ROW + GAP : grid === 2 ? 212 : 44);

/**
 * Makes a saved layout safe to show. Malformed widgets are dropped and sizes are limited. A widget of an unknown type
 * is kept, because a newer version of the extension may have saved it.
 */
export function cleanLayout(saved: unknown, types: WidgetType[]): Layout {
  const { widgets: list, grid, narrow } = (saved ?? {}) as Partial<Layout>;
  if (!Array.isArray(list)) return defaultLayout();
  const scale = oldStep(grid) / (ROW + GAP);
  const inRows = ({ x, y, w, h }: Box): Box => ({ x, y: y * scale, w, h: h * scale });
  const seen = new Set<string>();
  const widgets: PlacedWidget[] = [];
  for (const item of list as unknown[]) {
    const { id, type, settings, ...box } = (item ?? {}) as PlacedWidget;
    if (typeof id !== 'string' || typeof type !== 'string' || seen.has(id) || !isBox(box)) continue;
    seen.add(id);
    const limits = limitsOf(types.find((t) => t.type === type), 12);
    widgets.push({ id, type, ...fit(inRows(box), limits, 12), settings: typeof settings === 'object' && settings !== null ? settings : {} });
  }
  // Grades came after the first layouts were saved, so those get it once.
  const grades = types.find((t) => t.type === 'grades');
  if (grid !== 3 && grades && !seen.has('grades') && !widgets.some((w) => w.type === 'grades')) {
    widgets.push(...addWidget({ id: MAIN, widgets }, grades, 'grades').widgets.slice(-1));
  }
  const layout: Layout = { id: MAIN, grid: 3, widgets };
  for (const cols of [6, 1] as const) {
    const boxes = Object.entries(narrow?.[cols] ?? {}).filter(([id, box]) => seen.has(id) && isBox(box));
    if (boxes.length > 0) layout.narrow = { ...layout.narrow, [cols]: Object.fromEntries(boxes.map(([id, box]) => [id, inRows(box)])) };
  }
  // Limits and older layouts can leave widgets on top of each other.
  return withArrangement(layout, 12, arrange(layout, 12, types));
}

/** Where every widget goes at this number of columns. Widgets never overlap and leave no gaps above them. */
export function arrange(layout: Layout, cols: Cols, types: WidgetType[]): Position[] {
  const limits = (w: PlacedWidget) => limitsOf(types.find((t) => t.type === w.type), cols);
  if (cols === 12) return settle(layout.widgets.map((w) => ({ i: w.id, ...fit(w, limits(w), cols), ...limits(w) })), cols);
  const own = layout.narrow?.[cols] ?? {};
  const placed: Position[] = [];
  const inOrder = [...layout.widgets].sort((a, b) => a.y - b.y || a.x - b.x);
  for (const w of inOrder) if (own[w.id]) placed.push({ i: w.id, ...fit(own[w.id]!, limits(w), cols), ...limits(w) });
  for (const w of inOrder) {
    if (own[w.id]) continue;
    const { w: width, h } = fit(w, limits(w), cols);
    placed.push({ i: w.id, ...firstFree(placed, width, h, cols), ...limits(w) });
  }
  return settle(placed, cols);
}

/** Saves the places shown at this number of columns, leaving the other arrangements alone. */
export function withArrangement(layout: Layout, cols: Cols, positions: readonly (Box & { i: string })[]): Layout {
  const boxes = Object.fromEntries(positions.map(({ i, x, y, w, h }) => [i, { x, y, w, h }]));
  if (cols !== 12) return { ...layout, narrow: { ...layout.narrow, [cols]: boxes } };
  return { ...layout, widgets: layout.widgets.map((w) => ({ ...w, ...boxes[w.id] })) };
}

/** Adds the widget at its default size in the first place it fits. */
export function addWidget(layout: Layout, { type, size }: WidgetType, id: string): Layout {
  return { ...layout, widgets: [...layout.widgets, { id, type, ...firstFree(layout.widgets, size.w, size.h, 12), settings: {} }] };
}

export const removeWidget = (layout: Layout, id: string): Layout => ({
  ...layout,
  widgets: layout.widgets.filter((w) => w.id !== id),
});

/** Moves or resizes a widget by one step, without dragging. Other widgets make room as they do when dragging. */
export function nudge(positions: Position[], id: string, by: Partial<Box>, cols: Cols): Position[] {
  const before = settle(positions, cols);
  const from = before.find((p) => p.i === id);
  if (!from) return before;
  if (by.w || by.h) {
    return settle(before.map((p) => (p.i !== id ? p : { ...p, ...fit({ ...p, w: p.w + (by.w ?? 0), h: p.h + (by.h ?? 0) }, p, cols) })), cols);
  }
  // One row up or down often changes nothing, because widgets close the gap again. Go on until something moves.
  const reach = by.y ? 100 : 1;
  for (let step = 1; step <= reach; step++) {
    const x = clamp(from.x + (by.x ?? 0), 0, cols - from.w);
    const y = Math.max(0, from.y + (by.y ?? 0) * step);
    const items = before.map((p) => ({ ...p }));
    const next = settle(moveElement(items, items.find((p) => p.i === id)!, x, y, true, false, 'vertical', cols) as Position[], cols);
    const moved = next.find((p) => p.i === id)!;
    if (moved.x !== from.x || moved.y !== from.y) return next;
  }
  return before;
}

export const setSetting = (layout: Layout, id: string, key: string, value: string): Layout => ({
  ...layout,
  widgets: layout.widgets.map((w) => (w.id === id ? { ...w, settings: { ...w.settings, [key]: value } } : w)),
});

export const choicesOf = ({ choices }: WidgetOption, data: WorkspaceData): Choice[] =>
  typeof choices === 'function' ? choices(data) : choices;

/** The widget's saved settings, with the default for anything missing or no longer offered. */
export function settingsFor(widget: PlacedWidget, type: WidgetType, data: WorkspaceData): Record<string, string> {
  return Object.fromEntries(type.options.map((o) => {
    const saved = widget.settings[o.key];
    return [o.key, choicesOf(o, data).some((c) => c.value === saved) ? saved! : o.default];
  }));
}

type Limits = Pick<Position, 'minW' | 'minH' | 'maxW' | 'maxH'>;

function limitsOf(type: WidgetType | undefined, cols: Cols): Limits {
  const { minW, minH, maxW, maxH } = type?.size ?? { minW: 1, minH: 1, maxW: 12, maxH: 8 };
  return { minW: Math.min(minW, cols), minH, maxW: Math.min(maxW, cols), maxH };
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

/** Keeps a box within its limits and the grid. One that would stick out on the right moves left. */
function fit({ x, y, w, h }: Box, { minW, minH, maxW, maxH }: Limits, cols: number): Box {
  const width = clamp(w, minW, maxW);
  return { x: clamp(x, 0, cols - width), y: clamp(y, 0, 10_000), w: width, h: clamp(h, minH, maxH) };
}

const isBox = (v: unknown): v is Box =>
  typeof v === 'object' && v !== null && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite((v as Record<string, unknown>)[k]));

const settle = (positions: Position[], cols: number) => verticalCompactor.compact(positions, cols) as Position[];

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function firstFree(taken: readonly Box[], w: number, h: number, cols: number): Box {
  for (let y = 0; ; y++) {
    for (let x = 0; x <= cols - w; x++) {
      if (!taken.some((other) => overlaps({ x, y, w, h }, other))) return { x, y, w, h };
    }
  }
}
