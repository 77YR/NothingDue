import { useEffect, useState } from 'react';

/** Colors for each are in newtab.css. */
export const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'pine', label: 'Deep Pine' },
  { value: 'midnight', label: 'Midnight Blue' },
  { value: 'mocha', label: 'Mocha' },
];

const KEY = 'theme';
/** Until the student chooses, light or dark as the computer is set. */
const read = () => {
  const saved = localStorage.getItem(KEY)?.replace('sage-', ''); // The first names were sage-light and sage-dark.
  if (THEMES.some((t) => t.value === saved)) return saved!;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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
