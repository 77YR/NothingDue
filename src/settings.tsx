import { createRoot } from 'react-dom/client';
import { Settings } from './app/settings';
import { showSyncButton } from './app/sync-button';
import { showSavedTheme } from './app/theme';

showSavedTheme();
showSyncButton();
createRoot(document.querySelector('main')!).render(<Settings />);
