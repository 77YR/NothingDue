import { useState } from 'react';

interface Props {
  id?: string;
  label: string;
  confirm: string;
  onConfirm(): void;
}

/** A button for something that cannot be undone: it asks for a second click. */
export function ConfirmButton({ id, label, confirm, onConfirm }: Props) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button" id={id} onBlur={() => setArmed(false)}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? confirm : label}
    </button>
  );
}
