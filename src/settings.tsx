import { createRoot } from 'react-dom/client';
import { Settings } from './app/settings';
import { showSavedTheme } from './app/theme';

showSavedTheme();
createRoot(document.querySelector('main')!).render(<Settings />);
