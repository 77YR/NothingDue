import { done, result } from './idb';
import type { AssignmentRecord, CourseRecord, ReadResult, SyncRecord } from './types';

const STORES = ['courses', 'assignments', 'syncs'] as const;

export interface CachedData {
  origin: string;
  userId: string;
  courses: CourseRecord[];
  assignments: AssignmentRecord[];
  syncs: SyncRecord[];
}

export async function openStore(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const request = factory.open('canvas-cache', 1);
  request.onupgradeneeded = () => {
    for (const name of STORES) request.result.createObjectStore(name, { keyPath: 'key' });
  };
  return result(request);
}

/** Saves one page read, or one failed read, in a single all-or-nothing transaction. */
export async function saveResult(db: IDBDatabase, origin: string, outcome: ReadResult, now: string): Promise<void> {
  const tx = db.transaction(STORES, 'readwrite');
  const finished = done(tx);
  try {
    await write(tx, origin, outcome, now);
  } catch (error) {
    finished.catch(() => {});
    tx.abort();
    throw error;
  }
  await finished;
}

async function write(tx: IDBTransaction, origin: string, outcome: ReadResult, now: string): Promise<void> {
  const target = outcome.ok ? outcome.read : outcome;
  const { page } = target;
  const userId = target.userId ?? '';
  const courseId = 'courseId' in target ? target.courseId : null;
  const owner = [origin, userId];

  const syncs = tx.objectStore('syncs');
  const syncKey = [...owner, page, courseId ?? ''].join('|');
  const previousSync: SyncRecord | undefined = await result(syncs.get(syncKey));
  syncs.put({
    key: syncKey, origin, userId, page, courseId,
    lastAttemptAt: now,
    lastSuccessAt: outcome.ok ? now : (previousSync?.lastSuccessAt ?? null),
    lastFailure: outcome.ok ? null : outcome.reason,
  } satisfies SyncRecord);
  if (!outcome.ok) return;

  const { read } = outcome;
  const tracking = { origin, userId, readAt: now, notSeenSince: null };
  if (read.page === 'courses') {
    const store = tx.objectStore('courses');
    const known: CourseRecord[] = await result(store.getAll(keysUnder(owner)));
    const next = read.courses.map((c): CourseRecord => ({ ...c, ...tracking, key: [...owner, c.id].join('|') }));
    merge(store, known, next, now);
    return;
  }

  const store = tx.objectStore('assignments');
  const parent = [...owner, read.courseId];
  const known: AssignmentRecord[] = await result(store.getAll(keysUnder(parent)));
  const knownByKey = new Map(known.map((r) => [r.key, r]));
  const next = read.assignments.map((a): AssignmentRecord => {
    const key = [...parent, a.id].join('|');
    const dueAt = a.dueAt === undefined ? knownByKey.get(key)?.dueAt : a.dueAt;
    const known = knownByKey.get(key);
    const extras = { grade: a.grade ?? known?.grade, group: a.group ?? known?.group, omitted: a.omitted ?? known?.omitted };
    return { ...a, ...tracking, ...extras, key, dueAt, courseId: read.courseId, gradingPeriodId: read.gradingPeriodId };
  });
  // One grading period says nothing about assignments that were read from another.
  const comparable = known.filter((r) => read.gradingPeriodId === null || r.gradingPeriodId === read.gradingPeriodId);
  merge(store, comparable, next, now);
}

/** Writes what was read and marks, but never deletes, records the page stopped listing. */
function merge<T extends { key: string; notSeenSince: string | null }>(
  store: IDBObjectStore, known: T[], next: T[], now: string,
): void {
  const seen = new Set(next.map((r) => r.key));
  for (const record of next) store.put(record);
  for (const record of known) {
    if (!seen.has(record.key) && !record.notSeenSince) store.put({ ...record, notSeenSince: now });
  }
}

/** Everything cached for the Canvas user whose page was read most recently. */
export async function loadLatestUser(db: IDBDatabase): Promise<CachedData | null> {
  const tx = db.transaction(STORES, 'readonly');
  const [courses, assignments, syncs] = (await Promise.all(
    STORES.map((name) => result(tx.objectStore(name).getAll())),
  )) as [CourseRecord[], AssignmentRecord[], SyncRecord[]];

  let latest: SyncRecord | null = null;
  for (const sync of syncs) {
    if (sync.lastSuccessAt && sync.lastSuccessAt > (latest?.lastSuccessAt ?? '')) latest = sync;
  }
  if (!latest) return null;
  const { origin, userId } = latest;
  const own = (r: { origin: string; userId: string }) => r.origin === origin && r.userId === userId;
  return {
    origin, userId,
    courses: courses.filter(own),
    assignments: assignments.filter(own),
    // A failed read may not have been able to tell whose page it was.
    syncs: syncs.filter((s) => own(s) || (s.origin === origin && s.userId === '')),
  };
}

export async function clearAll(db: IDBDatabase): Promise<void> {
  const tx = db.transaction(STORES, 'readwrite');
  for (const name of STORES) tx.objectStore(name).clear();
  await done(tx);
}

const keysUnder = (parts: string[]) => {
  const prefix = `${parts.join('|')}|`;
  return IDBKeyRange.bound(prefix, `${prefix}\uffff`);
};
