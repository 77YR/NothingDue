import { describe, expect, test } from 'vitest';
import {
  addWidget, arrange, cleanLayout, colsFor, defaultLayout, nudge, removeWidget, setSetting, settingsFor, withArrangement, type Position,
} from '../src/app/layout';
import type { Layout, PlacedWidget } from '../src/personal-store';
import { WIDGETS } from '../src/widgets';
import type { WidgetType } from '../src/widgets/types';

const type: WidgetType = {
  type: 'demo', name: 'Demo', description: '', size: { w: 4, h: 4, minW: 2, minH: 3, maxW: 6, maxH: 8 }, View: () => null,
  options: [{ key: 'show', label: 'Show', default: 'all', choices: [{ value: 'all', label: 'All' }, { value: 'open', label: 'Open' }] }],
};
const personal = { tasks: [], marks: [], notes: [], layouts: [], grading: [], profile: [], coursePrefs: [], links: [], timer: [], sessions: [], seen: [] };
const data = { canvas: null, allCanvas: null, personal, now: new Date() };
const widget = (over: Partial<PlacedWidget> = {}): PlacedWidget => ({ id: 'a', type: 'demo', x: 0, y: 0, w: 4, h: 4, settings: {}, ...over });
const layout = (...widgets: PlacedWidget[]): Layout => ({ id: 'main', grid: 3, widgets });
const clean = (...widgets: unknown[]) => cleanLayout({ id: 'main', grid: 3, widgets }, [type]).widgets;

describe('cleanLayout', () => {
  test('uses the default layout when nothing usable is saved', () => {
    expect(cleanLayout(undefined, WIDGETS)).toEqual(defaultLayout());
    expect(cleanLayout({ id: 'main', widgets: 'x' }, WIDGETS)).toEqual(defaultLayout());
  });
  test('the default layout is itself valid', () => {
    expect(cleanLayout(defaultLayout(), WIDGETS)).toEqual(defaultLayout());
  });
  test('keeps a layout the student emptied', () => {
    expect(clean()).toEqual([]);
  });
  test('drops malformed and repeated widgets, keeps the rest', () => {
    expect(clean(null, 5, { id: 'b' }, widget({ id: 'c', x: NaN }), widget(), widget({ x: 5 }))).toEqual([widget()]);
  });
  test('limits size and position', () => {
    expect(clean(widget({ x: 11, y: -3, w: 40, h: 1 }))).toEqual([widget({ x: 6, y: 0, w: 6, h: 3 })]);
  });
  test('keeps a widget of an unknown type', () => {
    const later = widget({ type: 'later', w: 9 });
    expect(clean(later)).toEqual([later]);
  });
  test('replaces broken settings', () => {
    expect(clean(widget({ settings: null as never }))).toEqual([widget()]);
  });
});

describe('addWidget', () => {
  test('uses the first gap that fits', () => {
    const next = addWidget(layout(widget({ w: 6 }), widget({ id: 'b', x: 10, w: 2 })), type, 'n').widgets;
    expect(next.at(-1)).toEqual(widget({ id: 'n', x: 6 }));
  });
  test('goes below when the row is full', () => {
    const next = addWidget(layout(widget({ w: 10 })), type, 'n').widgets;
    expect(next.at(-1)).toEqual(widget({ id: 'n', y: 4 }));
  });
});

const box = (list: Position[], id: string) => { const { x, y, w, h } = list.find((v) => v.i === id)!; return [x, y, w, h]; };
const overlap = (list: Position[]) => list.some((a, i) => list.slice(i + 1).some((b) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));

describe('arrange', () => {
  test('column counts by window width', () => {
    expect([400, 479, 480, 959, 960, 2500].map(colsFor)).toEqual([1, 1, 6, 6, 12, 12]);
  });
  test('fewer columns keep reading order, fit every widget and leave the wide layout alone', () => {
    const wide = defaultLayout();
    for (const cols of [6, 1] as const) {
      const list = arrange(wide, cols, WIDGETS);
      expect(list).toHaveLength(8);
      expect(overlap(list)).toBe(false);
      expect(list.every((p) => p.x + p.w <= cols && p.w >= p.minW)).toBe(true);
    }
    expect(arrange(wide, 1, WIDGETS).sort((a, b) => a.y - b.y).map((p) => p.i)).toEqual(wide.widgets.map((w) => w.id));
  });
  test('a narrow arrangement is kept on its own, and a widget added later gets a place', () => {
    const wide = layout(widget(), widget({ id: 'b', x: 4 }));
    const narrow = withArrangement(wide, 6, nudge(arrange(wide, 6, [type]), 'a', { h: 1 }, 6));
    expect(narrow.widgets).toEqual(wide.widgets);
    const later = arrange(cleanLayout(addWidget(narrow, type, 'n'), [type]), 6, [type]);
    expect(box(later, 'a')).toEqual([0, 0, 4, 5]);
    expect(later).toHaveLength(3);
    expect(overlap(later)).toBe(false);
  });
  test('broken narrow places are ignored', () => {
    const saved = { ...layout(widget()), narrow: { 6: { a: { x: 'no' }, gone: { x: 0, y: 0, w: 1, h: 1 } }, 1: null } };
    expect(cleanLayout(saved, [type])).toEqual(layout(widget()));
  });
});

test('a layout saved with the first, smaller rows keeps its columns and about its height', () => {
  const old = { id: 'main', widgets: [
    { id: 'todo', type: 'todo', x: 0, y: 0, w: 5, h: 13, settings: { a: 'b' } },
    { id: 'calendar', type: 'calendar', x: 0, y: 13, w: 7, h: 14, settings: {} },
  ] };
  const next = cleanLayout(old, WIDGETS);
  expect(next.widgets).toEqual([
    { id: 'todo', type: 'todo', x: 0, y: 0, w: 5, h: 5, settings: { a: 'b' } },
    { id: 'calendar', type: 'calendar', x: 0, y: 5, w: 7, h: 6, settings: {} },
    { id: 'grades', type: 'grades', x: 5, y: 0, w: 4, h: 4, settings: {} },
  ]);
  expect(cleanLayout(next, WIDGETS)).toEqual(next);
});

test('a layout saved with taller rows looks the same, and gets Grades once', () => {
  const courses = { id: 'c', type: 'courses', x: 0, y: 0, w: 8, h: 2, settings: {} };
  const old = { id: 'main', grid: 2, widgets: [courses], narrow: { 6: { c: { x: 0, y: 1, w: 6, h: 1 } } } };
  const next = cleanLayout(old, WIDGETS);
  expect(next.widgets).toEqual([{ ...courses, h: 4 }, { id: 'grades', type: 'grades', x: 8, y: 0, w: 4, h: 4, settings: {} }]);
  expect(next.narrow).toEqual({ 6: { c: { x: 0, y: 2, w: 6, h: 2 } } });
  const without = removeWidget(next, 'grades');
  expect(cleanLayout(without, WIDGETS)).toEqual(without);
});

describe('nudge', () => {
  const at = (...widgets: PlacedWidget[]) => arrange(layout(...widgets), 12, [type]);
  const two = at(widget(), widget({ id: 'b', x: 4 }));
  test('moves one column', () => {
    expect(box(nudge(two, 'b', { x: 1 }, 12), 'b')).toEqual([5, 0, 4, 4]);
  });
  test('stays inside the grid', () => {
    for (const by of [{ x: -1 }, { y: -1 }]) expect(box(nudge(two, 'a', by, 12), 'a')).toEqual([0, 0, 4, 4]);
  });
  test('moves below and back above a neighbor', () => {
    const down = nudge(at(widget(), widget({ id: 'b', y: 4 })), 'a', { y: 1 }, 12);
    expect([box(down, 'b')[1], box(down, 'a')[1]]).toEqual([0, 4]);
    const up = nudge(down, 'a', { y: -1 }, 12);
    expect([box(up, 'a')[1], box(up, 'b')[1]]).toEqual([0, 4]);
  });
  test('resizes within the limits, and others make room', () => {
    const wider = nudge(two, 'a', { w: 1 }, 12);
    expect(box(wider, 'a')).toEqual([0, 0, 5, 4]);
    expect(overlap(wider)).toBe(false);
    expect(box(nudge(at(widget({ w: 6, h: 3 })), 'a', { w: 1 }, 12), 'a')).toEqual([0, 0, 6, 3]);
    expect(box(nudge(at(widget({ h: 3 })), 'a', { h: -1 }, 12), 'a')).toEqual([0, 0, 4, 3]);
  });
  test('never overlaps, whatever is pressed', () => {
    let list = at(widget(), widget({ id: 'b', x: 4 }), widget({ id: 'c', y: 4, w: 6 }));
    for (const by of [{ x: 1 }, { y: 1 }, { w: 1 }, { h: 1 }, { x: -1 }, { y: 1 }, { h: -1 }, { y: -1 }]) {
      list = nudge(list, 'a', by, 12);
      expect(overlap(list)).toBe(false);
    }
  });
});

test('removeWidget removes only that widget', () => {
  expect(removeWidget(layout(widget(), widget({ id: 'b' })), 'a').widgets.map((w) => w.id)).toEqual(['b']);
});
test('withArrangement takes positions and keeps settings', () => {
  const before = layout(widget({ settings: { show: 'open' } }), widget({ id: 'b', x: 4 }));
  expect(withArrangement(before, 12, [{ i: 'a', x: 1, y: 2, w: 3, h: 5 }]).widgets).toEqual([
    widget({ x: 1, y: 2, w: 3, h: 5, settings: { show: 'open' } }), widget({ id: 'b', x: 4 }),
  ]);
});
test('settings fall back to the default when missing or no longer offered', () => {
  const set = setSetting(layout(widget(), widget({ id: 'b' })), 'a', 'show', 'open').widgets;
  expect(set.map((w) => settingsFor(w, type, data))).toEqual([{ show: 'open' }, { show: 'all' }]);
  expect(settingsFor(widget({ settings: { show: 'gone' } }), type, data)).toEqual({ show: 'all' });
});
