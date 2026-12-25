import { createRoot } from 'react-dom/client';
import { GradesPage } from './app/grades-page';
import { showSyncButton } from './app/sync-button';
import { showSavedTheme } from './app/theme';

showSavedTheme();
showSyncButton();
createRoot(document.querySelector('main')!).render(<GradesPage />);
