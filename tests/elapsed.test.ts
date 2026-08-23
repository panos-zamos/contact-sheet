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

  it('never writes a short reading as minutes', () => {
    // Seven seconds is "7.0s" and never "0:07". Issue #3 names this rule and
    // design/handoff.md section 3 item 12 draws it.
    expect(formatElapsed(7000)).toBe('7.0s');
    expect(formatElapsed(7000)).not.toBe('0:07');
    expect(formatElapsed(59_000)).not.toContain(':');
    expect(formatElapsed(61_000)).toContain(':');
  });

  it('crosses the minute where the rounded reading crosses it', () => {
    // The gap this closes: the branch used to read the raw value and the text
    // used to read the rounded one, so everything from 59_950 ms up drew
    // "60.0s". At a 100 ms tick that is about half of every generation that
    // runs past a minute.
    expect(formatElapsed(59_949)).toBe('59.9s');
    expect(formatElapsed(59_950)).toBe('1:00');
    expect(formatElapsed(59_999)).toBe('1:00');
    expect(formatElapsed(60_000)).toBe('1:00');
  });

  it('never shows a negative reading when the clocks disagree', () => {
    expect(formatElapsed(-2000)).toBe('0.0s');
  });
});
