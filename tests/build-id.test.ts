import { describe, expect, it } from 'vitest';
import { buildIdentity, buildLabel } from '@/lib/build-id';

describe('buildIdentity', () => {
  it('reads the pair a deployed image carries', () => {
    // What scripts/deploy.sh bakes in: the short commit, with `-dirty` when the
    // working tree was not clean, and the minute the image was made.
    expect(buildIdentity('fcdbf64-dirty', '2026-08-23T19:39Z'))
      .toEqual({ build: 'fcdbf64-dirty', builtAt: '2026-08-23T19:39Z' });
  });

  it('answers dev when nothing was baked in', () => {
    // `npm run dev` sets no build argument, so both values are absent.
    expect(buildIdentity(undefined, undefined)).toEqual({ build: 'dev', builtAt: '' });
  });

  it('treats an empty value as an absent one', () => {
    // BUILT_AT has an empty default in the Dockerfile, so an image built by
    // hand carries the variable with nothing in it.
    expect(buildIdentity('', '')).toEqual({ build: 'dev', builtAt: '' });
    expect(buildIdentity('  ', ' ')).toEqual({ build: 'dev', builtAt: '' });
  });

  it('trims a value that arrived with space around it', () => {
    expect(buildIdentity(' abc1234 ', ' 2026-08-23T19:39Z '))
      .toEqual({ build: 'abc1234', builtAt: '2026-08-23T19:39Z' });
  });

  it('keeps the commit when only the timestamp is missing', () => {
    expect(buildIdentity('abc1234', undefined)).toEqual({ build: 'abc1234', builtAt: '' });
  });
});

describe('buildLabel', () => {
  it('joins the commit and the timestamp for a deployed image', () => {
    expect(buildLabel({ build: 'fcdbf64-dirty', builtAt: '2026-08-23T19:39Z' }))
      .toBe('fcdbf64-dirty · 2026-08-23T19:39Z');
  });

  it('says dev alone, and never dev with a trailing separator', () => {
    expect(buildLabel(buildIdentity())).toBe('dev');
  });
});
