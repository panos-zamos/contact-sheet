import { describe, expect, it } from 'vitest';
import {
  formatCredits,
  formatSpend,
  generateOutcomeFor,
  generateUnreachable,
  outcomeFor,
  unreachableOutcome,
} from '@/lib/key-outcome';

describe('outcomeFor', () => {
  it('reads the balance and the resumed count from a 200', () => {
    const outcome = outcomeFor(200, { credits: 1204.5, resumed: 2 });
    expect(outcome).toEqual({
      kind: 'accepted',
      credits: 1204.5,
      resumed: 2,
      clearField: true,
    });
  });

  it('accepts a 200 that carries no resumed count', () => {
    const outcome = outcomeFor(200, { credits: 0 });
    expect(outcome).toMatchObject({ kind: 'accepted', credits: 0, resumed: 0 });
  });

  it('calls a 400 incomplete and keeps the field', () => {
    const outcome = outcomeFor(400, { error: 'Enter your Black Forest Labs API key.' });
    expect(outcome).toMatchObject({
      kind: 'incomplete',
      message: 'Enter your Black Forest Labs API key.',
      clearField: false,
    });
  });

  it('calls a 401 rejected and clears the field', () => {
    const outcome = outcomeFor(401, { error: 'That key was not accepted.' });
    expect(outcome).toMatchObject({
      kind: 'rejected',
      message: 'That key was not accepted.',
      clearField: true,
    });
  });

  it('calls a 502 an outage and keeps the field', () => {
    const outcome = outcomeFor(502, { error: 'Could not reach Black Forest Labs.' });
    expect(outcome).toMatchObject({
      kind: 'outage',
      message: 'Could not reach Black Forest Labs.',
      clearField: false,
    });
  });

  it('gives a rejection and an outage different labels and different hints', () => {
    const rejected = outcomeFor(401, { error: 'That key was not accepted.' });
    const outage = outcomeFor(502, { error: 'Could not reach Black Forest Labs.' });
    if (rejected.kind === 'accepted' || outage.kind === 'accepted') throw new Error('unreachable');

    expect(rejected.label).not.toBe(outage.label);
    expect(rejected.message).not.toBe(outage.message);
    expect(rejected.hint).not.toBe(outage.hint);
    // The one that matters: an outage must not send the visitor back to a key
    // that was never checked.
    expect(rejected.clearField).toBe(true);
    expect(outage.clearField).toBe(false);
  });

  it('treats an unknown status as an outage, not as a rejection', () => {
    expect(outcomeFor(503, {})).toMatchObject({ kind: 'outage', clearField: false });
    expect(outcomeFor(0, null)).toMatchObject({ kind: 'outage', clearField: false });
  });

  it('falls back to the route wording when the body carries no message', () => {
    expect(outcomeFor(400, {})).toMatchObject({
      message: 'Enter your Black Forest Labs API key.',
    });
    expect(outcomeFor(401, { error: '   ' })).toMatchObject({
      message: 'That key was not accepted.',
    });
    expect(outcomeFor(502, 'not an object')).toMatchObject({
      message: 'Could not reach Black Forest Labs.',
    });
  });

  it('never trusts a non-numeric balance', () => {
    expect(outcomeFor(200, { credits: 'lots' })).toMatchObject({ credits: 0 });
    expect(outcomeFor(200, { credits: Number.NaN })).toMatchObject({ credits: 0 });
  });
});

describe('unreachableOutcome', () => {
  it('is an outage that keeps the field', () => {
    expect(unreachableOutcome()).toMatchObject({ kind: 'outage', clearField: false });
  });
});

describe('generateOutcomeFor', () => {
  it('calls an empty prompt empty and keeps what was typed', () => {
    expect(generateOutcomeFor(400, { error: 'A prompt is required.' })).toMatchObject({
      kind: 'empty',
      message: 'A prompt is required.',
      clearField: false,
    });
  });

  it('calls a 401 a missing key, never a rejected one', () => {
    // The nodes route answers 401 before it calls the vendor, so nothing here
    // was checked and nothing was rejected.
    expect(generateOutcomeFor(401, { error: 'Enter your API key first.' })).toMatchObject({
      kind: 'no-key',
      message: 'Enter your API key first.',
      clearField: false,
    });
  });

  it('groups the three parent faults, which belong to an edit', () => {
    for (const status of [404, 409, 410]) {
      expect(generateOutcomeFor(status, {})).toMatchObject({ kind: 'parent' });
    }
  });

  it('treats an unknown status as an outage', () => {
    expect(generateOutcomeFor(500, {})).toMatchObject({ kind: 'outage' });
    expect(generateOutcomeFor(0, null)).toMatchObject({ kind: 'outage' });
  });

  it('never clears the prompt, whatever went wrong', () => {
    for (const status of [400, 401, 404, 409, 410, 500]) {
      expect(generateOutcomeFor(status, {}).clearField).toBe(false);
    }
    expect(generateUnreachable().clearField).toBe(false);
  });

  it('never promises that nothing was spent', () => {
    // The route inserts the node and starts the worker before it answers, so a
    // failure the browser sees can still leave a frame that bills. Telling the
    // visitor otherwise buys a second render.
    for (const status of [400, 401, 404, 409, 410, 500, 502]) {
      const outcome = generateOutcomeFor(status, {});
      expect(`${outcome.message} ${outcome.hint}`).not.toMatch(/nothing was spent|no charge|free/i);
    }
    const lost = generateUnreachable();
    expect(`${lost.message} ${lost.hint}`).not.toMatch(/nothing was spent|no charge|free/i);
    // An answer that never arrived must send the visitor to look, not to retry.
    expect(lost.hint).toMatch(/reload/i);
  });

  it('borrows no words from the key panel', () => {
    const key = outcomeFor(401, {});
    const generate = generateOutcomeFor(401, {});
    expect(generate.label).not.toBe(key.kind === 'accepted' ? '' : key.label);
    expect(generate.hint).not.toBe(key.kind === 'accepted' ? '' : key.hint);
  });

  it('falls back to its own wording when the body carries no message', () => {
    expect(generateOutcomeFor(400, {}).message).toBe('A prompt is required.');
    expect(generateOutcomeFor(401, { error: '  ' }).message).toBe('Enter your API key first.');
  });
});

describe('formatting', () => {
  it('groups a balance and keeps a fraction', () => {
    expect(formatCredits(1204)).toBe('1,204');
    expect(formatCredits(1204.5)).toBe('1,204.5');
    expect(formatCredits(0)).toBe('0');
  });

  it('reads a balance as money at one cent a credit', () => {
    expect(formatSpend(1204)).toBe('$12.04');
    expect(formatSpend(0)).toBe('$0.00');
  });

  it('survives a balance that is not a number', () => {
    expect(formatCredits(Number.NaN)).toBe('0');
    expect(formatSpend(Number.NaN)).toBe('$0.00');
  });
});
