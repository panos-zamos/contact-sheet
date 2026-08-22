import { describe, expect, it } from 'vitest';
import { formatElapsed, startedAtFromServer } from '@/lib/elapsed';

describe('startedAtFromServer', () => {
  it('anchors to the server reading, not to the browser clock', () => {
    // A browser five minutes ahead of the server still counts from zero.
    const browserNow = 1_000_000;
    expect(startedAtFromServer(2500, browserNow)).toBe(997_500);
  });

  it('treats a fresh frame as starting now', () => {
    expect(startedAtFromServer(0, 42)).toBe(42);
  });
});

describe('formatElapsed', () => {
  it('shows tenths below a minute, which is what makes it look alive', () => {
    expect(formatElapsed(4700)).toBe('4.7s');
    expect(formatElapsed(0)).toBe('0.0s');
    expect(formatElapsed(59_900)).toBe('59.9s');
  });

  it('switches to minutes and seconds above a minute', () => {
    expect(formatElapsed(60_000)).toBe('1:00');
    expect(formatElapsed(83_400)).toBe('1:23');
    expect(formatElapsed(600_000)).toBe('10:00');
  });

  it('never shows a negative reading when the clocks disagree', () => {
    expect(formatElapsed(-2000)).toBe('0.0s');
  });
});
