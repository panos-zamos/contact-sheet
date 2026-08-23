/**
 * The client's request shape was established by measurement, not by reading a
 * schema (mvp.md section 5.1). These tests hold those measurements in place,
 * because a silent change of field name is exactly the fault nobody notices:
 * the API accepts the request and ignores the field.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as bfl from '@/lib/bfl';
import { jsonResponse } from './helpers';

const OK = { id: 'task-1', polling_url: 'https://api.bfl.ai/v1/get_result?id=task-1', cost: 3 };

function stubFetch(response: Response): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async () => response);
  vi.stubGlobal('fetch', fn);
  return fn;
}

function sentBody(fn: ReturnType<typeof vi.fn>): Record<string, unknown> {
  return JSON.parse(fn.mock.calls[0][1].body as string);
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('create', () => {
  it('authenticates with the x-key header, not a bearer token', async () => {
    const fn = stubFetch(jsonResponse(OK));
    await bfl.create('secret-key', { prompt: 'a coffee pot' });
    const headers = fn.mock.calls[0][1].headers as Record<string, string>;
    expect(headers['x-key']).toBe('secret-key');
    expect(headers.Authorization).toBeUndefined();
  });

  it('turns prompt upsampling off by default, which Vary this depends on', async () => {
    const fn = stubFetch(jsonResponse(OK));
    await bfl.create('k', { prompt: 'a coffee pot' });
    expect(sentBody(fn).disable_pup).toBe(true);
  });

  it('turns prompt upsampling on when the visitor asks for it', async () => {
    const fn = stubFetch(jsonResponse(OK));
    await bfl.create('k', { prompt: 'a coffee pot', upsample: true });
    expect(sentBody(fn).disable_pup).toBe(false);
  });

  it('sends an edit source as an inline data URI', async () => {
    const fn = stubFetch(jsonResponse(OK));
    await bfl.create('k', {
      prompt: 'make it blue',
      inputImage: { mime: 'image/jpeg', base64: 'QUJD' },
    });
    expect(sentBody(fn).input_image).toBe('data:image/jpeg;base64,QUJD');
  });

  it('omits the seed when there is none, so the server picks one', async () => {
    const fn = stubFetch(jsonResponse(OK));
    await bfl.create('k', { prompt: 'a coffee pot', seed: null });
    expect('seed' in sentBody(fn)).toBe(false);
  });

  it('marks a 429 retryable, because no task was created', async () => {
    stubFetch(jsonResponse({ error: 'rate_limit_exceeded' }, 429));
    await expect(bfl.create('k', { prompt: 'x' })).rejects.toMatchObject({
      status: 429, retryable: true,
    });
  });

  it('marks a 400 final, because the same body will fail again', async () => {
    stubFetch(jsonResponse({ error: 'validation_error' }, 400));
    await expect(bfl.create('k', { prompt: 'x' })).rejects.toMatchObject({
      status: 400, retryable: false,
    });
  });

  it('refuses a response with no polling URL', async () => {
    stubFetch(jsonResponse({ id: 'task-1' }));
    await expect(bfl.create('k', { prompt: 'x' })).rejects.toThrow(/polling_url/);
  });
});

describe('poll', () => {
  it('reads the effective prompt and the seed from result, not from details', async () => {
    stubFetch(jsonResponse({
      id: 'task-1', status: 'Ready', details: null,
      result: { sample: 'https://delivery/1.jpg', prompt: 'the long version', seed: 644061571 },
    }));
    const r = await bfl.poll('k', 'https://api.bfl.ai/v1/get_result?id=task-1');
    expect(r.result?.prompt).toBe('the long version');
    expect(r.result?.seed).toBe(644061571);
  });

  it('reports a missing progress field as null rather than zero', async () => {
    stubFetch(jsonResponse({ id: 'task-1', status: 'Pending' }));
    const r = await bfl.poll('k', 'https://api.bfl.ai/v1/get_result?id=task-1');
    expect(r.progress).toBeNull();
    expect(r.preview).toBeNull();
  });

  it('carries a progress number through when a model reports one', async () => {
    stubFetch(jsonResponse({ id: 'task-1', status: 'Pending', progress: 0.4 }));
    const r = await bfl.poll('k', 'https://api.bfl.ai/v1/get_result?id=task-1');
    expect(r.progress).toBe(0.4);
  });
});

describe('fetchSample', () => {
  it('returns the bytes and the declared type', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(Buffer.from('image-bytes')), {
      headers: { 'content-type': 'image/jpeg; charset=binary' },
    })));
    const { bytes, mime } = await bfl.fetchSample('https://delivery/1.jpg');
    expect(bytes.toString()).toBe('image-bytes');
    expect(mime).toBe('image/jpeg');
  });
});

/**
 * The vendor never answers 401 for a bad key on GET /v1/credits. Measured on
 * 2026-08-23: a well-formed key it does not know gives 403 "Not authenticated",
 * and a key it cannot parse gives 422 "Invalid API key format". The route read
 * only 401 before this, so every rejected key reached the visitor as a vendor
 * outage. These cases hold the measurement in place.
 */
describe('isKeyRejection', () => {
  it('counts the three statuses that mean the key is the problem', () => {
    expect(bfl.isKeyRejection(401)).toBe(true);
    expect(bfl.isKeyRejection(403)).toBe(true);
    expect(bfl.isKeyRejection(422)).toBe(true);
  });

  it('leaves a rate limit and a vendor fault outside the set', () => {
    expect(bfl.isKeyRejection(429)).toBe(false);
    expect(bfl.isKeyRejection(500)).toBe(false);
    expect(bfl.isKeyRejection(502)).toBe(false);
    expect(bfl.isKeyRejection(503)).toBe(false);
  });

  it('carries the vendor status on the error the route reads', async () => {
    stubFetch(new Response('{"detail":"Not authenticated"}', { status: 403 }));
    await expect(bfl.credits('a-key-the-vendor-does-not-know')).rejects.toMatchObject({
      name: 'BflError',
      status: 403,
    });
  });
});
