import { UPDATED_CHANNEL } from './channel';
import { openStore, saveResult } from './store';
import { report, syncIfDue } from './sync-run';
import { isId, parseReadResult } from './validate';

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  receive(message, sender).then(
    (saved) => respond({ saved }),
    (error) => {
      console.error('Nothing Due: page not saved', error);
      report(sender.tab?.id, 'missed');
      respond({ saved: false });
    },
  );
  return true;
});

async function receive(message: unknown, sender: chrome.runtime.MessageSender): Promise<boolean> {
  const userId = (message as { signedInAs?: unknown } | null)?.signedInAs;
  if (userId === undefined) {
    const saved = await save(message, sender);
    const { ok, userId: reader } = (message ?? {}) as { ok?: boolean; userId?: string | null };
    // Canvas can ask for a sign-in at the page's own address, and then nobody's page was read.
    report(sender.tab?.id, saved && ok ? 'read' : ok === false && !reader ? 'signed-out' : 'missed');
    return saved;
  }
  if (!isId(userId) || !fromCanvas(sender)) return false;
  // Canvas sent a tab of the sync to some other page, as it does when a course has no Grades page.
  report(sender.tab?.id, 'missed');
  // A private window has its own sign-in, which the tabs of a sync would not have.
  if (!sender.tab?.incognito) await syncIfDue(userId);
  return false;
}

/** Trusts where the browser says a message came from, not what the message claims. */
const fromCanvas = (sender: chrome.runtime.MessageSender): sender is chrome.runtime.MessageSender & { url: string } =>
  sender.id === chrome.runtime.id && sender.frameId === 0 && !!sender.url && new URL(sender.url).origin === CANVAS_ORIGIN;

async function save(message: unknown, sender: chrome.runtime.MessageSender): Promise<boolean> {
  if (!fromCanvas(sender)) return false;
  const url = new URL(sender.url);
  const outcome = parseReadResult(message);
  if (!outcome) return false;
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

// The toolbar button is how the workspace opens. The browser's own New Tab page is left alone.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
});
