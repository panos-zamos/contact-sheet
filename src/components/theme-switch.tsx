'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  THEME_ATTR, flip, localStore, themeFrom, themeOf, writeTheme, type Theme,
} from '@/lib/theme';

/*
  The palette switch, issue #26.

  It writes one attribute on `<html>` and one entry in `localStorage`, and
  everything else follows from the stylesheet. `src/lib/theme.ts` holds every
  rule and this file holds the DOM.

  Two properties are worth reading twice.

  1. **The name never changes.** The button is a toggle called `Dark theme`,
     and `aria-pressed` carries the state. A label that reads `Switch to light`
     would be different words on the server and in the browser, which is a
     hydration mismatch and a visible flip of the drawn text.
  2. **The state is drawn in CSS.** Both glyphs are in the markup and the
     palette blocks of `globals.css` choose between them, in the same three arms
     that choose the colours. A rule keyed on the attribute alone would leave a
     visitor on a light system, who carries no attribute at all, with the wrong
     glyph.
*/

/** The query the palette follows when nothing was chosen. `globals.css` asks
 *  the complement of it, because the stylesheet defaults to dark and names the
 *  light case. */
const DARK_SYSTEM = '(prefers-color-scheme: dark)';

/** Every mounted switch. A press changes an attribute and not React state, so
 *  the subscription below has to be told. */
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

/** The palette on the screen: the attribute when one is set, and the system
 *  answer when none is. It is the rule of the stylesheet, read back from the
 *  DOM, so the pressed state and the colours can never disagree. */
function drawnTheme(): Theme {
  return themeFrom(
    themeOf(document.documentElement.getAttribute(THEME_ATTR)),
    window.matchMedia(DARK_SYSTEM).matches,
  );
}

const isDark = (): boolean | null => drawnTheme() === 'dark';

/** The server knows nothing about this browser, so the prerendered button
 *  carries no pressed state at all. A guess here would be wrong for half the
 *  visitors and would have to be corrected after hydration. */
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
      {/* The moon means the dark palette is on, and the sun means the light one
          is. Both are decoration: the accessible name and the pressed state say
          the same thing to a screen reader. */}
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
