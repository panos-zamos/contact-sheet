/**
 * What survives the trip to the key page.
 *
 * Issue #23 takes the key form out of the band above the columns and gives it
 * a page of its own. A page load drops every piece of client state, and two of
 * those pieces have to arrive on the other side:
 *
 * 1. **The draft.** Issue #16 carries what the visitor typed in demo mode
 *    across to their own empty sheet when the key is accepted. The words are in
 *    a React map that the navigation destroys, so the map makes the trip here.
 * 2. **The outcome.** The credit balance and the count of frames that started
 *    to poll again are known once, in the answer to the key. The row that
 *    reports them is on the sheet, one page load away.
 *
 * **The key itself never enters this module.** `mvp.md` section 6 holds it in
 * the memory of the server for the session and nowhere else, and the form reads
 * it once from the `FormData` of the submit. Nothing below has a field for it,
 * `decode` drops every field it does not know, and a test holds both.
 *
 * The module imports `src/lib/drafts.ts` and nothing else. It holds no React
 * and no DOM: every store below is a parameter, so the rules are testable and
 * `sessionStorage` is touched in one named place.
 */
import { NEW_SHEET, NO_DRAFTS, carryDraft, type Drafts } from './drafts';

/** The page that takes the key. It is named here because the row, the composer
 *  and the form all point at it, and one name keeps them together. */
export const KEY_PAGE = '/key';

/** Where the trip started. The row draws one of three states and each one
 *  leaves from a different place, so the key page can say why it was opened. */
export type Departure =
  /** The example sheet. The visitor has no key and no frames. */
  | 'demo'
  /** A sheet that kept its frames and lost its key, issue #17. */
  | 'lapse'
  /** A key is held and the visitor wants to use another one. */
  | 'replace';

/** What the server said when it took the key. Neither number is a secret, and
 *  neither one can be read again — `GET /api/nodes` answers whether a key is
 *  held and never what it is worth. */
export interface Accepted {
  credits: number;
  resumed: number;
}

/** One trip. It is written when the visitor leaves the sheet, read on the key
 *  page, written again when a key is accepted, and taken on arrival back. */
export interface Handoff {
  from: Departure | null;
  /** The field the visitor was typing in when they left. */
  active: string;
  /** Every draft on the sheet they left. */
  drafts: Drafts;
  /** Set by the key page, and only by it. */
  accepted: Accepted | null;
}

/** No trip is in progress. It is also the answer to anything that cannot be
 *  read, so a broken or empty store draws a first visit and never a fault. */
export const NO_HANDOFF: Handoff = {
  from: null,
  active: NEW_SHEET,
  drafts: NO_DRAFTS,
  accepted: null,
};

/** The one name in the store. The version is in it, so a later shape can never
 *  be read as this one. */
export const HANDOFF_KEY = 'cs.handoff.v1';

/** The visitor leaves the sheet for the key page. */
export function departure(from: Departure, active: string, drafts: Drafts): Handoff {
  return { from, active, drafts, accepted: null };
}

/**
 * The key was accepted.
 *
 * The draft rule is the one issue #16 fought for, moved here whole. A visitor
 * who leaves the example sheet gets one draft on the other side — the words
 * they were typing — under the key of the empty sheet, because every demo frame
 * is about to disappear and no draft may name one. A visitor who keeps their
 * frames keeps every draft, because every frame those drafts name is still
 * there.
 */
export function accept(handoff: Handoff, accepted: Accepted): Handoff {
  const drafts = handoff.from === 'demo'
    ? carryDraft(handoff.drafts, handoff.active, NEW_SHEET)
    : handoff.drafts;
  return { ...handoff, drafts, accepted };
}

export function encode(handoff: Handoff): string {
  return JSON.stringify({
    from: handoff.from,
    active: handoff.active,
    drafts: [...handoff.drafts],
    accepted: handoff.accepted,
  });
}

/** Whether a value is one of the three departures and not a string a visitor
 *  put in the store by hand. */
function departureOf(value: unknown): Departure | null {
  return value === 'demo' || value === 'lapse' || value === 'replace' ? value : null;
}

function acceptedOf(value: unknown): Accepted | null {
  if (typeof value !== 'object' || value === null) return null;
  const { credits, resumed } = value as { credits?: unknown; resumed?: unknown };
  if (typeof credits !== 'number' || typeof resumed !== 'number') return null;
  if (!Number.isFinite(credits) || !Number.isFinite(resumed)) return null;
  return { credits, resumed };
}

function draftsOf(value: unknown): Drafts {
  if (!Array.isArray(value)) return NO_DRAFTS;
  const pairs: [string, string][] = [];
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2) continue;
    const [key, text] = entry as [unknown, unknown];
    if (typeof key !== 'string' || typeof text !== 'string' || text === '') continue;
    pairs.push([key, text]);
  }
  return new Map(pairs);
}

/**
 * Reads one trip out of whatever the store held.
 *
 * Every field is tested and every field the shape does not name is dropped.
 * The store is the visitor's own browser and anybody can write to it, so this
 * function trusts the name of the entry and nothing inside it.
 */
export function decode(raw: string | null): Handoff {
  if (raw === null || raw === '') return NO_HANDOFF;
  let held: unknown;
  try {
    held = JSON.parse(raw);
  } catch {
    return NO_HANDOFF;
  }
  if (typeof held !== 'object' || held === null) return NO_HANDOFF;
  const { from, active, drafts, accepted } = held as Record<string, unknown>;
  return {
    from: departureOf(from),
    active: typeof active === 'string' ? active : NEW_SHEET,
    drafts: draftsOf(drafts),
    accepted: acceptedOf(accepted),
  };
}

/**
 * The part of `sessionStorage` this module uses.
 *
 * It is an interface and not the DOM type, so a test can hand in a map, and a
 * store that throws on every call. Both happen: a browser with site data
 * blocked throws on the first read of `sessionStorage` itself.
 */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The store of this browser, or null where there is none.
 *
 * `sessionStorage` and not `localStorage`. The trip is one tab and one visit,
 * which is the life of a session cookie in this app, and nothing here should
 * outlive the tab it was typed in.
 *
 * The read is in a `try`, because a browser that blocks site data throws on the
 * property itself and not on the call.
 */
export function sessionStore(): Store | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Writes the trip. A store that refuses loses the draft and nothing else, so
 *  the failure is swallowed and the visitor still gets their key page. */
export function stash(store: Store | null, handoff: Handoff): void {
  if (!store) return;
  try {
    store.setItem(HANDOFF_KEY, encode(handoff));
  } catch {
    // A full or blocked store. There is nothing to say and nothing to undo.
  }
}

/** Reads the trip and leaves it where it is. The key page reads it this way,
 *  because a visitor who cancels must still find their drafts on the sheet. */
export function read(store: Store | null): Handoff {
  if (!store) return NO_HANDOFF;
  try {
    return decode(store.getItem(HANDOFF_KEY));
  } catch {
    return NO_HANDOFF;
  }
}

/**
 * Ends the trip.
 *
 * The sheet reads the trip as it draws and clears it in an effect, so the words
 * are in the store for the length of one navigation and no longer. A reload
 * after that draws a plain sheet, which is what a reload drew before this page
 * existed.
 *
 * Reading and clearing are two functions on purpose. A read that also removed
 * could not be made during a render, and React can run a render twice — the
 * second one would find the entry gone.
 */
export function clear(store: Store | null): void {
  if (!store) return;
  try {
    store.removeItem(HANDOFF_KEY);
  } catch {
    // Nothing to say. The next departure writes over this entry anyway.
  }
}
