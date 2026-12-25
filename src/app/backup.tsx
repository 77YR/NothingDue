import { useState, type ChangeEvent } from 'react';
import { makeBackup, MAX_BYTES, readBackup, TOO_BIG, type BackupCounts, type BackupRead } from '../backup';
import { localDay } from '../dates';
import { KEY_PATHS, type PersonalData, type PersonalStore } from '../personal-store';
import { ConfirmButton } from '../widgets/confirm-button';
import type { Actions } from '../widgets/types';

/** One and many of what each store holds. */
const NAMES: Record<PersonalStore, [string, string]> = {
  tasks: ['task', 'tasks'],
  marks: ['assignment mark', 'assignment marks'],
  notes: ['note', 'notes'],
  links: ['link', 'links'],
  coursePrefs: ['course setting', 'course settings'],
  grading: ['grade setting', 'grade settings'],
  profile: ['earlier semesters record', 'earlier semesters records'],
  sessions: ['focus session', 'focus sessions'],
  timer: ['timer setting', 'timer settings'],
  layouts: ['page layout', 'page layouts'],
  seen: ['record of seen changes', 'records of seen changes'],
};

const summaryOf = (counts: BackupCounts) => [
  ...(Object.keys(NAMES) as PersonalStore[]).filter((s) => counts[s] > 0).map((s) => `${counts[s]} ${NAMES[s][counts[s] === 1 ? 0 : 1]}`),
  ...(counts.skipped > 0 ? [`${counts.skipped} skipped`] : []),
].join(', ') || 'nothing to load';

function save(personal: PersonalData) {
  const now = new Date();
  const url = URL.createObjectURL(new Blob([makeBackup(personal, now)], { type: 'application/json' }));
  // Not added to the page, so the workspace's link handling leaves it alone.
  const link = document.createElement('a');
  link.href = url;
  link.download = `nothing-due-backup-${localDay(now)}.json`;
  link.click();
  // Later, because a browser may still be reading it for the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function Backup({ personal, actions }: { personal: PersonalData; actions: Actions }) {
  const [read, setRead] = useState<BackupRead | null>(null);
  const [loaded, setLoaded] = useState(false);

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setRead(null);
    setLoaded(false);
    try {
      setRead(file.size > MAX_BYTES ? { ok: false, reason: TOO_BIG } : readBackup(await file.text()));
    } catch {
      setRead({ ok: false, reason: 'This file could not be opened.' });
    }
    // So that choosing the same file again reads it again.
    input.value = '';
  };
  const load = (data: PersonalData) => {
    for (const store of Object.keys(KEY_PATHS) as PersonalStore[]) {
      // Loading must not stop a timer that is running now.
      if (store === 'timer' && personal.timer.some((t) => t.run)) continue;
      for (const record of data[store]) actions.put(store, record);
    }
    setRead(null);
    setLoaded(true);
  };

  return (
    <section className="group">
      <h2>Backup</h2>
      <p className="detail">Everything lives only in this browser, and Chrome and Zen keep separate copies, so save a file to keep your work safe or move it.</p>
      <p className="detail">The file holds your personal notes and is not encrypted. Canvas data (courses, assignments and grades) is not in it.</p>
      <button type="button" className="primary" onClick={() => save(personal)}>Save a backup file</button>
      <label className="field">
        Load a backup file
        <input type="file" accept=".json,application/json" onChange={(e) => void choose(e)} />
      </label>
      {read && !read.ok && <p className="warning" role="alert">{read.reason}</p>}
      {read?.ok && (
        <>
          <p>This file has: {summaryOf(read.counts)}.</p>
          <p className="detail">
            Loading adds these records and replaces your current version of any that are in both. Nothing else is changed or deleted.
            {read.counts.layouts > 0 && ' Your workspace layout and widget settings are replaced.'}
          </p>
          <ConfirmButton label="Load backup" confirm="Click again to load" onConfirm={() => load(read.data)} />
        </>
      )}
      {loaded && <p role="status">Backup loaded.</p>}
    </section>
  );
}
