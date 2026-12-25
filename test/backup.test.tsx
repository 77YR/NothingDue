// @vitest-environment jsdom
import { act } from 'react';
import { expect, test, vi } from 'vitest';
import { makeBackup, MAX_BYTES, readBackup } from '../src/backup';
import { KEY_PATHS, type PersonalData } from '../src/personal-store';
import { click, main, openSettings, personal, savePersonal, until } from './app';

const AT = '2026-12-01T10:00:00.000Z';
const subtasks = [{ id: 's', title: 'Step', done: true }];
const plan = { targetAt: AT, estimate: 30, notes: 'Soon', day: '2026-12-02' };
const box = { x: 0, y: 1, w: 4, h: 3 };
const item = { id: 'k', title: 'Reading', courseKey: 'o|7|1' };

/** Every store, with every optional field. `Required` makes a new field a type error here. */
const full: { [S in keyof PersonalData]: Required<PersonalData[S][number]>[] } = {
  tasks: [{ id: 't', title: 'Task', dueAt: AT, priority: 'high', done: false, subtasks, createdAt: AT, courseKey: 'o|7|1', plan }],
  marks: [{ key: 'm', done: true, priority: 'low', subtasks, plan }],
  notes: [{ id: 'n', text: 'Note\ntext', updatedAt: AT, courseKey: 'o|7|1' }],
  layouts: [{ id: 'main', grid: 3, widgets: [{ id: 'w', type: 'notes', ...box, settings: { course: 'all' } }], narrow: { 6: { w: box }, 1: { w: box } } }],
  grading: [{ key: 'g', weights: [{ name: 'Exams', weight: 60, dropLowest: null }], cutoffs: [{ letter: 'A', from: 93, points: 4 }], credits: 3, inGpa: true }],
  profile: [{ id: 'me', priorGpa: 3.5, priorCredits: 30 }],
  coursePrefs: [{ key: 'o|7|1', nickname: 'Baskets', hidden: true, color: 7, info: 'Room 4' }],
  links: [{ id: 'l', title: 'Loom', url: 'https://loom.example/', courseKey: null, createdAt: AT }],
  timer: [{ id: 'timer', focusMinutes: 25, breakMinutes: 5, run: null }],
  sessions: [{ id: 'f', item, startedAt: AT, minutes: 25 }],
  seen: [{ id: 'changes', at: AT }],
};
const stores = Object.keys(KEY_PATHS) as (keyof PersonalData)[];
const empty = () => Object.fromEntries(stores.map((s) => [s, []])) as unknown as PersonalData;
const file = (more: object) => JSON.stringify({ app: 'canvas-done-better', format: 1, ...more });
const read = (text: string) => {
  const result = readBackup(text);
  if (!result.ok) throw new Error(result.reason);
  return result;
};
const reason = (text: string) => {
  const result = readBackup(text);
  return result.ok ? '' : result.reason;
};

test('every store and optional field comes back the same', () => {
  expect(Object.keys(full).sort()).toEqual([...stores].sort());
  for (const store of stores) expect(full[store], store).not.toHaveLength(0);
  const text = makeBackup(full, new Date(AT));
  expect(JSON.parse(text)).toMatchObject({ app: 'canvas-done-better', format: 1, exportedAt: AT });
  const result = read(text);
  expect(result.data).toEqual(full);
  expect(result.counts.skipped).toBe(0);
});
test('leaves a running timer behind', () => {
  const run = { id: 'r', kind: 'focus' as const, item, startedAt: AT, endsAt: AT, leftMs: null, minutes: 25 };
  const text = makeBackup({ ...empty(), timer: [{ id: 'timer', focusMinutes: 50, breakMinutes: 10, run }] }, new Date(AT));
  expect(text).not.toContain('"r"');
  expect(read(text).data.timer).toEqual([{ id: 'timer', focusMinutes: 50, breakMinutes: 10, run: null }]);
});
test('refuses files that are not backups it can read', () => {
  const good = makeBackup(full, new Date(AT));
  expect(reason('not json')).toContain('could not be read');
  expect(reason(good.slice(0, good.length / 2))).toContain('cut off');
  expect(reason('[1]')).toContain('not a Canvas Done Better backup');
  expect(reason(JSON.stringify({ app: 'other', format: 1 }))).toContain('not a Canvas Done Better backup');
  expect(reason(file({ format: 2 }))).toContain('newer version');
  expect(reason(file({ format: '1' }))).toContain('which format');
  expect(reason(' '.repeat(MAX_BYTES + 1))).toContain('20 MB');
});
test('missing stores are fine', () => {
  expect(read(file({ notes: full.notes })).data).toEqual({ ...empty(), notes: full.notes });
});
test('drops extra fields and skips records with wrong types', () => {
  const task = full.tasks[0]!;
  const result = read(file({
    tasks: [
      { ...task, extra: 1 }, null, 5, { ...task, id: 7 }, { ...task, done: 'yes' }, { ...task, priority: 'urgent' },
      { ...task, dueAt: 'soon' }, { ...task, subtasks: [{}] }, { ...task, plan: { estimate: '30' } },
    ],
    notes: 'none',
    coursePrefs: [{ ...full.coursePrefs[0]!, color: 1.5 }],
    profile: [{ id: 'you', priorGpa: null, priorCredits: null }],
  }));
  expect(result.data.tasks).toEqual([task]);
  expect(result.counts).toMatchObject({ tasks: 1, notes: 0, skipped: 11 });
});
test('keeps prototype tricks and unsafe links out', () => {
  const text = `{"app":"canvas-done-better","format":1,
    "__proto__":{"polluted":1},
    "notes":[{"id":"n","text":"x","updatedAt":"${AT}","__proto__":{"polluted":1}}],
    "layouts":[{"id":"main","widgets":[{"id":"w","type":"notes","x":0,"y":0,"w":4,"h":4,"settings":{"__proto__":{"polluted":1},"constructor":"x","course":"all","n":5}}, {"id":"bad"}],
      "narrow":{"1":{"__proto__":{"x":1},"w":{"x":0,"y":0,"w":1,"h":1,"then":2}}}}],
    "links":[{"id":"a","title":"t","url":"javascript:alert(1)","courseKey":null,"createdAt":"${AT}"},
      {"id":"b","title":"t","url":"data:text/html,x","courseKey":null,"createdAt":"${AT}"}]}`;
  const { data, counts } = read(text);
  expect(data.links).toEqual([]);
  expect(counts.skipped).toBe(2);
  expect(Object.keys(data.notes[0]!)).toEqual(['id', 'text', 'updatedAt']);
  expect(data.layouts[0]!.widgets).toHaveLength(1);
  expect(Object.keys(data.layouts[0]!.widgets[0]!.settings)).toEqual(['course']);
  expect(data.layouts[0]!.narrow).toEqual({ 1: { w: { x: 0, y: 0, w: 1, h: 1 } } });
  expect(({} as Record<string, unknown>).polluted).toBeUndefined();
});

const choose = (text: string) => act(async () => {
  const input = main.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(input, 'files', { configurable: true, value: [new File([text], 'b.json')] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
});

test('shows what is in a file, and loading it twice makes no duplicates and deletes nothing', async () => {
  await savePersonal('notes', { id: 'mine', text: 'Stays', updatedAt: AT });
  await openSettings();
  const text = makeBackup({ ...full, links: [...full.links, { ...full.links[0]!, id: 'x', url: 'javascript:1()' }] }, new Date(AT));
  for (let time = 0; time < 2; time++) {
    await choose(text);
    await until(() => expect(main.textContent).toContain('1 task, 1 assignment mark, 1 note, 1 link'));
    expect(main.textContent).toContain('1 skipped');
    expect(main.textContent).toContain('Your workspace layout is replaced');
    await click('Load backup');
    await click('Click again to load');
    expect(main.textContent).toContain('Backup loaded');
  }
  await until(async () => expect((await personal()).seen).toHaveLength(1));
  const after = await personal();
  expect(after.notes.map((n) => n.id).sort()).toEqual(['mine', 'n']);
  for (const store of stores.filter((s) => s !== 'notes')) expect(after[store], store).toHaveLength(1);
});
test('says why a file cannot be loaded', async () => {
  await openSettings();
  await choose('{');
  await until(() => expect(main.querySelector('[role=alert]')!.textContent).toContain('could not be read'));
});
test('saves a dated file and releases its address', async () => {
  await openSettings();
  const create = vi.fn((_: Blob) => 'blob:backup');
  const revoke = vi.fn();
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
  let name = '';
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
  const timeout = vi.spyOn(globalThis, 'setTimeout');
  await click('Save a backup file');
  expect(revoke).not.toHaveBeenCalled(); // The download may still be reading it.
  (timeout.mock.calls.find(([, ms]) => ms === 60_000)![0] as () => void)();
  expect(name).toMatch(/^canvas-done-better-backup-\d{4}-\d{2}-\d{2}\.json$/);
  expect(create).toHaveBeenCalledOnce();
  expect(revoke).toHaveBeenCalledWith('blob:backup');
});
