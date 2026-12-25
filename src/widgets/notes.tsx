import { useEffect, useRef, useState } from 'react';
import { dateTimeText } from '../dates';
import type { Note } from '../personal-store';
import { courseChoices } from '../view';
import { ConfirmButton } from './confirm-button';
import { CourseSelect, coursesOf } from './links';
import type { WidgetProps, WidgetType } from './types';

/** How long typing must pause before a note is saved. */
const PAUSE = 300;

const nameOf = ({ text }: Note) => text.split('\n').find((line) => line.trim())?.trim().slice(0, 60) ?? 'Empty note';

/** Typed but not saved. `courseKey` is only set for a note that is not saved yet, so a saved note keeps its own. */
type Draft = Pick<Note, 'id' | 'text' | 'courseKey'>;

function Notes({ data, settings, actions }: WidgetProps) {
  const filter = settings.course ?? 'all';
  const { listed, known } = coursesOf(data);
  const filterKey = listed.find((c) => c.id === filter)?.key ?? null;
  const all = [...data.personal.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const inFilter = all.filter((n) => filter === 'all' || (filter === 'none' ? !n.courseKey : n.courseKey === filterKey));
  const [picked, setPicked] = useState<string | null>(null);
  const [newId, setNewId] = useState(() => crypto.randomUUID());
  /** The course chosen for a note with no text yet. Undefined follows the filter. */
  const [newCourse, setNewCourse] = useState<string | null | undefined>(undefined);
  // What is typed but not yet saved. It wins over the saved text, so an update from another page cannot replace it.
  const [draft, setDraft] = useState<Draft | null>(null);
  const unsaved = useRef(draft);

  const id = picked ?? inFilter[0]?.id ?? newId;
  const note = all.find((n) => n.id === id);
  // The open note stays listed when its course is changed to one the filter leaves out.
  const notes = note && !inFilter.includes(note) ? all.filter((n) => n === note || inFilter.includes(n)) : inFilter;
  const newKey = newCourse === undefined ? filterKey : newCourse;
  const courseKey = note ? (note.courseKey ?? null) : draft?.id === id ? (draft.courseKey ?? null) : newKey;

  const save = (record: Draft) => {
    actions.put('notes', { ...all.find((n) => n.id === record.id), ...record, updatedAt: new Date().toISOString() });
    unsaved.current = null;
    setDraft(null);
  };
  const flush = () => {
    if (unsaved.current) save(unsaved.current);
  };
  const latestFlush = useRef(flush);
  latestFlush.current = flush;

  useEffect(() => {
    latestFlush.current();
    setPicked(null);
    setNewId(crypto.randomUUID());
    setNewCourse(undefined);
  }, [filter]);
  useEffect(() => {
    if (!draft) return;
    const timer = setTimeout(() => latestFlush.current(), PAUSE);
    return () => clearTimeout(timer);
  }, [draft]);
  useEffect(() => {
    const save = () => latestFlush.current();
    const onHide = () => { if (document.visibilityState === 'hidden') save(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, []);

  const type = (text: string) => {
    unsaved.current = note ? { id, text } : { id, text, courseKey };
    setDraft(unsaved.current);
    setPicked(id);
  };
  const open = (next: string) => {
    flush();
    setNewCourse(undefined);
    setPicked(next);
  };
  const move = (key: string | null) => {
    const typed = unsaved.current;
    if (note || typed) save({ id, text: note?.text ?? '', ...typed, courseKey: key });
    else setNewCourse(key);
    setPicked(id);
  };
  const startNew = () => {
    const next = crypto.randomUUID();
    setNewId(next);
    open(next);
  };
  const remove = () => {
    unsaved.current = null;
    setDraft(null);
    setPicked(null);
    setNewId(crypto.randomUUID());
    setNewCourse(undefined);
    actions.remove('notes', id);
  };

  const courseName = (n: Note) => (n.courseKey ? (known.get(n.courseKey)?.name ?? 'Unknown course') : null);
  const option = (n: Note) => <option key={n.id} value={n.id}>{[nameOf(n), courseName(n)].filter(Boolean).join(' · ')}</option>;
  const names = [...new Set(notes.map(courseName))].sort((a, b) => (a === null ? -1 : b === null ? 1 : a.localeCompare(b)));

  return (
    <div className="notes">
      <div className="row">
        <select className="grow" aria-label="Note" value={id} onChange={(e) => open(e.target.value)}>
          {!note && <option value={id}>New note</option>}
          {names.some((name) => name !== null)
            ? names.map((name) => (
              <optgroup key={name ?? ''} label={name ?? 'No course'}>{notes.filter((n) => courseName(n) === name).map(option)}</optgroup>
            ))
            : notes.map(option)}
        </select>
        <button type="button" className="primary" onClick={startNew}>Add note</button>
        {note && <ConfirmButton key={id} label="Delete note" confirm="Click again to delete" onConfirm={remove} />}
        <CourseSelect data={data} label="Note course" none="No course" value={courseKey} onChange={move} />
      </div>
      <textarea
        aria-label="Note text" placeholder="Write a note. It saves by itself."
        value={draft?.id === id ? draft.text : (note?.text ?? '')} onChange={(e) => type(e.target.value)} onBlur={flush}
      />
      <span className="detail">{draft ? 'Saving…' : note ? `Saved ${dateTimeText(note.updatedAt)}` : ''}</span>
    </div>
  );
}

export const notes: WidgetType = {
  type: 'notes',
  name: 'Notes',
  description: 'Notes that save themselves.',
  size: { w: 4, h: 4, minW: 3, minH: 2, maxW: 8, maxH: 8 },
  options: [
    {
      key: 'course', label: 'Course', default: 'all',
      choices: (data) => [{ value: 'all', label: 'All' }, { value: 'none', label: 'No course' }, ...courseChoices(data).slice(1)],
    },
  ],
  View: Notes,
};
