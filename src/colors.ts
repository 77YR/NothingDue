import type { CSSProperties } from 'react';
import type { CachedData } from './store';

export const COUNT = 8;

/** One color per course, the same in every widget. The colors are in newtab.css and always come with the course name. */
export function courseStyle(canvas: CachedData | null, courseId: string): CSSProperties {
  const slot = canvas?.colors?.[courseId] ?? automaticColor(canvas, courseId);
  return { '--c': `var(--course-${slot})`, '--mark': `var(--mark-${slot})` } as CSSProperties;
}

export function automaticColor(canvas: CachedData | null, courseId: string): number {
  const ids = [...new Set([...(canvas?.courses ?? []).map((c) => c.id), ...(canvas?.assignments ?? []).map((a) => a.courseId)])]
    .sort((a, b) => Number(a) - Number(b));
  return Math.max(0, ids.indexOf(courseId)) % COUNT;
}
