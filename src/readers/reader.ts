import type { PageKind, PageRead, ReadFailure } from '../types';

export interface PageContext {
  doc: Document;
  /** Data Canvas embeds in the page. Undocumented, so check every field before using it. */
  env: Record<string, unknown>;
  userId: string;
  courseId: string | null;
}

export interface PageReader {
  page: PageKind;
  /** Matches the page's path. The first group, if any, is the course id. */
  path: RegExp;
  /** Returns everything on the page, or throws PageRejected. Never returns part of a page. */
  read(context: PageContext): PageRead;
}

/** Thrown when a page is not what the reader expects, so that nothing from it is saved. */
export class PageRejected extends Error {
  constructor(readonly reason: ReadFailure = 'page-not-recognized') {
    super(reason);
  }
}
