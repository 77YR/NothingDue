const ID = /^\d+$/;

/**
 * Canvas writes page data as one JSON line: `ENV = {...};`. A content script cannot see the
 * page's variables, so this reads that line from the script text. Undocumented by Canvas.
 */
export function embeddedData(doc: Document): Record<string, unknown> | null {
  for (const script of doc.scripts) {
    const json = /^\s*ENV = (\{.*\});\s*$/m.exec(script.textContent ?? '')?.[1];
    if (!json) continue;
    try {
      return JSON.parse(json) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

export function asId(value: unknown): string | null {
  const id = typeof value === 'number' ? String(value) : value;
  return typeof id === 'string' && ID.test(id) ? id : null;
}

export const text = (element: Element | null | undefined) => (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** The id of the student who is signed in, or null, as on a sign-in page. */
export const signedInAs = (doc: Document) => asId(embeddedData(doc)?.current_user_id);
