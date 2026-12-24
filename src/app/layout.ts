import { moveElement, verticalCompactor } from 'react-grid-layout/core';
import type { Layout, PlacedWidget } from '../personal-store';
import type { Choice, WidgetOption, WidgetType, WorkspaceData } from '../widgets/types';

export const COLS = 12;
export const MAIN = 'main';

type Box = Pick<PlacedWidget, 'x' | 'y' | 'w' | 'h'>;
export type Position = Box & { i: string };

export const defaultLayout = (): Layout => ({
  id: MAIN,
  widgets: [
    { id: 'todo', type: 'todo', x: 0, y: 0, w: 5, h: 13, settings: {} },
    { id: 'assignments', type: 'assignments', x: 5, y: 0, w: 4, h: 13, settings: {} },
    { id: 'courses', type: 'courses', x: 9, y: 0, w: 3, h: 13, settings: {} },
    { id: 'calendar', type: 'calendar', x: 0, y: 13, w: 7, h: 14, settings: {} },
    { id: 'notes', type: 'notes', x: 7, y: 13, w: 5, h: 14, settings: {} },
    { id: 'grades', type: 'grades', x: 0, y: 27, w: 6, h: 12, settings: {} },
  ],
});

/**
 * Makes a saved layout safe to show. Malformed widgets are dropped and sizes are limited. A widget of an unknown type
 * is kept, because a newer version of the extension may have saved it.
 */
export function cleanLayout(saved: unknown, types: WidgetType[]): Layout {
  const list = (saved as Partial<Layout> | undefined)?.widgets;
  if (!Array.isArray(list)) return defaultLayout();
  const seen = new Set<string>();
  const widgets: PlacedWidget[] = [];
  for (const item of list as unknown[]) {
    const { id, type, x, y, w, h, settings } = (item ?? {}) as Partial<PlacedWidget>;
    if (typeof id !== 'string' || typeof type !== 'string' || seen.has(id)) continue;
    if (![x, y, w, h].every(Number.isFinite)) continue;
    seen.add(id);
    const size = types.find((t) => t.type === type)?.size;
    const width = clamp(w!, size?.minW ?? 1, size?.maxW ?? COLS);
    widgets.push({
      id, type,
      x: clamp(x!, 0, COLS - width),
      y: clamp(y!, 0, 10_000),
      w: width,
      h: clamp(h!, size?.minH ?? 1, size?.maxH ?? 100),
      settings: typeof settings === 'object' && settings !== null ? settings : {},
    });
  }
  return { id: MAIN, widgets };
}

/** Adds the widget at its default size in the first place it fits. */
export function addWidget(layout: Layout, { type, size }: WidgetType, id: string): Layout {
  const { w, h } = size;
  const free = (box: Box) => !layout.widgets.some((other) => overlaps(box, other));
  for (let y = 0; ; y++) {
    for (let x = 0; x <= COLS - w; x++) {
      if (free({ x, y, w, h })) return { ...layout, widgets: [...layout.widgets, { id, type, x, y, w, h, settings: {} }] };
    }
  }
}

export const removeWidget = (layout: Layout, id: string): Layout => ({
  ...layout,
  widgets: layout.widgets.filter((w) => w.id !== id),
});

/** Takes over the positions the grid reports after a move or resize. */
export function applyGrid(layout: Layout, positions: readonly Position[]): Layout {
  const byId = new Map(positions.map((p) => [p.i, p]));
  return {
    ...layout,
    widgets: layout.widgets.map((widget) => {
      const p = byId.get(widget.id);
      return p ? { ...widget, x: p.x, y: p.y, w: p.w, h: p.h } : widget;
    }),
  };
}

/** Moves or resizes a widget by one step, for keyboard use. Other widgets make room as they do when dragging. */
export function nudge(layout: Layout, id: string, by: Partial<Box>, type: WidgetType | undefined): Layout {
  const start = layout.widgets.find((w) => w.id === id);
  if (!start) return layout;
  const toItems = () => layout.widgets.map(({ id: i, x, y, w, h }) => ({ i, x, y, w, h }));
  const settle = (items: Position[]) => applyGrid(layout, verticalCompactor.compact(items, COLS));
  const before = settle(toItems());

  if (by.w || by.h) {
    const { minW = 1, maxW = COLS, minH = 1, maxH = 100 } = type?.size ?? {};
    return settle(toItems().map((item) => (item.i !== id ? item : {
      ...item,
      w: clamp(item.w + (by.w ?? 0), minW, Math.min(maxW, COLS - item.x)),
      h: clamp(item.h + (by.h ?? 0), minH, maxH),
    })));
  }
  // One row up or down often changes nothing, because widgets close the gap again. Go on until something moves.
  const from = before.widgets.find((w) => w.id === id)!;
  const reach = by.y ? 100 : 1;
  for (let step = 1; step <= reach; step++) {
    const x = clamp(from.x + (by.x ?? 0), 0, COLS - from.w);
    const y = Math.max(0, from.y + (by.y ?? 0) * step);
    const items = before.widgets.map(({ id: i, x: ix, y: iy, w, h }) => ({ i, x: ix, y: iy, w, h }));
    const next = settle(moveElement(items, items.find((i) => i.i === id)!, x, y, true, false, 'vertical', COLS));
    const moved = next.widgets.find((w) => w.id === id)!;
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

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
