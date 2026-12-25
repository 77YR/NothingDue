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
}

/** The student's own state for a Canvas assignment. Says nothing about its status in Canvas. */
export interface AssignmentMark {
  /** The `key` of the Canvas AssignmentRecord. */
  key: string;
  done: boolean;
  priority: Priority;
  subtasks?: Subtask[];
}

export interface Note {
  id: string;
  text: string;
  updatedAt: string;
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
}

export type PersonalStore = keyof PersonalData;

export const KEY_PATHS: Record<PersonalStore, string> = {
  tasks: 'id', marks: 'key', notes: 'id', layouts: 'id', grading: 'key', profile: 'id',
};
const STORES = Object.keys(KEY_PATHS) as PersonalStore[];

export async function openPersonal(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const request = factory.open('personal', 2);
  request.onupgradeneeded = () => {
    // Version 1 did not have the grading and profile stores.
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
