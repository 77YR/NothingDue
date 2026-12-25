import type { ReactNode } from 'react';

/** A link to Canvas. Opens in a new tab, so the workspace stays open. */
export const CanvasLink = ({ href, children }: { href: string; children: ReactNode }) =>
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
