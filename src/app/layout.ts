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
