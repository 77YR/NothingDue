import { loadLatestUser, openStore, type CachedData } from './store';
import { dueCourses, FRESH_MS, isDue, PAUSE_MS, pageUrl, type LastSync, type Page, type Progress } from './sync';

/**
 * Reads the pages that are due by opening each in a background tab, where the content script reads it as it would for
 * the student, and closing the tab again.
 *
 * chrome.storage.session holds what must outlive the background script but not the browser, as tab ids are used again
 * after a restart: `wanted` (when the Sync button was pressed), `ranAt`, `progress` and `tabs`.
 */
const AT_ONCE = 3;
const LOOK_MS = 500;
/** A loaded page that says nothing for this long is not one of Canvas's pages for a signed-in student. */
const SILENT_MS = 5000;
const TIMEOUT_MS = 60_000;

export type Report = 'read' | 'missed' | 'signed-out';

const reports = new Map<number, Report>();
const tabs = new Set<number>();
let running = false;

/** What became of a page in a tab. The first report counts, as each page may send two. */
export function report(tabId: number | undefined, what: Report): void {
  if (tabId !== undefined && tabs.has(tabId) && !reports.has(tabId)) reports.set(tabId, what);
}

/** Called for every Canvas page that shows a signed-in student. */
export async function syncIfDue(userId: string): Promise<void> {
  if (running) return;
  running = true;
  try {
    await sync(userId);
  } finally {
    running = false;
  }
}

async function sync(userId: string): Promise<void> {
  const { session, local } = chrome.storage;
  const saved = await session.get(['wanted', 'ranAt', 'tabs']) as { wanted?: string; ranAt?: number; tabs?: number[] };
  // Left by a sync that the browser cut short.
  if (saved.tabs?.length) {
    await Promise.all(saved.tabs.map(close));
    await session.remove(['tabs', 'progress']);
  }
  if (!saved.wanted && Date.now() - (saved.ranAt ?? 0) < PAUSE_MS) return;
  const since = saved.wanted ?? new Date(Date.now() - FRESH_MS).toISOString();
  await session.remove('wanted');

  let data = await cached(userId);
  const coursesDue = isDue(data, null, since);
  if (!coursesDue && dueCourses(data!, since).length === 0) return;

  const last: LastSync = { startedAt: new Date().toISOString(), missed: [], stopped: false };
  const progress: Progress = { done: 0, total: 0, at: 0 };
  const show = (change: Partial<Progress>) => session.set({ progress: Object.assign(progress, change, { at: Date.now() }) });
  const read = async (page: Page) => {
    const result = await readInTab(pageUrl(CANVAS_ORIGIN, page));
    if (result === 'signed-out') last.stopped = true;
    else if (result === 'missed' && page !== null) last.missed.push(page);
    await show({ done: progress.done + 1 });
  };
  try {
    await show({ total: (coursesDue ? 1 : 0) + (data ? dueCourses(data, since).length : 0) });
    if (coursesDue) {
      await read(null);
      data = await cached(userId);
    }
    const queue = data && !last.stopped ? dueCourses(data, since) : [];
    await show({ total: progress.done + queue.length });
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (queue.length > 0 && !last.stopped) await read(queue.shift()!);
    }));
  } finally {
    await local.set({ lastSync: last });
    await session.set({ ranAt: Date.now() });
    await session.remove(['progress', 'tabs']);
  }
}

/** Looking at the tab again and again also keeps the browser from stopping the background script. */
async function readInTab(url: string): Promise<Report> {
  const { id } = await chrome.tabs.create({ url, active: false });
  if (id === undefined) return 'missed';
  tabs.add(id);
  await remember();
  try {
    const start = Date.now();
    let silentSince: number | null = null;
    while (Date.now() - start < TIMEOUT_MS) {
      const said = reports.get(id);
      if (said) return said;
      const tab = await chrome.tabs.get(id).catch(() => null);
      if (!tab) return reports.get(id) ?? 'missed'; // The student closed it.
      if (tab.status !== 'complete') silentSince = null;
      else if (Date.now() - (silentSince ??= Date.now()) >= SILENT_MS) return 'signed-out';
      await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
    }
    return 'signed-out';
  } finally {
    await close(id);
    tabs.delete(id);
    reports.delete(id);
    await remember();
  }
}

const remember = () => chrome.storage.session.set({ tabs: [...tabs] });

/** Closes a tab this file opened, unless the student has gone to it. */
async function close(id: number): Promise<void> {
  const tab = await chrome.tabs.get(id).catch(() => null);
  if (tab && !tab.active) await chrome.tabs.remove(id).catch(() => {});
}

async function cached(userId: string): Promise<CachedData | null> {
  const db = await openStore();
  try {
    const data = await loadLatestUser(db);
    return data?.userId === userId && data.origin === CANVAS_ORIGIN ? data : null;
  } finally {
    db.close();
  }
}
