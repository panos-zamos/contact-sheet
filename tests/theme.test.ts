import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  THEMES, THEME_ATTR, THEME_KEY, THEME_SCRIPT, flip, themeFrom, themeOf,
  writeTheme, type Store, type Theme,
} from '@/lib/theme';

/** A store that holds what it is given. */
function fakeStore(): Store & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => { held.set(key, value); },
  };
}

/** A store that refuses every call, the way a full one does. */
const brokenStore: Store = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
};

/**
 * Runs the inline script the way a browser runs it, against a `document` and a
 * `localStorage` of our own.
 *
 * `node:vm` and not `new Function`, because one of the cases below is a browser
 * that throws when the script touches `localStorage` at all. A parameter cannot
 * do that. A context property with a getter can, which is the real shape.
 */
function runScript(store: PropertyDescriptor): string | null {
  let set: string | null = null;
  const context: Record<string, unknown> = {
    document: { documentElement: { setAttribute: (_: string, value: string) => { set = value; } } },
  };
  Object.defineProperty(context, 'localStorage', store);
  vm.runInNewContext(THEME_SCRIPT, vm.createContext(context));
  return set;
}

/** A browser that answers the given value for the theme key. */
const holding = (value: string | null): PropertyDescriptor => ({
  value: { getItem: (key: string) => (key === THEME_KEY ? value : null) },
});

describe('themeOf', () => {
  it('reads the two palette names', () => {
    expect(themeOf('light')).toBe('light');
    expect(themeOf('dark')).toBe('dark');
  });

  it('answers null for anything else, so a hand-written entry decides nothing', () => {
    for (const raw of [null, '', 'DARK', 'system', 'auto', '{"theme":"light"}']) {
      expect(themeOf(raw)).toBeNull();
    }
  });
});

describe('themeFrom', () => {
  it('follows the system when nothing was chosen', () => {
    expect(themeFrom(null, true)).toBe('dark');
    expect(themeFrom(null, false)).toBe('light');
  });

  it('holds a choice above the system, in both directions', () => {
    expect(themeFrom('light', true)).toBe('light');
    expect(themeFrom('dark', false)).toBe('dark');
  });
});

describe('flip', () => {
  it('answers the other palette', () => {
    expect(flip('dark')).toBe('light');
    expect(flip('light')).toBe('dark');
  });

  it('comes back to where it started after two presses', () => {
    for (const theme of THEMES) expect(flip(flip(theme))).toBe(theme);
  });
});

describe('writeTheme', () => {
  it('keeps the choice under the versioned key', () => {
    const store = fakeStore();
    writeTheme(store, 'light');
    expect(store.held.get(THEME_KEY)).toBe('light');
    expect(THEME_KEY).toBe('cs.theme.v1');
  });

  it('writes over an earlier choice', () => {
    const store = fakeStore();
    writeTheme(store, 'light');
    writeTheme(store, 'dark');
    expect([...store.held]).toEqual([[THEME_KEY, 'dark']]);
  });

  it('says nothing when there is no store, and when the store refuses', () => {
    expect(() => writeTheme(null, 'dark')).not.toThrow();
    expect(() => writeTheme(brokenStore, 'dark')).not.toThrow();
  });

  it('round-trips through themeOf, so what is written can be read back', () => {
    const store = fakeStore();
    for (const theme of THEMES) {
      writeTheme(store, theme);
      expect(themeOf(store.held.get(THEME_KEY) ?? null)).toBe(theme as Theme);
    }
  });
});

describe('THEME_SCRIPT', () => {
  it('applies a stored choice, in both directions', () => {
    expect(runScript(holding('light'))).toBe('light');
    expect(runScript(holding('dark'))).toBe('dark');
  });

  it('sets no attribute when nothing was chosen, so the stylesheet decides', () => {
    expect(runScript(holding(null))).toBeNull();
  });

  it('sets no attribute for a value it does not know', () => {
    for (const raw of ['', 'system', 'Dark', 'light dark']) {
      expect(runScript(holding(raw))).toBeNull();
    }
  });

  it('survives a browser that throws when the script reads the store', () => {
    // Site data blocked. The property itself throws, not the call.
    const blocked: PropertyDescriptor = { get() { throw new Error('blocked'); } };
    expect(() => runScript(blocked)).not.toThrow();
    expect(runScript(blocked)).toBeNull();
  });

  it('survives a store that throws on the call', () => {
    expect(runScript({ value: brokenStore })).toBeNull();
  });

  it('carries the key and the attribute of this module, so it cannot drift', () => {
    expect(THEME_SCRIPT).toContain(JSON.stringify(THEME_KEY));
    expect(THEME_SCRIPT).toContain(JSON.stringify(THEME_ATTR));
    for (const theme of THEMES) expect(THEME_SCRIPT).toContain(`"${theme}"`);
  });

  it('stays synchronous and small, and closes no script tag', () => {
    // The head embeds it as written. A `</script>` inside would end the tag,
    // and a newline would only make the head harder to read.
    expect(THEME_SCRIPT).not.toContain('</script>');
    expect(THEME_SCRIPT).not.toContain('\n');
    expect(THEME_SCRIPT.length).toBeLessThan(200);
  });
});
