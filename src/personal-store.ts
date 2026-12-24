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

export interface PersonalData {
  tasks: Task[];
  marks: AssignmentMark[];
  notes: Note[];
  layouts: Layout[];
}

export type PersonalStore = keyof PersonalData;

const KEY_PATHS: Record<PersonalStore, string> = { tasks: 'id', marks: 'key', notes: 'id', layouts: 'id' };
const STORES = Object.keys(KEY_PATHS) as PersonalStore[];

export async function openPersonal(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const request = factory.open('personal', 1);
  request.onupgradeneeded = () => {
    for (const name of STORES) request.result.createObjectStore(name, { keyPath: KEY_PATHS[name] });
  };
  return result(request);
}

export async function loadPersonal(db: IDBDatabase): Promise<PersonalData> {
  const tx = db.transaction(STORES, 'readonly');
  const [tasks, marks, notes, layouts] = await Promise.all([
    result<Task[]>(tx.objectStore('tasks').getAll()),
    result<AssignmentMark[]>(tx.objectStore('marks').getAll()),
    result<Note[]>(tx.objectStore('notes').getAll()),
    result<Layout[]>(tx.objectStore('layouts').getAll()),
  ]);
  return { tasks, marks, notes, layouts };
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
