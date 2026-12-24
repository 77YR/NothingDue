import type { ReadFailure, ReadResult } from '../types';
import { coursesReader } from './courses';
import { gradesReader } from './grades';
import { asId, embeddedData } from './page-data';
import { PageRejected, type PageReader } from './reader';

/** One reader per Canvas page type. To support another page, add its reader here. */
const READERS: PageReader[] = [coursesReader, gradesReader];

/** Reads the open Canvas page. Returns null for pages no reader handles. */
export function readPage(doc: Document): ReadResult | null {
  for (const reader of READERS) {
    const match = reader.path.exec(doc.location.pathname);
    if (!match) continue;
    const courseId = match[1] ?? null;
    const env = embeddedData(doc);
    const userId = asId(env?.current_user_id);
    const fail = (reason: ReadFailure): ReadResult => ({ ok: false, page: reader.page, courseId, userId, reason });
    if (!env || !userId) return fail('page-not-recognized');
    try {
      return { ok: true, read: reader.read({ doc, env, userId, courseId }) };
    } catch (error) {
      if (error instanceof PageRejected) return fail(error.reason);
      throw error;
    }
  }
  return null;
}
