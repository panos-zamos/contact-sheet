/** What the browser says to a visitor whose key the server has forgotten. Keys
 *  live in process memory, so every restart drops them while the cookie and the
 *  rows stay. */
import type { SheetRead } from './use-frames';

export interface KeyLapse {
  label: string;
  message: string;
  hint: string;
}

/** A module constant, so the row gets the same reference on every render. */
export const LAPSE: KeyLapse = {
  label: 'Key needed again',
  message:
    'The server restarted and lost your key. It holds a key in memory only, '
    + 'never on disk, so every restart loses it.',
  hint: 'Your frames are safe on the server. Paste the key again to make new frames.',
};

/** Derived on every render and never stored, so no flag can disagree with the
 *  sheet. `frames` counts the visitor's own, which excludes demo mode. */
export function keyLapse(read: SheetRead, frames: number, hasKey: boolean): KeyLapse | null {
  if (read !== 'ready' || hasKey || frames <= 0) return null;
  return LAPSE;
}
