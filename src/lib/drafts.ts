/** One typed prompt for each frame. A map is never changed in place: every
 *  function answers a new map, or the one it was given when nothing moved,
 *  which is what React reads to decide whether to draw again. */

export type Drafts = ReadonlyMap<string, string>;

export const NO_DRAFTS: Drafts = new Map();

/** The key on an empty sheet, where there is no frame to name. The `@` cannot
 *  collide: `src/lib/ids.ts` mints a node id as `n_` and base64url. */
export const NEW_SHEET = '@new';

export function draftKey(selectedId: string | null): string {
  return selectedId ?? NEW_SHEET;
}

export function draftOf(drafts: Drafts, key: string): string {
  return drafts.get(key) ?? '';
}

/** An empty value removes the entry, and an unchanged one answers the same
 *  map. */
export function writeDraft(drafts: Drafts, key: string, value: string): Drafts {
  const held = drafts.get(key);
  if (value === '') {
    if (held === undefined) return drafts;
    const next = new Map(drafts);
    next.delete(key);
    return next;
  }
  if (held === value) return drafts;
  const next = new Map(drafts);
  next.set(key, value);
  return next;
}

export function carryDraft(drafts: Drafts, from: string, to: string): Drafts {
  const held = drafts.get(from);
  if (held === undefined || held === '') return NO_DRAFTS;
  return new Map([[to, held]]);
}
