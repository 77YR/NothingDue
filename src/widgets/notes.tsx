import { useEffect, useRef, useState } from 'react';
import { dateTimeText } from '../dates';
import type { Note } from '../personal-store';
import { ConfirmButton } from './confirm-button';
import type { WidgetProps, WidgetType } from './types';

/** How long typing must pause before a note is saved. */
const PAUSE = 300;

const nameOf = ({ text }: Note) => text.split('\n').find((line) => line.trim())?.trim().slice(0, 60) ?? 'Empty note';

function Notes({ data, actions }: WidgetProps) {
  const notes = [...data.personal.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const [picked, setPicked] = useState<string | null>(null);
  const [newId, setNewId] = useState(() => crypto.randomUUID());
  // What is typed but not yet saved. It wins over the saved text, so an update from another page cannot replace it.
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  const unsaved = useRef(draft);

  const id = picked ?? notes[0]?.id ?? newId;
  const note = notes.find((n) => n.id === id);

  const flush = () => {
    if (!unsaved.current) return;
    actions.put('notes', { ...unsaved.current, updatedAt: new Date().toISOString() });
    unsaved.current = null;
    setDraft(null);
  };
  const latestFlush = useRef(flush);
  latestFlush.current = flush;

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
    unsaved.current = { id, text };
    setDraft(unsaved.current);
    setPicked(id);
  };
  const open = (next: string) => {
    flush();
    setPicked(next);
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
    actions.remove('notes', id);
  };

  return (
    <div className="notes">
      <div className="row">
        <select className="grow" aria-label="Note" value={id} onChange={(e) => open(e.target.value)}>
          {!note && <option value={id}>New note</option>}
          {notes.map((n) => <option key={n.id} value={n.id}>{nameOf(n)}</option>)}
        </select>
        <button type="button" className="primary" onClick={startNew}>New note</button>
        {note && <ConfirmButton key={id} label="Delete note" confirm="Click again to delete" onConfirm={remove} />}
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
  options: [],
  View: Notes,
};
