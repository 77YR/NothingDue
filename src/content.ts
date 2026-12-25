import { readPage } from './readers';
import { signedInAs } from './readers/page-data';

/** Runs on every Canvas page. It reads only the pages it knows, and says when someone is signed in. */
async function tell(): Promise<void> {
  const outcome = readPage(document);
  if (outcome) await chrome.runtime.sendMessage(outcome);
  const userId = signedInAs(document);
  if (userId) await chrome.runtime.sendMessage({ signedInAs: userId });
}
tell().catch((error) => console.warn('Nothing Due: page not saved', error));
