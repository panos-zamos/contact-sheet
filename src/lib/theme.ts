/**
 * Which palette the page draws, issue #26.
 *
 * The rule is split between the stylesheet and this module, and the split is
 * what makes the first paint correct.
 *
 * **The stylesheet carries the default.** `src/app/globals.css` maps the dark
 * tokens on `:root`, and maps the light tokens again under
 * `@media (prefers-color-scheme: light)` for a root that does not carry
 * `data-theme="dark"`. A visitor who never presses the switch therefore reads
 * their own system palette out of the stylesheet. No script runs before that
 * paint, so no flash can happen. Both pages prerender as static and neither one
 * needs to know who is asking.
 *
 * **This module carries the override.** A visitor who presses the switch has
 * made a choice, and a choice must beat the system. `THEME_SCRIPT` reads that
 * choice out of `localStorage` and puts it on the `<html>` element before the
 * body parses, which is the one script on the one path that needs it.
 *
 * Every rule below is pure, so the inline script and the React control cannot
 * disagree about what a stored value means. `src/components/theme-switch.tsx`
 * holds the DOM part and decides nothing.
 *
 * The module imports nothing.
 */

/**
 * The two palettes, as data.
 *
 * `THEME_SCRIPT` reads this array, so the inline script and the type below can
 * never name different things.
 *
 * There is no third value. A visitor who presses once is pinned to their choice
 * until they press again, and nothing takes them back to "follow the system".
 * That is a real cost and it is the cost of two states — see the trace.
 */
export const THEMES = ['light', 'dark'] as const;

export type Theme = (typeof THEMES)[number];

/** The attribute that carries an explicit choice. The stylesheet reads it, the
 *  script and the switch write it, and nothing else touches it. */
export const THEME_ATTR = 'data-theme';

/** The one name in the store. The version is in it, so a later shape can never
 *  be read as this one. Same rule as `HANDOFF_KEY` in `src/lib/handoff.ts`. */
export const THEME_KEY = 'cs.theme.v1';

/** Whether a value names a palette, and not a string a visitor put in the store
 *  by hand. It reads the attribute as well as the store, because both carry the
 *  same word and both come from outside this code. */
export function themeOf(raw: string | null): Theme | null {
  return THEMES.find((name) => name === raw) ?? null;
}

/**
 * The palette that is drawn.
 *
 * It is the whole rule in one line: a stored choice wins, and the system
 * answers for everybody else. The stylesheet applies the same rule in CSS, and
 * the switch reads it back through this function, so the pressed state of the
 * control and the colours on the screen come from one place.
 */
export function themeFrom(stored: Theme | null, systemPrefersDark: boolean): Theme {
  return stored ?? (systemPrefersDark ? 'dark' : 'light');
}

/** The palette a press lands on. */
export function flip(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

/**
 * The part of `localStorage` this module uses.
 *
 * It is an interface and not the DOM type, so a test can hand in a map, and a
 * store that throws on every call. Both happen: a browser with site data
 * blocked throws on the property itself and not on the call.
 */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * The store of this browser, or null where there is none.
 *
 * `localStorage` and not `sessionStorage`, which is what `src/lib/handoff.ts`
 * uses. A trip to the key page is one tab and one visit. A palette is a
 * preference, and a preference that a new tab forgets is not one.
 */
export function localStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Keeps the choice.
 *
 * It is called on a press and never on a load, so a visitor who has not chosen
 * stores nothing and keeps following their system. A store that refuses loses
 * the choice at the next page load and nothing else, so the failure is
 * swallowed and the switch still works for this page.
 */
export function writeTheme(store: Store | null, theme: Theme): void {
  if (!store) return;
  try {
    store.setItem(THEME_KEY, theme);
  } catch {
    // A full or blocked store. There is nothing to say and nothing to undo.
  }
}

/**
 * The script that runs before the first paint.
 *
 * It applies a stored choice and does nothing else. It asks no media query and
 * it sets no attribute for a visitor who has not chosen, because the stylesheet
 * already draws the right palette for that visitor. Every name in it comes from
 * a constant above, so the script cannot drift from the module.
 *
 * `src/app/layout.tsx` puts this in the head of both pages as a plain
 * synchronous script. It must stay small and it must stay blocking: `async`,
 * `defer` or `type="module"` would all move it after the first paint, which is
 * the one thing this issue exists to prevent.
 */
export const THEME_SCRIPT =
  `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});`
  + `if(${JSON.stringify(THEMES)}.indexOf(t)>-1)`
  + `document.documentElement.setAttribute(${JSON.stringify(THEME_ATTR)},t)}`
  + 'catch(e){}';
