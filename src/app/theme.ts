import { useEffect, useState } from 'react';

/** Colors for each are in newtab.css. */
export const THEMES = [
  { value: 'system', label: 'Match my computer' },
  { value: 'sage-light', label: 'Sage & Paper, light' },
  { value: 'sage-dark', label: 'Sage & Paper, dark' },
  { value: 'pine', label: 'Deep Pine & Slate' },
  { value: 'mocha', label: 'Warm Mocha' },
  { value: 'midnight', label: 'Collegiate Midnight' },
];

const KEY = 'theme';
const read = () => {
  const saved = localStorage.getItem(KEY);
  return THEMES.some((t) => t.value === saved) ? saved! : 'system';
};
const show = (theme: string) => { document.documentElement.dataset.theme = theme; };

/** Call before the first render, so the page never flashes the wrong colors. */
export const showSavedTheme = () => show(read());

export function useTheme(): [string, (theme: string) => void] {
  const [theme, setTheme] = useState(read);
  useEffect(() => show(theme), [theme]);
  useEffect(() => {
    const onChange = () => setTheme(read()); // Changed in another open page.
    window.addEventListener('storage', onChange);
    return () => window.removeEventListener('storage', onChange);
  }, []);
  return [theme, (next) => { localStorage.setItem(KEY, next); setTheme(next); }];
}
