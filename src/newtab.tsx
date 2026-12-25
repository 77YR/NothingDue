import { createRoot } from 'react-dom/client';
import { showSyncButton } from './app/sync-button';
import { showSavedTheme } from './app/theme';
import { App } from './app/workspace';
import './newtab.css';
import './styles/today.css';
import './styles/changes.css';
import './styles/work.css';
import './styles/details.css';
import './styles/links.css';

showSavedTheme();
showSyncButton();
const main = document.querySelector('main')!;
createRoot(main).render(<App />);

/** Firefox lets the user withhold or remove site access, and then no page can be read. */
async function offerAccess(): Promise<void> {
  if (BROWSER !== 'firefox') return;
  const { protocol, hostname } = new URL(CANVAS_ORIGIN);
  const access = { origins: [`${protocol}//${hostname}/*`] };
  if (await chrome.permissions.contains(access)) return;
  const button = document.createElement('button');
  button.textContent = 'Allow access';
  const notice = document.createElement('p');
  notice.append('Firefox is blocking access to your Canvas site, so pages cannot be read. ', button);
  button.addEventListener('click', async () => {
    if (await chrome.permissions.request(access)) notice.remove();
  });
  main.before(notice);
}
offerAccess().catch(console.error);
