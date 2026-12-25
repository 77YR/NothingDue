import { createRoot } from 'react-dom/client';
import { GradesPage } from './app/grades-page';
import { showSavedTheme } from './app/theme';

showSavedTheme();
createRoot(document.querySelector('main')!).render(<GradesPage />);
