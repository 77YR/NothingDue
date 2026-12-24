import { UPDATED_CHANNEL } from './channel';
import { openStore, saveResult } from './store';
import { parseReadResult } from './validate';

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  save(message, sender).then(
    (saved) => respond({ saved }),
    (error) => {
      console.error('Canvas cache: save failed', error);
      respond({ saved: false });
    },
  );
  return true;
});

async function save(message: unknown, sender: chrome.runtime.MessageSender): Promise<boolean> {
  // Trust where the browser says a message came from, not what the message claims.
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url) return false;
  const url = new URL(sender.url);
  const outcome = parseReadResult(message);
  if (url.origin !== CANVAS_ORIGIN || !outcome) return false;
  const target = outcome.ok ? outcome.read : outcome;
  const courseId = 'courseId' in target ? target.courseId : null;
  const pageCourseId = /^\/courses\/(\d+)\/grades/.exec(url.pathname)?.[1] ?? null;
  if (courseId !== pageCourseId) return false;

  const db = await openStore();
  try {
    await saveResult(db, CANVAS_ORIGIN, outcome, new Date().toISOString());
  } finally {
    db.close();
  }
  const channel = new BroadcastChannel(UPDATED_CHANNEL);
  channel.postMessage(null);
  channel.close();
  return true;
}

// Some browsers, such as Zen, do not show New Tab pages by default. The toolbar button always works.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
});
