import { useId, useRef, type ReactNode } from 'react';

interface Props {
  /** What the button shows. */
  label: ReactNode;
  /** The button's name when it shows only a symbol. */
  name?: string;
  buttonClass?: string;
  id?: string;
  /** A panel along the right edge of the window, in place of a small menu under the button. */
  side?: boolean;
  children: ReactNode;
}

/** A button that opens a menu or side panel. The browser closes it on Escape or a click elsewhere. */
export function Popover({ label, name, buttonClass, id, side, children }: Props) {
  const target = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const place = () => {
    if (side) return;
    const { bottom, right } = button.current!.getBoundingClientRect();
    const { style } = panel.current!;
    style.top = `${Math.max(8, Math.min(bottom + 4, window.innerHeight - 340))}px`;
    style.right = `${Math.max(8, document.documentElement.clientWidth - right)}px`;
  };
  return (
    <>
      <button ref={button} type="button" id={id} className={buttonClass} aria-label={name} title={name} popoverTarget={target}>{label}</button>
      <div ref={panel} id={target} popover="auto" className={side ? 'panel side' : 'panel'} onBeforeToggle={place}>{children}</div>
    </>
  );
}
