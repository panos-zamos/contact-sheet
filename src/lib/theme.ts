/**
 * The stylesheet carries the default: `globals.css` answers
 * `prefers-color-scheme` for a root with no `data-theme`, so a visitor who
 * never presses the switch needs no script and cannot see a flash. This module
 * carries only the override, which is why both pages prerender as static.
 */

/** `THEME_SCRIPT` reads this, so the script and the type below cannot name
 *  different things. There is no "follow the system" value. */
export const THEMES = ['light', 'dark'] as const;

export type Theme = (typeof THEMES)[number];

export const THEME_ATTR = 'data-theme';

/** The version is in the name, so a later shape cannot be read as this one. */
export const THEME_KEY = 'cs.theme.v1';

/** Both the store and the attribute come from outside. */
export function themeOf(raw: string | null): Theme | null {
  return THEMES.find((name) => name === raw) ?? null;
}

export function themeFrom(stored: Theme | null, systemPrefersDark: boolean): Theme {
  return stored ?? (systemPrefersDark ? 'dark' : 'light');
}

export function flip(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

/** An interface and not the DOM type, so a test can hand in a store that
 *  throws. A browser with site data blocked throws on the property itself. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** `localStorage`: a palette must survive a new tab. */
export function localStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** On a press and never on a load, so a visitor who has not chosen stores
 *  nothing and keeps following their system. */
export function writeTheme(store: Store | null, theme: Theme): void {
  if (!store) return;
  try {
    store.setItem(THEME_KEY, theme);
  } catch {
  }
}

/** It applies a stored choice and nothing else. IT MUST STAY A PLAIN
 *  SYNCHRONOUS SCRIPT: `async`, `defer` and `type="module"` all move it after
 *  the first paint, which is the flash it exists to prevent. */
export const THEME_SCRIPT =
  `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});`
  + `if(${JSON.stringify(THEMES)}.indexOf(t)>-1)`
  + `document.documentElement.setAttribute(${JSON.stringify(THEME_ATTR)},t)}`
  + 'catch(e){}';
