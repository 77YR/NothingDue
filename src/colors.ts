import type { CSSProperties } from 'react';
import type { CachedData } from './store';

const COUNT = 8;

/** One color per course, the same in every widget. The colors are in newtab.css and always come with the course name. */
export function courseStyle(canvas: CachedData | null, courseId: string): CSSProperties {
  const ids = [...new Set([...(canvas?.courses ?? []).map((c) => c.id), ...(canvas?.assignments ?? []).map((a) => a.courseId)])]
    .sort((a, b) => Number(a) - Number(b));
  return { '--c': `var(--course-${Math.max(0, ids.indexOf(courseId)) % COUNT})` } as CSSProperties;
}
