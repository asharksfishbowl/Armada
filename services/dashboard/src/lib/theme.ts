/** Light and dark theme selection for the dashboard. */

export type ThemeName = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'armada-theme';

export function isThemeName(value: string | null): value is ThemeName {
  return value === 'dark' || value === 'light';
}

/** Stored choice wins. Otherwise the console follows the system preference, defaulting to dark. */
export function resolveTheme(stored: string | null, prefersLight: boolean): ThemeName {
  if (isThemeName(stored)) return stored;
  return prefersLight ? 'light' : 'dark';
}

export function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  window.dispatchEvent(new Event('armada-theme'));
}
