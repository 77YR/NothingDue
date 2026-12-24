import type { Choice } from './types';

/** A row of buttons for choosing one of a few views. */
export function Segments({ label, value, choices, onChange }: { label: string; value: string; choices: Choice[]; onChange(value: string): void }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {choices.map((c) => (
        <button key={c.value} type="button" aria-pressed={c.value === value} onClick={() => onChange(c.value)}>{c.label}</button>
      ))}
    </div>
  );
}
