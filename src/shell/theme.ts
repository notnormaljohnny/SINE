import { createContext, useContext, useLayoutEffect, useState } from 'react';

export type Theme = 'dark' | 'light';
export const PREFERENCES_KEY = 'sine.preferences.v1';
export const ThemeContext = createContext<Theme>('dark');

function loadTheme(): Theme {
  try {
    const saved = JSON.parse(
      window.localStorage.getItem(PREFERENCES_KEY) ?? 'null',
    );
    if (saved?.version === 1 && saved.theme === 'light') return 'light';
  } catch {
    // Theme selection is available for this session even without storage.
  }
  return 'dark';
}

export function useAppearance() {
  const [theme, setTheme] = useState(loadTheme);
  const [saved, setSaved] = useState(true);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#ffffff' : '#101c2c');
  }, [theme]);

  function chooseTheme(next: Theme) {
    setTheme(next);
    try {
      window.localStorage.setItem(
        PREFERENCES_KEY,
        JSON.stringify({ version: 1, theme: next }),
      );
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }

  return { theme, saved, chooseTheme };
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function chartPalette() {
  const style = getComputedStyle(document.documentElement);
  return (token: string) => style.getPropertyValue(`--${token}`).trim();
}
