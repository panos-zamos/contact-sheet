/**
 * What survives the trip to the key page: the drafts, and what the server said
 * when it took the key.
 *
 * **THE KEY ITSELF NEVER ENTERS THIS MODULE.** Nothing below has a field for
 * it, `decode` drops every field it does not know, and a test holds both.
 */
import { NEW_SHEET, NO_DRAFTS, carryDraft, type Drafts } from './drafts';

export const KEY_PAGE = '/key';

export type Departure =
  | 'demo'
  | 'lapse'
  | 'replace';

export interface Accepted {
  credits: number;
  resumed: number;
}

export interface Handoff {
  from: Departure | null;
  active: string;
  drafts: Drafts;
  accepted: Accepted | null;
}

export const NO_HANDOFF: Handoff = {
  from: null,
  active: NEW_SHEET,
  drafts: NO_DRAFTS,
  accepted: null,
};

/** The version is in the name, so a later shape cannot be read as this one. */
export const HANDOFF_KEY = 'cs.handoff.v1';

export function departure(from: Departure, active: string, drafts: Drafts): Handoff {
  return { from, active, drafts, accepted: null };
}

/** A visitor who leaves the example sheet keeps one draft, under the key of the
 *  empty sheet, because every demo frame is about to disappear and no draft may
 *  name one. A visitor who keeps their frames keeps every draft. */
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

/** An interface and not the DOM type, so a test can hand in a store that
 *  throws. A browser with site data blocked throws on the property itself. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** `sessionStorage` and not `localStorage`: nothing here should outlive the
 *  tab it was typed in. The read is in a `try` for the reason above. */
export function sessionStore(): Store | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function stash(store: Store | null, handoff: Handoff): void {
  if (!store) return;
  try {
    store.setItem(HANDOFF_KEY, encode(handoff));
  } catch {
  }
}

export function read(store: Store | null): Handoff {
  if (!store) return NO_HANDOFF;
  try {
    return decode(store.getItem(HANDOFF_KEY));
  } catch {
    return NO_HANDOFF;
  }
}

/** Reading and clearing are two functions on purpose: a read that also removed
 *  could not be made during a render, because React can run a render twice. */
export function clear(store: Store | null): void {
  if (!store) return;
  try {
    store.removeItem(HANDOFF_KEY);
  } catch {
  }
}
