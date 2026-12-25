import { createRoot } from 'react-dom/client';
import { WorkPage } from './app/work-page';
import { showSyncButton } from './app/sync-button';
import { showSavedTheme } from './app/theme';

showSavedTheme();
showSyncButton();
createRoot(document.querySelector('main')!).render(<WorkPage />);
