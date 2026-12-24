import { readPage } from './readers';

const outcome = readPage(document);
if (outcome) {
  chrome.runtime.sendMessage(outcome).catch((error) => console.warn('Canvas cache: page not saved', error));
}
