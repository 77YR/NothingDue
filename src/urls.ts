/** The address as a full http or https one, or null. Anything else, such as `javascript:`, must never become a link. */
export function safeUrl(text: string): string | null {
  const typed = text.trim();
  if (!typed) return null;
  const url = URL.parse(/^[a-z][a-z\d+.-]*:/i.test(typed) && !/^[^/]+:\d/.test(typed) ? typed : `https://${typed}`);
  return url && (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname ? url.href : null;
}
