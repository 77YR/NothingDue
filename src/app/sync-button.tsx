import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { UPDATED_CHANNEL } from '../channel';
import { loadLatestUser, openStore, type CachedData } from '../store';
import { pageUrl, syncText, type LastSync, type Progress } from '../sync';
import { useNow } from './use-now';

/** Longer than any one page may take. A sync that shows no progress for this long was cut short. */
const CUT_SHORT_MS = 90_000;

/** Missing in tests that show the page outside the extension. */
const storage = () => (typeof chrome === 'undefined' ? undefined : chrome.storage);

/** Canvas opens where the student can sign in. The sync starts once a Canvas page shows that they are. */
async function openCanvas(syncing: boolean): Promise<void> {
  if (!syncing) await storage()?.session.set({ wanted: new Date().toISOString() });
  const url = pageUrl(CANVAS_ORIGIN, null);
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) await chrome.tabs.create({ url });
  else window.open(url, '_blank', 'noopener');
}

export function SyncButton() {
  useNow(); // Keeps the age right.
  const [data, setData] = useState<CachedData | null>();
  const [last, setLast] = useState<LastSync | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => {
    const load = async () => {
      const db = await openStore();
      try {
        setData(await loadLatestUser(db));
      } finally {
        db.close();
      }
      setLast(((await storage()?.local.get('lastSync'))?.lastSync as LastSync | undefined) ?? null);
      setProgress(((await storage()?.session.get('progress'))?.progress as Progress | undefined) ?? null);
    };
    const update = () => void load().catch(console.error);
    const channel = new BroadcastChannel(UPDATED_CHANNEL);
    channel.addEventListener('message', update);
    storage()?.onChanged.addListener(update);
    update();
    return () => {
      channel.close();
      storage()?.onChanged.removeListener(update);
    };
  }, []);
  if (data === undefined) return null;
  const syncing = progress !== null && Date.now() - progress.at < CUT_SHORT_MS;
  const { label, title } = syncText(data, last, new Date());
  return (
    <button type="button" title={title} onClick={() => void openCanvas(syncing).catch(console.error)}>
      {syncing ? `Syncing ${Math.min(progress.done + 1, progress.total)} of ${progress.total}` : label}
    </button>
  );
}

/** Puts the button in the bar at the top, which is the same on every page. */
export const showSyncButton = () => createRoot(document.querySelector('#sync')!).render(<SyncButton />);
