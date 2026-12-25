import { put, type PersonalData, type PersonalStore } from '../personal-store';

/**
 * A closing tab can end before the database has saved its last change. localStorage saves at once, so each change
 * waits there until the database has it, and the next page to open saves what was left behind.
 */
const PREFIX = 'unsaved:';
let count = 0;

/** Returns what to call once the database has the record. */
export function keepUntilSaved<S extends PersonalStore>(store: S, record: PersonalData[S][number]): () => void {
  const key = `${PREFIX}${Date.now()}:${String(count++).padStart(6, '0')}`;
  try {
    localStorage.setItem(key, JSON.stringify({ store, record }));
  } catch {
    // It is full or blocked. The database still gets the change.
  }
  return () => localStorage.removeItem(key);
}

/** Saves what a closed page left behind, oldest first. */
export async function saveLeftBehind(db: IDBDatabase): Promise<void> {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).sort();
  for (const key of keys) {
    try {
      const { store, record } = JSON.parse(localStorage.getItem(key)!) as { store: PersonalStore; record: PersonalData[PersonalStore][number] };
      await put(db, store, record);
    } catch (error) {
      console.error('Nothing Due: a change left by a closed page could not be saved', error);
    }
    localStorage.removeItem(key);
  }
}
