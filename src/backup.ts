import { COUNT } from './colors';
import {
  KEY_PATHS, type Box, type FocusItem, type Layout, type PersonalData, type PersonalStore, type Plan, type PlacedWidget, type Priority, type Subtask,
} from './personal-store';
import { safeUrl } from './urls';

/**
 * The student's own records as a file, and back. A file is untrusted: every record is built again from the fields
 * known here, so nothing else in it can get into the database.
 */
/** The app's first name. It stays, so that backups work in both directions between versions. */
const APP = 'canvas-done-better';
const FORMAT = 1;
export const MAX_BYTES = 20 * 1024 * 1024;
export const TOO_BIG = 'This file is larger than 20 MB, which is more than a backup can be.';

const STORES = Object.keys(KEY_PATHS) as PersonalStore[];

export function makeBackup(personal: PersonalData, now: Date): string {
  const stores = Object.fromEntries(STORES.map((name) => [name, personal[name]]));
  // A timer that is running belongs to this moment on this device. Only its lengths are kept.
  stores.timer = personal.timer.map((t) => ({ ...t, run: null }));
  return JSON.stringify({ app: APP, format: FORMAT, exportedAt: now.toISOString(), ...stores });
}

export type BackupCounts = Record<PersonalStore | 'skipped', number>;
export type BackupRead = { ok: true; data: PersonalData; counts: BackupCounts } | { ok: false; reason: string };

/** Each check gives back a clean value, or throws to skip the whole record. */
type Check<T> = (v: unknown) => T;
const bad = (): never => { throw new Error('invalid'); };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const object = (v: unknown) => (isObj(v) ? v : bad());
const text = (max: number): Check<string> => (v) => (typeof v === 'string' && v.length <= max ? v : bad());
const id = (v: unknown) => text(2000)(v) || bad();
const title = text(10_000);
const long = text(2_000_000);
const bool: Check<boolean> = (v) => (typeof v === 'boolean' ? v : bad());
const number = (min: number, max: number): Check<number> => (v) => (typeof v === 'number' && v >= min && v <= max ? v : bad());
const amount = number(0, 1_000_000);
const time: Check<string> = (v) => (!Number.isNaN(Date.parse(text(40)(v))) ? (v as string) : bad());
const oneOf = <T>(...values: T[]): Check<T> => (v) => (values.includes(v as T) ? (v as T) : bad());
const orNull = <T>(check: Check<T>): Check<T | null> => (v) => (v === null ? null : check(v));
const list = <T>(check: Check<T>, max: number): Check<T[]> => (v) => (Array.isArray(v) && v.length <= max ? v.map(check) : bad());
/** The field if it is there, so that a record without it stays without it. */
const optional = <K extends string, T>(from: Record<string, unknown>, key: K, check: Check<T>) =>
  (Object.hasOwn(from, key) && from[key] !== undefined ? { [key]: check(from[key]) } : {}) as { [P in K]?: T };

const priority = oneOf<Priority>('none', 'low', 'medium', 'high');
const subtask: Check<Subtask> = (v) => {
  const s = object(v);
  return { id: id(s.id), title: title(s.title), done: bool(s.done) };
};
const plan: Check<Plan> = (v) => {
  const p = object(v);
  return {
    ...optional(p, 'targetAt', orNull(time)), ...optional(p, 'estimate', orNull(amount)),
    ...optional(p, 'notes', long), ...optional(p, 'day', orNull(text(10))),
  };
};
const focusItem: Check<FocusItem> = (v) => {
  const i = object(v);
  return { id: id(i.id), title: title(i.title), courseKey: orNull(id)(i.courseKey) };
};

/** Names that could reach an object's prototype instead of becoming a plain field. */
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
const entries = (v: unknown) => Object.entries(isObj(v) ? v : {}).filter(([key]) => !UNSAFE.has(key)).slice(0, 500);

const box = (b: Record<string, unknown>): Box => {
  const n = number(-1_000_000, 1_000_000);
  return { x: n(b.x), y: n(b.y), w: n(b.w), h: n(b.h) };
};
/** Bad widgets and places are left out one by one, as `cleanLayout` does, so that one cannot cost the whole layout. */
const keep = <T>(make: () => T): T[] => {
  try {
    return [make()];
  } catch {
    return [];
  }
};
const layout: Check<Layout> = (v) => {
  const l = object(v);
  if (!Array.isArray(l.widgets) || l.widgets.length > 500) bad();
  const widgets = (l.widgets as unknown[]).flatMap((item) => keep((): PlacedWidget => {
    const w = object(item);
    const settings = Object.fromEntries(entries(w.settings).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length <= 2000));
    return { id: id(w.id), type: id(w.type), ...box(w), settings };
  }));
  const narrow: NonNullable<Layout['narrow']> = {};
  for (const cols of [6, 1] as const) {
    const places = isObj(l.narrow) ? l.narrow[cols] : undefined;
    if (!isObj(places)) continue;
    narrow[cols] = Object.fromEntries(entries(places).flatMap(([key, place]) => keep(() => [key, box(object(place))] as const)));
  }
  return {
    id: id(l.id), widgets,
    ...(l.grid === 2 || l.grid === 3 ? { grid: l.grid } : {}),
    ...(Object.keys(narrow).length ? { narrow } : {}),
  };
};

type Parsers = { [S in PersonalStore]: (v: Record<string, unknown>) => PersonalData[S][number] };

const PARSERS: Parsers = {
  tasks: (t) => ({
    id: id(t.id), title: title(t.title), dueAt: orNull(time)(t.dueAt), priority: priority(t.priority), done: bool(t.done),
    createdAt: time(t.createdAt),
    ...optional(t, 'subtasks', list(subtask, 1000)), ...optional(t, 'courseKey', orNull(id)), ...optional(t, 'plan', plan),
  }),
  marks: (m) => ({
    key: id(m.key), done: bool(m.done), priority: priority(m.priority),
    ...optional(m, 'subtasks', list(subtask, 1000)), ...optional(m, 'plan', plan),
  }),
  notes: (n) => ({ id: id(n.id), text: long(n.text), updatedAt: time(n.updatedAt), ...optional(n, 'courseKey', orNull(id)) }),
  layouts: layout,
  grading: (g) => ({
    key: id(g.key),
    weights: list((v) => {
      const w = object(v);
      return { name: title(w.name), weight: orNull(amount)(w.weight), dropLowest: orNull(amount)(w.dropLowest) };
    }, 500)(g.weights),
    cutoffs: orNull(list((v) => {
      const c = object(v);
      return { letter: text(20)(c.letter), from: orNull(amount)(c.from), points: amount(c.points) };
    }, 100))(g.cutoffs),
    credits: orNull(amount)(g.credits),
    inGpa: orNull(bool)(g.inGpa),
  }),
  profile: (p) => ({ id: oneOf('me' as const)(p.id), priorGpa: orNull(amount)(p.priorGpa), priorCredits: orNull(amount)(p.priorCredits) }),
  coursePrefs: (p) => ({
    key: id(p.key), nickname: title(p.nickname), hidden: bool(p.hidden),
    color: orNull((v) => (Number.isInteger(v) ? number(0, COUNT - 1)(v) : bad()))(p.color), info: long(p.info),
  }),
  links: (l) => ({
    id: id(l.id), title: title(l.title), url: safeUrl(text(10_000)(l.url)) ?? bad(),
    courseKey: orNull(id)(l.courseKey), createdAt: time(l.createdAt),
  }),
  timer: (t) => ({ id: oneOf('timer' as const)(t.id), focusMinutes: amount(t.focusMinutes), breakMinutes: amount(t.breakMinutes), run: null }),
  sessions: (s) => ({ id: id(s.id), item: orNull(focusItem)(s.item), startedAt: time(s.startedAt), minutes: amount(s.minutes) }),
  seen: (s) => ({ id: oneOf('changes' as const)(s.id), at: time(s.at) }),
};

export function readBackup(file: string): BackupRead {
  const refuse = (reason: string): BackupRead => ({ ok: false, reason });
  if (file.length > MAX_BYTES || new TextEncoder().encode(file).length > MAX_BYTES) return refuse(TOO_BIG);
  let parsed: unknown;
  try {
    parsed = JSON.parse(file.replace(/^\uFEFF/, ''));
  } catch {
    return refuse('This file could not be read. It may be cut off, damaged or not a backup.');
  }
  if (!isObj(parsed) || parsed.app !== APP) return refuse('This file is not a Nothing Due backup.');
  if (typeof parsed.format === 'number' && parsed.format > FORMAT) {
    return refuse('This backup was made by a newer version of Nothing Due. Update the extension, then load it again.');
  }
  if (parsed.format !== FORMAT) return refuse('This backup does not say which format it has, so it cannot be loaded.');

  const data = {} as Record<PersonalStore, object[]>;
  const counts = { skipped: 0 } as BackupCounts;
  for (const store of STORES) {
    const records = Object.hasOwn(parsed, store) ? parsed[store] : [];
    const found = new Map<string, object>();
    if (!Array.isArray(records)) counts.skipped++;
    else {
      for (const item of records as unknown[]) {
        try {
          const record = PARSERS[store](object(item));
          found.set((record as unknown as Record<string, string>)[KEY_PATHS[store]]!, record);
        } catch {
          counts.skipped++;
        }
      }
    }
    data[store] = [...found.values()];
    counts[store] = found.size;
  }
  return { ok: true, data: data as unknown as PersonalData, counts };
}
