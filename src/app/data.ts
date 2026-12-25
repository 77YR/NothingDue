import { useEffect, useMemo, useState } from 'react';
import { UPDATED_CHANNEL } from '../channel';
import { withCoursePrefs } from '../course-prefs';
import { KEY_PATHS, loadPersonal, openPersonal, put, remove, type PersonalData, type PersonalStore } from '../personal-store';
import { clearAll, loadLatestUser, openStore, type CachedData } from '../store';
import type { Actions } from '../widgets/types';
import { keepUntilSaved, saveLeftBehind } from './journal';

interface Saved {
  /** As read from Canvas. */
  raw: CachedData | null;
  personal: PersonalData;
}

/** `canvas` and `allCanvas` are as in WorkspaceData. */
interface Loaded extends Saved {
  canvas: CachedData | null;
  allCanvas: CachedData | null;
}

const keyOf = (store: PersonalStore, record: object) => (record as Record<string, string>)[KEY_PATHS[store]];

async function using<T>(open: () => Promise<IDBDatabase>, run: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await open();
  try {
    return await run(db);
  } finally {
    db.close();
  }
}

export interface Workspace {
  loaded: Loaded | null;
  error: string | null;
  actions: Actions;
  clearCanvas(): void;
}

/** Loads all saved data, keeps it in step with other open pages, and saves changes in the order they were made. */
export function useWorkspaceData(): Workspace {
  const [saved, setLoaded] = useState<Saved | null>(null);
  const [error, setError] = useState<string | null>(null);

  const link = useMemo(() => {
    let queue = Promise.resolve();
    let unsaved = 0;
    let channel: BroadcastChannel | null = null;
    const enqueue = (message: string, job: () => Promise<void>) => {
      queue = queue.then(job).catch((e) => {
        console.error(e);
        setError(message);
      });
      return queue;
    };
    const load = (): Promise<void> => enqueue('Your saved data could not be opened.', async () => {
      const next = { raw: await using(openStore, loadLatestUser), personal: await using(openPersonal, loadPersonal) };
      // Changes made while loading are not in what was read. Read again once they are saved.
      if (unsaved > 0) return void load();
      setLoaded(next);
    });
    const save = (change: (db: IDBDatabase) => Promise<void>) => {
      let saved = false;
      unsaved++;
      void enqueue('Your last change could not be saved.', async () => {
        await using(openPersonal, change);
        saved = true;
        channel?.postMessage(null);
      }).then(() => {
        unsaved--;
        if (saved) setError(null);
        else void load(); // Show what is really saved.
      });
    };
    const update = <S extends PersonalStore>(store: S, change: (list: PersonalData[S]) => PersonalData[S]) =>
      setLoaded((old) => old && { ...old, personal: { ...old.personal, [store]: change(old.personal[store]) } });

    const actions: Actions = {
      put(store, record) {
        update(store, (list) => {
          const items = list as object[];
          const key = keyOf(store, record);
          const known = items.some((r) => keyOf(store, r) === key);
          return (known ? items.map((r) => (keyOf(store, r) === key ? record : r)) : [...items, record]) as typeof list;
        });
        const saved = keepUntilSaved(store, record);
        save(async (db) => { await put(db, store, record); saved(); });
      },
      remove(store, key) {
        update(store, (list) => (list as object[]).filter((r) => keyOf(store, r) !== key) as typeof list);
        save((db) => remove(db, store, key));
      },
    };
    const clearCanvas = () => {
      void enqueue('The Canvas data could not be cleared.', async () => {
        await using(openStore, clearAll);
        channel?.postMessage(null);
      }).then(load);
    };
    // Leaving the page drops changes that are still being saved, so a link followed right after a change waits for them.
    const onClick = (e: MouseEvent) => {
      const anchor = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (unsaved === 0 || !anchor || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (anchor.target || anchor.getAttribute('href')!.startsWith('#')) return;
      e.preventDefault();
      void queue.then(() => location.assign(anchor.href));
    };
    const connect = () => {
      channel = new BroadcastChannel(UPDATED_CHANNEL);
      channel.addEventListener('message', () => void load());
      void enqueue('Your last change could not be saved.', () => using(openPersonal, saveLeftBehind));
      void load();
      document.addEventListener('click', onClick);
      return () => { document.removeEventListener('click', onClick); channel?.close(); channel = null; };
    };
    return { actions, clearCanvas, connect };
  }, []);

  useEffect(() => link.connect(), [link]);
  const raw = saved?.raw ?? null;
  const prefs = saved?.personal.coursePrefs;
  const shown = useMemo(() => withCoursePrefs(raw, prefs ?? []), [raw, prefs]);
  const loaded = saved && { ...saved, canvas: shown.visible, allCanvas: shown.all };
  return { loaded, error, actions: link.actions, clearCanvas: link.clearCanvas };
}
