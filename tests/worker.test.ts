/**
 * The worker is the part of the app that nobody watches while it runs, so it
 * is the part that needs tests. The rule it exists to keep is the product
 * promise itself: a version is never lost. A queue that is briefly full, a key
 * that is not entered yet, and a slow model must all end in a frame, not in a
 * gap on the sheet.
 *
 * The vendor states the rule these tests hold: a 429 on submit created no
 * task, so the same body must be sent again, while a 429 on poll means the
 * task is running and must never be sent again.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, IMAGE_DIR } from '@/lib/db';
import { setKey } from '@/lib/session';
import { imageRow, storeImage } from '@/lib/store';
import { ensureWorker, handleFor, resumeSession, type NodeEvent } from '@/lib/poller';
import { insertNode, jpegBytes, jsonResponse, newSession, pngBytes, row } from './helpers';

const CREATED = {
  id: 'task-1', polling_url: 'https://api.bfl.ai/v1/get_result?id=task-1',
  cost: 3, input_mp: 0, output_mp: 1,
};
const CREATED_EDIT = { ...CREATED, cost: 4.5, input_mp: 1, output_mp: 1 };
const READY = {
  id: 'task-1', status: 'Ready',
  result: { sample: 'https://delivery.example/1.png', prompt: 'the long version', seed: 42 },
};

let submits: Array<() => Response>;
let polls: Array<() => Response>;
let sample: () => Response;
let submitCount: number;
let pollCount: number;
let fetchMock: ReturnType<typeof vi.fn>;
const started: Array<{ stop: () => void }> = [];

/** The last entry repeats, so a scenario only lists the responses that differ. */
function take(list: Array<() => Response>, i: number): Response {
  return list[Math.min(i, list.length - 1)]();
}

beforeEach(() => {
  vi.useFakeTimers();
  submits = [() => jsonResponse(CREATED)];
  polls = [() => jsonResponse(READY)];
  sample = () => new Response(new Uint8Array(pngBytes(1024, 1024)), { headers: { 'content-type': 'image/png' } });
  submitCount = 0;
  pollCount = 0;
  fetchMock = vi.fn(async (input: unknown, init?: { method?: string }) => {
    if (init?.method === 'POST') return take(submits, submitCount++);
    if (String(input).includes('get_result')) return take(polls, pollCount++);
    return sample();
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  for (const h of started.splice(0)) h.stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function start(node: Parameters<typeof ensureWorker>[0]): NodeEvent[] {
  const h = ensureWorker(node)!;
  started.push(h);
  const events: NodeEvent[] = [];
  h.listeners.add((e) => { events.push(e); });
  return events;
}

function submitBodies(): Array<Record<string, unknown>> {
  return fetchMock.mock.calls
    .filter((c) => (c[1] as { method?: string } | undefined)?.method === 'POST')
    .map((c) => JSON.parse((c[1] as { body: string }).body));
}

describe('the happy path', () => {
  it('submits, polls, stores the bytes, and reports done', async () => {
    const sid = newSession();
    const node = insertNode(sid);
    polls = [() => jsonResponse({ status: 'Pending' }), () => jsonResponse(READY)];

    const events = start(node);
    await vi.advanceTimersByTimeAsync(3000);

    const r = row(node.id);
    expect(r.status).toBe('Stored');
    expect(r.task_id).toBe('task-1');
    expect(r.cost_credits).toBe(3);
    expect(r.input_mp).toBe(0);
    expect(r.output_mp).toBe(1);
    expect(r.image_id).not.toBeNull();
    expect(r.effective_prompt).toBe('the long version');
    expect(r.seed).toBe(42);
    expect(r.finished_at).not.toBeNull();
    expect(events.at(-1)?.type).toBe('done');
  });
});

describe('a full queue', () => {
  it('keeps the frame on the sheet when the submit is rejected with 429', async () => {
    const sid = newSession();
    const node = insertNode(sid);
    submits = [() => jsonResponse({ error: 'rate_limit_exceeded' }, 429), () => jsonResponse(CREATED)];

    const events = start(node);
    await vi.advanceTimersByTimeAsync(10);

    const waiting = row(node.id);
    expect(waiting.status).toBe('Pending');
    expect(waiting.task_id).toBeNull();
    expect(waiting.finished_at).toBeNull();
    expect(waiting.error_detail).toMatch(/429/);

    const last = events.filter((e) => e.type === 'status').at(-1);
    expect(last).toMatchObject({ status: 'Pending' });
    expect((last as { detail: string }).detail).toMatch(/429/);
  });

  it('sends the same body again and finishes normally', async () => {
    const sid = newSession();
    const node = insertNode(sid, { prompt: 'a red enamel coffee pot' });
    submits = [() => jsonResponse({ error: 'rate_limit_exceeded' }, 429), () => jsonResponse(CREATED)];

    start(node);
    await vi.advanceTimersByTimeAsync(5000);

    const r = row(node.id);
    expect(r.status).toBe('Stored');
    expect(r.error_detail).toBeNull();
    expect(submitCount).toBe(2);
    const bodies = submitBodies();
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
  });

  it('never sends a second request when the poll is rejected with 429', async () => {
    const sid = newSession();
    const node = insertNode(sid);
    polls = [
      () => jsonResponse({ error: 'rate_limit_exceeded' }, 429),
      () => jsonResponse({ error: 'rate_limit_exceeded' }, 429),
      () => jsonResponse(READY),
    ];

    start(node);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(row(node.id).status).toBe('Stored');
    expect(submitCount).toBe(1);
    // The frame recovered, so the reason it was waiting must not survive on it.
    expect(row(node.id).error_detail).toBeNull();
  });
});

describe('an outcome the frame has to keep', () => {
  it('ends the frame on a 400, because the same body will fail again', async () => {
    const sid = newSession();
    const node = insertNode(sid);
    submits = [() => jsonResponse({ error: 'validation_error' }, 400)];

    const events = start(node);
    await vi.advanceTimersByTimeAsync(3000);

    expect(row(node.id).status).toBe('Error');
    expect(submitCount).toBe(1);
    expect(events.at(-1)).toMatchObject({ type: 'failed', status: 'Error' });
  });

  it('keeps a moderated frame as moderated, with no image and no error', async () => {
    const sid = newSession();
    const node = insertNode(sid);
    polls = [() => jsonResponse({ status: 'Content Moderated', details: 'the result was refused' })];

    const events = start(node);
    await vi.advanceTimersByTimeAsync(3000);

    const r = row(node.id);
    expect(r.status).toBe('Content Moderated');
    expect(r.image_id).toBeNull();
    expect(r.finished_at).not.toBeNull();
    expect(events.at(-1)).toMatchObject({ type: 'failed', detail: 'the result was refused' });
  });

  it('ends the frame when Ready arrives with no sample URL', async () => {
    const sid = newSession();
    const node = insertNode(sid);
    polls = [() => jsonResponse({ status: 'Ready', result: {} })];

    start(node);
    await vi.advanceTimersByTimeAsync(3000);

    expect(row(node.id).status).toBe('Error');
    expect(row(node.id).error_detail).toMatch(/no sample URL/i);
  });

  it('gives up after ten minutes rather than polling for ever', async () => {
    const sid = newSession();
    const node = insertNode(sid);
    polls = [() => jsonResponse({ status: 'Pending' })];

    start(node);
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 1000);

    expect(row(node.id).status).toBe('Error');
    expect(row(node.id).error_detail).toMatch(/ten minutes/);
    expect(submitCount).toBe(1);
  });

  it('gives a frame that waited through a restart a full attempt', async () => {
    // The clock bounds this attempt, not the age of the frame. A visitor who
    // returns an hour later and enters the key must get an image, not a frame
    // thrown away for having waited while nothing was running.
    const sid = newSession();
    const node = insertNode(sid, { createdAt: Date.now() - 60 * 60_000 });

    start(node);
    await vi.advanceTimersByTimeAsync(3000);

    expect(row(node.id).status).toBe('Stored');
    expect(submitCount).toBe(1);
  });
});

describe('the concurrency ceiling', () => {
  it('does not stall when more frames run than the ceiling allows', async () => {
    // The ceiling counts requests at the vendor. Counting workers instead
    // would stop all thirty of these, and then none could ever finish.
    const sid = newSession();
    const nodes = Array.from({ length: 30 }, () => insertNode(sid));
    for (const n of nodes) start(n);

    await vi.advanceTimersByTimeAsync(30_000);

    expect(nodes.every((n) => row(n.id).status === 'Stored')).toBe(true);
  });
});

describe('a key that is not there yet', () => {
  it('waits instead of failing, then runs when the visitor enters it', async () => {
    const sid = newSession(null);
    const node = insertNode(sid);

    start(node);
    await vi.advanceTimersByTimeAsync(5000);

    expect(row(node.id).status).toBe('Pending');
    expect(submitCount).toBe(0);

    setKey(sid, 'bfl_test_key');
    await vi.advanceTimersByTimeAsync(5000);

    expect(row(node.id).status).toBe('Stored');
  });

  it('reaps a worker nobody watches, and leaves the frame revivable', async () => {
    const sid = newSession(null);
    const node = insertNode(sid);

    // ensureWorker directly, not start(): start() adds a listener, and a
    // listener is a browser holding the page open.
    ensureWorker(node);
    await vi.advanceTimersByTimeAsync(11 * 60_000);

    // The timer is gone, and the frame is not.
    expect(handleFor(node.id)).toBeUndefined();
    expect(row(node.id).status).toBe('Pending');

    // The visitor comes back and enters a key. The frame runs.
    setKey(sid, 'bfl_test_key');
    expect(resumeSession(sid)).toBe(1);
    const h = { stop: () => {} };
    started.push(h);
    await vi.advanceTimersByTimeAsync(3000);
    expect(row(node.id).status).toBe('Stored');
  });

  it('keeps waiting while a browser holds the page open', async () => {
    const sid = newSession(null);
    const node = insertNode(sid);

    start(node);
    await vi.advanceTimersByTimeAsync(11 * 60_000);

    expect(handleFor(node.id)).toBeDefined();
    expect(row(node.id).status).toBe('Pending');
  });

  it('still waits after the ten minute give-up time, because Error is terminal', async () => {
    const sid = newSession(null);
    const node = insertNode(sid);

    start(node);
    // Longer than GIVE_UP_MS. The clock must measure work, not waiting: an
    // Error here could never be revived, because resumeSession skips it.
    await vi.advanceTimersByTimeAsync(11 * 60_000);

    expect(row(node.id).status).toBe('Pending');
    expect(submitCount).toBe(0);

    setKey(sid, 'bfl_test_key');
    await vi.advanceTimersByTimeAsync(5000);

    expect(row(node.id).status).toBe('Stored');
  });
});

describe('an edit', () => {
  function storedParent(sid: string): string {
    const parent = insertNode(sid);
    const imageId = storeImage(sid, jpegBytes(1024, 1024), 'image/jpeg');
    getDb().prepare("UPDATE node SET image_id = ?, status = 'Stored' WHERE id = ?")
      .run(imageId, parent.id);
    return parent.id;
  }

  it('sends the parent image inline, because our images are never public', async () => {
    const sid = newSession();
    const node = insertNode(sid, { parentId: storedParent(sid), prompt: 'make it blue' });
    submits = [() => jsonResponse(CREATED_EDIT)];

    start(node);
    await vi.advanceTimersByTimeAsync(3000);

    expect(row(node.id).status).toBe('Stored');
    expect(submitBodies()[0].input_image).toMatch(/^data:image\/jpeg;base64,/);
    // The reading the vendor sends back is kept. Against the live API it is
    // also the proof that the bytes arrived, because it is zero without them.
    expect(row(node.id).input_mp).toBe(1);
  });

  it('ends the frame when the parent image is gone, rather than retrying for ever', async () => {
    const sid = newSession();
    const parentId = storedParent(sid);
    // The row survives, the file does not. Section 4.2 says that is the state
    // the app has to survive, and no retry can ever recover it.
    const imageId = row(parentId).image_id!;
    fs.rmSync(path.join(IMAGE_DIR, imageRow(imageId)!.path));
    const node = insertNode(sid, { parentId });

    start(node);
    await vi.advanceTimersByTimeAsync(3000);

    expect(row(node.id).status).toBe('Error');
    expect(row(node.id).error_detail).toMatch(/no longer stored/);
    expect(submitCount).toBe(0);
  });
});

describe('resumeSession', () => {
  it('restarts a frame that never reached the vendor at all', async () => {
    const sid = newSession();
    const node = insertNode(sid);

    expect(resumeSession(sid)).toBe(1);
    const h = { stop: () => {} };
    started.push(h);
    await vi.advanceTimersByTimeAsync(3000);

    expect(row(node.id).status).toBe('Stored');
    expect(submitCount).toBe(1);
  });

  it('counts a frame whose worker was already open, because a worker with no key does no work', async () => {
    // The sequence the browser really produces, and the one the old test never
    // built. The sheet opens a stream for every unfinished frame the moment the
    // page loads, GET /api/nodes/:id/stream calls ensureWorker, and the handle
    // therefore exists long before the visitor pastes a key. A count that
    // skipped rows with a handle answered zero every time.
    const sid = newSession(null);
    const node = insertNode(sid);

    const waiting = ensureWorker(node)!;
    started.push(waiting);
    await vi.advanceTimersByTimeAsync(5000);
    // The handle is open and nothing has reached the vendor, because the worker
    // has no key to send.
    expect(handleFor(node.id)).toBe(waiting);
    expect(submitCount).toBe(0);
    expect(row(node.id).status).toBe('Pending');

    setKey(sid, 'bfl_test_key');
    expect(resumeSession(sid)).toBe(1);

    await vi.advanceTimersByTimeAsync(3000);
    expect(submitCount).toBe(1);
    expect(row(node.id).status).toBe('Stored');
  });

  it('counts every unfinished frame the key unblocks', async () => {
    const sid = newSession(null);
    insertNode(sid);
    insertNode(sid);
    const open = ensureWorker(insertNode(sid))!;
    started.push(open);
    await vi.advanceTimersByTimeAsync(2500);

    setKey(sid, 'bfl_test_key');
    // Three frames wait on this key. Two have no worker and one has a worker
    // that could do nothing without it. All three move now.
    expect(resumeSession(sid)).toBe(3);
  });

  it('leaves a finished frame alone', () => {
    const sid = newSession();
    const node = insertNode(sid);
    getDb().prepare("UPDATE node SET status = 'Stored' WHERE id = ?").run(node.id);
    expect(resumeSession(sid)).toBe(0);
  });
});
