/**
 * The Black Forest Labs client. Every fact here was measured on 2026-08-21 by
 * scripts/probe-api.sh, not read from the schema, because the schema is vague
 * in the two places that matter. See mvp.md section 5.1.
 */

const BASE = process.env.BFL_BASE ?? 'https://api.bfl.ai/v1';
export const MODEL = 'flux-2-pro';

export interface CreateInput {
  prompt: string;
  /** Sent as an inline data URI. The API also fetches a public URL, and the
   *  vendor prefers one, but neither URL we could offer works here: our images
   *  are session private, and the vendor's own delivery URL dies in ten
   *  minutes while a tree stays editable for the life of the session. */
  inputImage?: { mime: string; base64: string };
  seed?: number | null;
  width?: number;
  height?: number;
  /** Off by default. Section 5 explains why Vary this needs it off. */
  upsample?: boolean;
}

export interface CreateResult {
  id: string;
  polling_url: string;
  /** All three arrive with the POST, before the image does. Cost is in
   *  credits, and one credit is one US cent. */
  cost: number | null;
  inputMp: number | null;
  outputMp: number | null;
}

export interface PollResult {
  id: string;
  status: string;
  /** Measured: a real number on the FLUX.1 line, always null on FLUX.2. The
   *  interface draws a bar only when it is a number. See mvp.md section 4.1. */
  progress: number | null;
  preview: unknown;
  details: unknown;
  result: {
    sample?: string;
    /** Measured: the effective prompt lives here, not in `details`. */
    prompt?: string;
    /** Measured: the server picks a seed when none is sent, and returns it. */
    seed?: number;
    start_time?: number;
  } | null;
}

export class BflError extends Error {
  constructor(message: string, readonly status: number, readonly retryable: boolean) {
    super(message);
    this.name = 'BflError';
  }
}

async function call(key: string, path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(path.startsWith('http') ? path : `${BASE}${path}`, {
    ...init,
    headers: { 'x-key': key, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new BflError(
      `${res.status} ${res.statusText}${body ? `: ${body.slice(0, 300)}` : ''}`,
      res.status,
      res.status === 429 || res.status >= 500,
    );
  }
  return res.json();
}

/** Verifies a key and returns the credit balance. 1 credit is 1 US cent. */
export async function credits(key: string): Promise<number> {
  const body = (await call(key, '/credits')) as { credits?: number };
  if (typeof body.credits !== 'number') throw new BflError('No credit balance returned', 502, false);
  return body.credits;
}

export async function create(key: string, input: CreateInput): Promise<CreateResult> {
  const body: Record<string, unknown> = {
    prompt: input.prompt,
    output_format: 'jpeg',
    disable_pup: !input.upsample,
  };
  if (input.inputImage) {
    body.input_image = `data:${input.inputImage.mime};base64,${input.inputImage.base64}`;
  }
  if (input.seed != null) body.seed = input.seed;
  if (input.width) body.width = input.width;
  if (input.height) body.height = input.height;

  const res = (await call(key, `/${MODEL}`, { method: 'POST', body: JSON.stringify(body) })) as {
    id?: string; polling_url?: string; cost?: number; input_mp?: number; output_mp?: number;
  };
  if (!res.id || !res.polling_url) throw new BflError('No polling_url returned', 502, false);
  return {
    id: res.id,
    polling_url: res.polling_url,
    cost: res.cost ?? null,
    inputMp: res.input_mp ?? null,
    outputMp: res.output_mp ?? null,
  };
}

export async function poll(key: string, pollingUrl: string): Promise<PollResult> {
  const r = (await call(key, pollingUrl)) as Partial<PollResult> & { status?: string };
  return {
    id: r.id ?? '',
    status: r.status ?? 'Error',
    progress: r.progress ?? null,
    preview: r.preview ?? null,
    details: r.details ?? null,
    result: (r.result as PollResult['result']) ?? null,
  };
}

/** Fetches the finished bytes. The signed URL dies in ten minutes, so this
 *  runs the moment a task reaches Ready and the URL never reaches a browser. */
export async function fetchSample(url: string): Promise<{ bytes: Buffer; mime: string }> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new BflError(`Delivery fetch failed: ${res.status}`, res.status, res.status >= 500);
  const mime = res.headers.get('content-type')?.split(';')[0] ?? 'image/jpeg';
  return { bytes: Buffer.from(await res.arrayBuffer()), mime };
}
