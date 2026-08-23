import { describe, expect, it } from 'vitest';
import {
  ANNOUNCE_MS,
  announceStep,
  formatElapsed,
  spokenElapsed,
  startedAtFromServer,
} from '@/lib/elapsed';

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

describe('announceStep — what the live region is allowed to say', () => {
  it('holds its answer for a whole step, so ten ticks a second say one thing', () => {
    expect(announceStep(0)).toBe(0);
    expect(announceStep(9900)).toBe(0);
    expect(announceStep(10_000)).toBe(10_000);
    expect(announceStep(19_900)).toBe(10_000);
    expect(announceStep(20_000)).toBe(20_000);
  });

  it('is silent for the first step, which is the start of every frame', () => {
    for (let ms = 0; ms < ANNOUNCE_MS; ms += 100) expect(announceStep(ms)).toBe(0);
  });

  it('changes at most once a step over a two minute run', () => {
    // The drawn clock moves 1200 times in two minutes. The region may move 12.
    const said = new Set<number>();
    for (let ms = 0; ms <= 120_000; ms += 100) said.add(announceStep(ms));
    expect(said.size).toBe(13);
  });

  it('never answers a negative reading when the clocks disagree', () => {
    expect(announceStep(-5000)).toBe(0);
  });
});

describe('spokenElapsed — the reading said out loud', () => {
  it('says seconds below a minute, and one of them in the singular', () => {
    expect(spokenElapsed(0)).toBe('0 seconds');
    expect(spokenElapsed(1000)).toBe('1 second');
    expect(spokenElapsed(30_000)).toBe('30 seconds');
    expect(spokenElapsed(59_000)).toBe('59 seconds');
  });

  it('says minutes and seconds above a minute', () => {
    expect(spokenElapsed(60_000)).toBe('1 minute');
    expect(spokenElapsed(70_000)).toBe('1 minute 10 seconds');
    expect(spokenElapsed(120_000)).toBe('2 minutes');
    expect(spokenElapsed(121_000)).toBe('2 minutes 1 second');
  });

  it('carries no punctuation a screen reader has to read as letters', () => {
    // This is the whole reason it is not formatElapsed. "1:23" and "4.7s" are
    // drawn forms and neither is a sentence.
    for (const ms of [0, 4700, 60_000, 83_400]) {
      expect(spokenElapsed(ms)).not.toContain(':');
      // No "4.7s" and no bare "s" after a number.
      expect(spokenElapsed(ms)).not.toMatch(/\d\s*s\b/);
      expect(spokenElapsed(ms)).not.toMatch(/\d\.\d/);
      expect(spokenElapsed(ms)).toMatch(/^[0-9a-z ]+$/);
    }
  });

  it('never says a negative reading', () => {
    expect(spokenElapsed(-4000)).toBe('0 seconds');
  });
});
