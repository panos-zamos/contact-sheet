'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  THEME_ATTR, flip, localStore, themeFrom, themeOf, writeTheme, type Theme,
} from '@/lib/theme';

/*
  The palette switch. `src/lib/theme.ts` holds every rule.

  THE NAME NEVER CHANGES, and `aria-pressed` carries the state: a label reading
  `Switch to light` would be different words on the server and in the browser.
  THE STATE IS DRAWN IN CSS, in the same three arms of globals.css that choose
  the colours — a rule keyed on the attribute alone would leave a visitor on a
  light system, who carries no attribute, with the wrong glyph.
*/

const DARK_SYSTEM = '(prefers-color-scheme: dark)';

/** A press changes an attribute and not React state. */
const watchers = new Set<() => void>();

function subscribe(fire: () => void) {
  watchers.add(fire);
  const media = window.matchMedia(DARK_SYSTEM);
  media.addEventListener('change', fire);
  return () => {
    watchers.delete(fire);
    media.removeEventListener('change', fire);
  };
}

/** Read back from the DOM, so the pressed state and the colours agree. */
function drawnTheme(): Theme {
  return themeFrom(
    themeOf(document.documentElement.getAttribute(THEME_ATTR)),
    window.matchMedia(DARK_SYSTEM).matches,
  );
}

const isDark = (): boolean | null => drawnTheme() === 'dark';

/** The prerendered button carries no pressed state: a guess would be wrong
 *  for half the visitors. */
const unknown = (): boolean | null => null;

export function ThemeSwitch() {
  const dark = useSyncExternalStore(subscribe, isDark, unknown);

  const press = useCallback(() => {
    const next = flip(drawnTheme());
    document.documentElement.setAttribute(THEME_ATTR, next);
    writeTheme(localStore(), next);
    for (const fire of watchers) fire();
  }, []);

  return (
    <button
      type="button"
      onClick={press}
      aria-pressed={dark ?? undefined}
      aria-label="Dark theme"
      className="theme-switch"
    >
      <svg className="theme-moon" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M10.4 7.4A4.9 4.9 0 0 1 4.6 1.6 4.6 4.6 0 1 0 10.4 7.4Z" />
      </svg>
      <svg className="theme-sun" viewBox="0 0 12 12" aria-hidden="true">
        <circle cx="6" cy="6" r="2.4" />
        <path
          d="M6 0.8V2.2M6 9.8V11.2M0.8 6H2.2M9.8 6H11.2M2.32 2.32L3.31 3.31M8.69 8.69L9.68 9.68M9.68 2.32L8.69 3.31M3.31 8.69L2.32 9.68"
        />
      </svg>
    </button>
  );
}
