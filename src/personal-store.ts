import { done, result } from './idb';

/**
 * Everything the student creates. Kept in its own database, so that syncing or clearing Canvas data cannot reach it.
 */
export type Priority = 'none' | 'low' | 'medium' | 'high';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  /** ISO timestamp. */
  dueAt: string | null;
  priority: Priority;
  done: boolean;
  subtasks?: Subtask[];
  createdAt: string;
  /** The `key` of a Canvas CourseRecord. */
  courseKey?: string | null;
  plan?: Plan;
}

/** How the student means to get a task or a Canvas assignment done. */
export interface Plan {
  /** When the student wants to finish it. Never replaces the due date. ISO timestamp. */
  targetAt?: string | null;
  /** The student's own guess, in minutes. */
  estimate?: number | null;
  notes?: string;
  /** The local day (YYYY-MM-DD) the student picked it for. */
  day?: string | null;
}

/** The student's own state for a Canvas assignment. Says nothing about its status in Canvas. */
export interface AssignmentMark {
  /** The `key` of the Canvas AssignmentRecord. */
  key: string;
  done: boolean;
  priority: Priority;
  subtasks?: Subtask[];
  plan?: Plan;
}

export interface Note {
  id: string;
  text: string;
  updatedAt: string;
  /** The `key` of a Canvas CourseRecord. */
  courseKey?: string | null;
}

/** The student's own settings for a course. See `withCoursePrefs`. */
export interface CoursePrefs {
  /** The `key` of the Canvas CourseRecord. */
  key: string;
  /** Empty for Canvas's own name. */
  nickname: string;
  /** Left out of every list, but still counted in the GPA. */
  hidden: boolean;
  /** One of the course colors, or null for the automatic one. */
  color: number | null;
  /** Anything worth keeping at hand, such as the instructor, room and office hours. */
  info: string;
}

export interface QuickLink {
  id: string;
  title: string;
  /** Always http or https. See `safeUrl`. */
  url: string;
  courseKey: string | null;
  createdAt: string;
}

/** What a focus session is about. A copy, so that history survives a deleted task. */
export interface FocusItem {
  /** A task's id or an assignment's key. */
  id: string;
  title: string;
  courseKey: string | null;
}

/** The one focus timer. It counts by the clock, so it stays right while no page is open. */
export interface FocusTimer {
  id: 'timer';
  focusMinutes: number;
  breakMinutes: number;
  /** Null when nothing is running or paused. */
  run: {
    /** Becomes the id of the FocusSession, so that several open pages save it once. */
    id: string;
    kind: 'focus' | 'break';
    item: FocusItem | null;
    startedAt: string;
    /** Null while paused. */
    endsAt: string | null;
    /** What was left when it was paused. */
    leftMs: number | null;
    minutes: number;
  } | null;
}

export interface FocusSession {
  id: string;
  item: FocusItem | null;
  startedAt: string;
  /** Time spent, without pauses. */
  minutes: number;
}

/** Changes in Canvas up to this time have been looked at. */
export interface SeenChanges {
  id: 'changes';
  at: string;
}

/** A place on the grid, in columns and rows. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedWidget extends Box {
  id: string;
  type: string;
  settings: Record<string, string>;
}

export interface Layout {
  id: string;
  /** Which row height the places are for. See `cleanLayout`. */
  grid?: 2 | 3;
  /** Placed on 12 columns. */
  widgets: PlacedWidget[];
  /** Places by widget id for windows with 6 columns or 1, once the student has arranged one. */
  narrow?: Partial<Record<6 | 1, Record<string, Box>>>;
}

/** A weight or drop count the student entered. Null means Canvas's own number is used. */
export interface WeightRule {
  /** The name of the assignment group, which is how a rule copied to another course finds its work. */
  name: string;
  weight: number | null;
  dropLowest: number | null;
}

export interface Cutoff {
  letter: string;
  /** The lowest percent for this letter. Null when the course does not use it. */
  from: number | null;
  /** Grade points for the GPA. */
  points: number;
}

/** How the student wants one course's grade worked out. */
export interface CourseGrading {
  /** The `key` of the Canvas CourseRecord. */
  key: string;
  weights: WeightRule[];
  /** Null for the standard ones. */
  cutoffs: Cutoff[] | null;
  credits: number | null;
  inGpa: boolean | null;
}

export interface Profile {
  id: 'me';
  /** From earlier semesters, for the cumulative GPA. */
  priorGpa: number | null;
  priorCredits: number | null;
}

export interface PersonalData {
  tasks: Task[];
  marks: AssignmentMark[];
  notes: Note[];
  layouts: Layout[];
  grading: CourseGrading[];
  profile: Profile[];
  coursePrefs: CoursePrefs[];
  links: QuickLink[];
  timer: FocusTimer[];
  sessions: FocusSession[];
  seen: SeenChanges[];
}

export type PersonalStore = keyof PersonalData;

export const KEY_PATHS: Record<PersonalStore, string> = {
  tasks: 'id', marks: 'key', notes: 'id', layouts: 'id', grading: 'key', profile: 'id',
  coursePrefs: 'key', links: 'id', timer: 'id', sessions: 'id', seen: 'id',
};
const STORES = Object.keys(KEY_PATHS) as PersonalStore[];

export async function openPersonal(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const request = factory.open('personal', 3);
  request.onupgradeneeded = () => {
    // Each version only added stores.
    const missing = STORES.filter((name) => !request.result.objectStoreNames.contains(name));
    for (const name of missing) request.result.createObjectStore(name, { keyPath: KEY_PATHS[name] });
  };
  return result(request);
}

export async function loadPersonal(db: IDBDatabase): Promise<PersonalData> {
  const tx = db.transaction(STORES, 'readonly');
  const lists = await Promise.all(STORES.map((name) => result<unknown[]>(tx.objectStore(name).getAll())));
  return Object.fromEntries(STORES.map((name, i) => [name, lists[i]])) as unknown as PersonalData;
}

/** Adds the record, or replaces the one with the same key. */
export async function put<S extends PersonalStore>(db: IDBDatabase, store: S, record: PersonalData[S][number]): Promise<void> {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(record);
  await done(tx);
}

export async function remove(db: IDBDatabase, store: PersonalStore, key: string): Promise<void> {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await done(tx);
}
