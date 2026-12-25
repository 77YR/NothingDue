import { useEffect, useId, useRef, useState } from 'react';

interface Props {
  label: string;
  value: string;
  /** Saves the text, or says why it cannot be saved. */
  onSave(text: string): string | void;
}

/** One line of text that saves by itself: on Enter, on leaving it, and when it or the page closes. */
export function TextField({ label, value, onSave }: Props) {
  // What is typed but not yet saved. It wins over the saved value.
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const unsaved = useRef(draft);
  const errorId = useId();
  const edit = (text: string | null) => {
    unsaved.current = text;
    setDraft(text);
  };
  const save = () => {
    const text = unsaved.current;
    if (text === null) return;
    const refused = (text !== value && onSave(text)) || null;
    setProblem(refused);
    if (!refused) edit(null);
  };
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    const late = () => latest.current();
    const onHide = () => { if (document.visibilityState === 'hidden') late(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', late);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', late);
      late();
    };
  }, []);
  return (
    <>
      <label className="field">
        {label}
        <input
          value={draft ?? value} aria-invalid={problem ? true : undefined} aria-describedby={problem ? errorId : undefined}
          onChange={(e) => { edit(e.target.value); setProblem(null); }} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
        />
      </label>
      {problem && <p id={errorId} className="warning" role="alert">{problem}</p>}
    </>
  );
}
