/**
 * One typed prompt for each frame.
 *
 * Slice 5 lifted the typed prompt out of the composer and into the browser,
 * because the composer sits under the selected card and remounts every time
 * the selection moves. One string for the whole browser fixed that and made a
 * second defect: the words typed under frame 004 were in the field of frame
 * 007 as well, ready to go to the wrong parent. See issue #16.
 *
 * A map from node id to string fixes both. The map still lives in the browser,
 * so a remount loses nothing, and the composer reads the one entry that
 * belongs to the frame under it.
 *
 * This module imports nothing, the way `src/lib/node.ts` imports nothing. It
 * holds no React and no DOM, so every rule below is testable on its own.
 *
 * A map is never changed in place. Every function answers a new map, or the
 * one it was given when nothing moved, which is what React needs to decide
 * whether to draw again.
 */

/** What the browser holds: one draft for each frame that has one. */
export type Drafts = ReadonlyMap<string, string>;

/** The map a page starts with. */
export const NO_DRAFTS: Drafts = new Map();

/**
 * The key of the composer on an empty sheet, where there is no frame to name.
 *
 * The `@` matches `SYNTHETIC_ROOT` in src/lib/miller.ts, and it is what makes
 * the key safe: `src/lib/ids.ts` mints a node id as `n_` and base64url, whose
 * alphabet is letters, digits, `-` and `_`. So no frame can ever carry this
 * name. A test holds that.
 */
export const NEW_SHEET = '@new';

/** The key of the composer the visitor is typing in. */
export function draftKey(selectedId: string | null): string {
  return selectedId ?? NEW_SHEET;
}

/** What is in that field. A frame with no draft answers the empty string. */
export function draftOf(drafts: Drafts, key: string): string {
  return drafts.get(key) ?? '';
}

/**
 * The field changed.
 *
 * An empty value removes the entry rather than storing an empty string, so a
 * frame that was cleared and a frame that was never typed in are the same
 * thing. A value that is already there answers the same map, so a keystroke
 * that changes nothing draws nothing.
 */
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

/**
 * One draft moves to a new key and every other draft goes.
 *
 * This is the demo sheet handing over to the visitor's own empty one. Slice 8
 * decision 4 says the words typed in demo mode are still in the field after
 * the key is accepted, and the demo frames are gone by then, so the draft has
 * to move with the visitor. Every other demo draft names a frame that cannot
 * come back — demo mode is derived, and a key is a one-way door.
 */
export function carryDraft(drafts: Drafts, from: string, to: string): Drafts {
  const held = drafts.get(from);
  if (held === undefined || held === '') return NO_DRAFTS;
  return new Map([[to, held]]);
}
