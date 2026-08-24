import { describe, expect, it } from 'vitest';
import { NEW_SHEET, NO_DRAFTS } from '@/lib/drafts';
import {
  HANDOFF_KEY, NO_HANDOFF, accept, clear, decode, departure, encode, read,
  sessionStore, stash, type Handoff, type Store,
} from '@/lib/handoff';

/** Two frames of the drawn tree, as the other draft tests name them. */
const A = 'n_WhJsl_8dYhApWxhh';
const B = 'n_I8bsxrEuAwin2n7S';

/** A store that holds what it is given. */
function fakeStore(): Store & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => { held.set(key, value); },
    removeItem: (key) => { held.delete(key); },
  };
}

/** A store that refuses every call, the way a browser with site data blocked
 *  does. Nothing here may throw out of the module. */
const brokenStore: Store = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
  removeItem() { throw new Error('blocked'); },
};

describe('departure', () => {
  it('records the field the visitor left, and every draft', () => {
    const drafts = new Map([[A, 'a red enamel coffee pot'], [B, 'deep blue']]);
    const trip = departure('demo', A, drafts);
    expect(trip.from).toBe('demo');
    expect(trip.active).toBe(A);
    expect(trip.drafts).toBe(drafts);
    expect(trip.accepted).toBeNull();
  });
});

describe('accept', () => {
  it('carries the one draft of the example sheet to the empty one', () => {
    const trip = departure('demo', A, new Map([[A, 'a red enamel coffee pot'], [B, 'deep blue']]));
    const after = accept(trip, { credits: 28.5, resumed: 0 });
    // Every demo frame goes with the demo tree, so no draft may name one.
    expect([...after.drafts]).toEqual([[NEW_SHEET, 'a red enamel coffee pot']]);
  });

  it('keeps every draft when the frames stay', () => {
    const drafts = new Map([[A, 'one'], [B, 'two']]);
    for (const from of ['lapse', 'replace'] as const) {
      const after = accept(departure(from, A, drafts), { credits: 1, resumed: 0 });
      expect(after.drafts).toBe(drafts);
    }
  });

  it('answers no drafts when the visitor typed nothing in demo mode', () => {
    const after = accept(departure('demo', A, NO_DRAFTS), { credits: 1, resumed: 0 });
    expect([...after.drafts]).toEqual([]);
  });

  it('records the balance and the frames that poll again', () => {
    const after = accept(departure('lapse', A, NO_DRAFTS), { credits: 28.5, resumed: 3 });
    expect(after.accepted).toEqual({ credits: 28.5, resumed: 3 });
    expect(after.from).toBe('lapse');
  });
});

describe('encode and decode', () => {
  it('carry a trip back whole', () => {
    const trip = accept(
      departure('demo', A, new Map([[A, 'a red enamel coffee pot']])),
      { credits: 28.5, resumed: 2 },
    );
    const back = decode(encode(trip));
    expect(back.from).toBe('demo');
    expect(back.active).toBe(A);
    expect([...back.drafts]).toEqual([[NEW_SHEET, 'a red enamel coffee pot']]);
    expect(back.accepted).toEqual({ credits: 28.5, resumed: 2 });
  });

  it('write four fields and no fifth', () => {
    // The key must never reach a store, and a field that is never written is
    // one way it cannot. See mvp.md section 6.
    const written = JSON.parse(encode(departure('demo', A, NO_DRAFTS))) as Record<string, unknown>;
    expect(Object.keys(written).sort()).toEqual(['accepted', 'active', 'drafts', 'from']);
  });

  it('drop every field the shape does not name', () => {
    const back = decode(JSON.stringify({
      from: 'demo', active: A, drafts: [], accepted: null, key: 'sk-a-key-that-must-not-ride',
    })) as Handoff & { key?: unknown };
    expect(back.key).toBeUndefined();
    expect(Object.keys(back).sort()).toEqual(['accepted', 'active', 'drafts', 'from']);
  });

  it('answer no trip for anything that is not one', () => {
    for (const raw of [null, '', 'not json', '7', '"a string"', 'null']) {
      expect(decode(raw)).toEqual(NO_HANDOFF);
    }
  });

  it('drop a departure that names nothing', () => {
    expect(decode(JSON.stringify({ from: 'somewhere else' })).from).toBeNull();
  });

  it('drop an outcome that is not two numbers', () => {
    for (const accepted of [{ credits: '28.5', resumed: 0 }, { credits: 1 }, 'yes', null]) {
      expect(decode(JSON.stringify({ accepted })).accepted).toBeNull();
    }
    expect(decode(JSON.stringify({ accepted: { credits: Infinity, resumed: 0 } })).accepted).toBeNull();
  });

  it('drop a draft that is not a pair of strings', () => {
    const back = decode(JSON.stringify({
      drafts: [[A, 'kept'], [B, 7], ['only one'], 'not a pair', [B, '']],
    }));
    expect([...back.drafts]).toEqual([[A, 'kept']]);
  });

  it('name the empty sheet when the field is missing', () => {
    expect(decode('{}').active).toBe(NEW_SHEET);
  });
});

describe('the store', () => {
  it('holds a trip under one name', () => {
    const store = fakeStore();
    stash(store, departure('demo', A, new Map([[A, 'words']])));
    expect([...store.held.keys()]).toEqual([HANDOFF_KEY]);
    expect([...read(store).drafts]).toEqual([[A, 'words']]);
  });

  it('leaves the trip where it is when it is read', () => {
    const store = fakeStore();
    stash(store, departure('replace', A, NO_DRAFTS));
    expect(read(store).from).toBe('replace');
    expect(read(store).from).toBe('replace');
  });

  it('ends the trip when it is cleared', () => {
    const store = fakeStore();
    stash(store, departure('demo', A, new Map([[A, 'words']])));
    expect(read(store).from).toBe('demo');
    clear(store);
    expect(store.held.size).toBe(0);
    expect(read(store)).toEqual(NO_HANDOFF);
  });

  it('answers no trip and throws nothing when there is no store', () => {
    expect(read(null)).toEqual(NO_HANDOFF);
    expect(() => clear(null)).not.toThrow();
    expect(() => stash(null, departure('demo', A, NO_DRAFTS))).not.toThrow();
  });

  it('answers no trip and throws nothing when the store refuses', () => {
    expect(read(brokenStore)).toEqual(NO_HANDOFF);
    expect(() => clear(brokenStore)).not.toThrow();
    expect(() => stash(brokenStore, departure('demo', A, NO_DRAFTS))).not.toThrow();
  });

  it('finds no store outside a browser', () => {
    // The test environment is node, so this is the server render of the sheet
    // and of the key page. Both must draw with no store and no throw.
    expect(sessionStore()).toBeNull();
  });
});
