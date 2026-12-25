import { useState } from 'react';

interface Props {
  id?: string;
  label: string;
  /** A fuller name, when several of these on a page show the same label. */
  name?: string;
  confirm: string;
  className?: string;
  onConfirm(): void;
}

/** A button for something that cannot be undone: it asks for a second click. */
export function ConfirmButton({ id, label, name, confirm, className, onConfirm }: Props) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button" id={id} className={className} aria-label={armed ? undefined : name} onBlur={() => setArmed(false)}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? confirm : label}
    </button>
  );
}
