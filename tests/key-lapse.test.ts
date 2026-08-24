import { describe, expect, it } from 'vitest';
import { keyLapse } from '@/lib/key-lapse';
import type { SheetRead } from '@/lib/use-frames';

const EVERY_READ: SheetRead[] = ['reading', 'ready', 'failed'];

describe('keyLapse', () => {
  it('speaks for a sheet that kept its frames and lost its key', () => {
    // Issue #17 in one case. The container restarted, the cookie and the rows
    // survived, and the key in the memory of the server did not.
    const note = keyLapse('ready', 4, false);
    expect(note).not.toBeNull();
    expect(note?.label).toBe('Key needed again');
    expect(note?.message).toContain('restarted');
    expect(note?.hint).toContain('safe');
  });

  it('says nothing to a first-time visitor', () => {
    // No frames and no key is an ordinary first visit, and it is demo mode as
    // well: the browser derives that from the same two facts. So this one case
    // holds both rules, and the browser needs no second guard.
    expect(keyLapse('ready', 0, false)).toBeNull();
  });

  it('says nothing while the server holds a key', () => {
    expect(keyLapse('ready', 4, true)).toBeNull();
    expect(keyLapse('ready', 0, true)).toBeNull();
  });

  it('says nothing until the read has answered', () => {
    // A sheet that has not answered knows nothing about frames. A read that
    // failed knows nothing either, and the browser tells that visitor that
    // their key is still in the memory of the server — which this note would
    // contradict.
    for (const read of EVERY_READ.filter((r) => r !== 'ready')) {
      expect(keyLapse(read, 4, false)).toBeNull();
    }
  });

  it('answers the same object every time, so a render draws nothing new', () => {
    expect(keyLapse('ready', 1, false)).toBe(keyLapse('ready', 9, false));
  });

  it('reads a frame count that is not a count as no frames', () => {
    expect(keyLapse('ready', -1, false)).toBeNull();
  });
});
