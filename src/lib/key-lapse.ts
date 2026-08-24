/**
 * What the browser says to a visitor whose key the server has forgotten.
 *
 * `src/lib/session.ts` holds every visitor key in a `Map` in the memory of the
 * process, which section 6 of mvp.md requires: a key on disk is a key in a
 * backup. So every restart of the container drops every key, and a deploy is a
 * restart. What survives is the session cookie, for seven days, and every node
 * and image in SQLite.
 *
 * The visitor therefore comes back to a sheet full of their own frames, beside
 * a panel that asks for a key in the words it uses for a first visit, and any
 * generation is answered 401. Issue #17 is that silence. Nothing was wrong with
 * the server — only the words were missing.
 *
 * The rule lives here, away from React, for the reason `src/lib/key-outcome.ts`
 * and `src/lib/frame-view.ts` give: it is the part worth a test, and a module
 * with no React import runs under the node test environment the project has.
 * A panel draws this and decides nothing.
 */
import type { SheetRead } from './use-frames';

/** One note, ready to draw. The three fields are the three of a failed key
 *  outcome, so the panel draws both blocks the same way. */
export interface KeyLapse {
  /** A short label above the message. */
  label: string;
  /** What happened, and why it always happens. */
  message: string;
  /** What is safe, and what the visitor does next. */
  hint: string;
}

/**
 * The words.
 *
 * They are a module constant and not a fresh object, so the browser hands the
 * row the same reference on every render and nothing draws again for it.
 *
 * Issue #23 splits where they are drawn, and splits nothing else. The row above
 * the columns carries the label and the hint, which say what happened and what
 * to do in one line. The key page carries the message as well, because that is
 * where the visitor is asked to paste again and the reason belongs beside the
 * request it explains.
 *
 * The tone is mvp.md section 4.1 and gate 5. The restart is an ordinary event
 * of a design that was chosen on purpose, so the note reports it and blames
 * nobody. It says the frames are safe in the same breath, because the fear the
 * empty panel creates is that they are not.
 */
export const LAPSE: KeyLapse = {
  label: 'Key needed again',
  message:
    'The server restarted and lost your key. It holds a key in memory only, '
    + 'never on disk, so every restart loses it.',
  hint: 'Your frames are safe on the server. Paste the key again to make new frames.',
};

/**
 * The note for this sheet, or null.
 *
 * Three facts decide it, and the browser already holds all three. It is
 * derived on every render and never stored, so no flag can disagree with the
 * sheet and nothing has to be cleared when a key arrives.
 *
 * 1. `read` must be `ready`. A sheet that has not answered says nothing about
 *    frames, and a read that failed already says the opposite in the browser —
 *    "Your key is in the memory of the server and stays there" — which this
 *    note would contradict.
 * 2. `frames` counts the visitor's own frames. A visitor with none has lost
 *    nothing, and a first visit must never read this.
 * 3. `hasKey` must be false. The moment a key is accepted the note goes, in the
 *    same beat as everything else the browser derives from that fact.
 *
 * Demo mode needs no test of its own. It is `own.length === 0 && !hasKey`, so
 * `frames > 0` excludes it by construction.
 */
export function keyLapse(read: SheetRead, frames: number, hasKey: boolean): KeyLapse | null {
  if (read !== 'ready' || hasKey || frames <= 0) return null;
  return LAPSE;
}
