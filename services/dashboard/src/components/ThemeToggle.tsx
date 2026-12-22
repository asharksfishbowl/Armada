import { useEffect, useState } from 'react';

import { Icon } from './Icon';
import { Tip } from './Tip';
import { THEME_STORAGE_KEY, applyTheme, resolveTheme, type ThemeName } from '../lib/theme';

function currentTheme(): ThemeName {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return resolveTheme(stored, window.matchMedia('(prefers-color-scheme: light)').matches);
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeName>('dark');

  useEffect(() => {
    const next = currentTheme();
    setTheme(next);
    applyTheme(next);
  }, []);

  const toggle = () => {
    const next: ThemeName = theme === 'dark' ? 'light' : 'dark';
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    setTheme(next);
    applyTheme(next);
  };

  return (
    <Tip text="Switch the console between the dark neon theme and the light ice theme." side="right">
      <button type="button" className="btn theme-toggle" onClick={toggle} aria-pressed={theme === 'light'}>
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        {theme === 'dark' ? 'Light theme' : 'Dark theme'}
      </button>
    </Tip>
  );
}
