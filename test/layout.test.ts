import { describe, expect, test } from 'vitest';
import { addWidget, applyGrid, cleanLayout, defaultLayout, removeWidget, setSetting, settingsFor } from '../src/app/layout';
import type { Layout, PlacedWidget } from '../src/personal-store';
import { WIDGETS } from '../src/widgets';
import type { WidgetType } from '../src/widgets/types';

const type: WidgetType = {
  type: 'demo', name: 'Demo', size: { w: 4, h: 4, minW: 2, minH: 3, maxW: 6, maxH: 8 }, View: () => null,
  options: [{ key: 'show', label: 'Show', default: 'all', choices: [{ value: 'all', label: 'All' }, { value: 'open', label: 'Open' }] }],
};
const data = { canvas: null, personal: { tasks: [], marks: [], notes: [], layouts: [] }, now: new Date() };
const widget = (over: Partial<PlacedWidget> = {}): PlacedWidget => ({ id: 'a', type: 'demo', x: 0, y: 0, w: 4, h: 4, settings: {}, ...over });
const layout = (...widgets: PlacedWidget[]): Layout => ({ id: 'main', widgets });
const clean = (...widgets: unknown[]) => cleanLayout({ id: 'main', widgets }, [type]).widgets;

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

test('removeWidget removes only that widget', () => {
  expect(removeWidget(layout(widget(), widget({ id: 'b' })), 'a').widgets.map((w) => w.id)).toEqual(['b']);
});
test('applyGrid takes positions and keeps settings', () => {
  const before = layout(widget({ settings: { show: 'open' } }), widget({ id: 'b', x: 4 }));
  expect(applyGrid(before, [{ i: 'a', x: 1, y: 2, w: 3, h: 5 }]).widgets).toEqual([
    widget({ x: 1, y: 2, w: 3, h: 5, settings: { show: 'open' } }), widget({ id: 'b', x: 4 }),
  ]);
});
test('settings fall back to the default when missing or no longer offered', () => {
  const set = setSetting(layout(widget(), widget({ id: 'b' })), 'a', 'show', 'open').widgets;
  expect(set.map((w) => settingsFor(w, type, data))).toEqual([{ show: 'open' }, { show: 'all' }]);
  expect(settingsFor(widget({ settings: { show: 'gone' } }), type, data)).toEqual({ show: 'all' });
});
