import { createRoot } from 'react-dom/client';
import { WorkPage } from './app/work-page';
import { showSavedTheme } from './app/theme';

showSavedTheme();
createRoot(document.querySelector('main')!).render(<WorkPage />);
