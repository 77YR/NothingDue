import { useState } from 'react';

interface Props {
  label: string;
  value: number | null;
  /** What is used while the field is empty. */
  placeholder?: string;
  max: number;
  onChange(value: number | null): void;
}

/** A number from 0 to `max`. Saves each valid entry as it is typed, and an empty field as null. */
export function NumberField({ label, value, placeholder, max, onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (value === null ? '' : String(value));
  const parse = (s: string) => (s.trim() === '' ? null : Number(s));
  const valid = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0 && n <= max);
  return (
    <input
      className="number-field" inputMode="decimal" autoComplete="off" aria-label={label} placeholder={placeholder} value={text}
      aria-invalid={!valid(parse(text))} title={valid(parse(text)) ? undefined : `Enter a number from 0 to ${max}`}
      onChange={(e) => {
        setDraft(e.target.value);
        const next = parse(e.target.value);
        if (valid(next)) onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
