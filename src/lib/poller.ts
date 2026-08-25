/** One worker per unfinished node, owning both the submit and the poll.
 *  See docs/architecture.md section 4. */
import { getDb, TERMINAL, type NodeRow, type NodeStatus } from './db';
import { keyFor } from './session';
import * as bfl from './bfl';
import { storeImage, readImage } from './store';

const INTERVAL_MS = 500;          // the vendor's own examples use 500 ms
const MAX_IN_FLIGHT = 24;         // the documented per-key concurrency
const MAX_BACKOFF_MS = 30_000;
const GIVE_UP_MS = 10 * 60_000;

export type NodeEvent =
  | {
      type: 'status'; nodeId: string; status: NodeStatus;
      progress: number | null; elapsedMs: number;
      detail: string | null;
    }
  | { type: 'done'; nodeId: string; node: NodeRow }
  | { type: 'failed'; nodeId: string; status: NodeStatus; detail: string | null };

type Listener = (e: NodeEvent) => void;

interface Handle {
  nodeId: string;
  sessionId: string;
  startedAt: number;
  /** The give-up clock measures this and not the age, so a frame resumed after
   *  a restart gets a full attempt. */
  workerStartedAt: number;
  keylessSince: number | null;
  status: NodeStatus;
  progress: number | null;
  detail: string | null;
  listeners: Set<Listener>;
  stop: () => void;
}

/** `inFlight` counts requests at the vendor, not workers alive. A worker
 *  sleeps between requests, so counting workers would stall every one of them
 *  as soon as the twenty-fifth frame appeared, and none could ever finish. */
interface Registry { handles: Map<string, Handle>; inFlight: number }

// On globalThis, so a hot reload does not orphan a running worker.
const holder = globalThis as unknown as { __csPoll?: Registry };
const reg: Registry = holder.__csPoll ?? (holder.__csPoll = { handles: new Map(), inFlight: 0 });

export function handleFor(nodeId: string): Handle | undefined {
  return reg.handles.get(nodeId);
}

function nodeRow(nodeId: string): NodeRow | undefined {
  return getDb().prepare('SELECT * FROM node WHERE id = ?').get(nodeId) as NodeRow | undefined;
}

function emit(h: Handle, e: NodeEvent): void {
  for (const l of h.listeners) {
    try { l(e); } catch { /* a dead SSE connection must not stop the worker */ }
  }
}

function emitStatus(h: Handle): void {
  emit(h, {
    type: 'status', nodeId: h.nodeId, status: h.status,
    progress: h.progress, elapsedMs: Date.now() - h.startedAt, detail: h.detail,
  });
}

function setStatus(nodeId: string, status: NodeStatus, detail?: string | null): void {
  getDb().prepare('UPDATE node SET status = ?, error_detail = COALESCE(?, error_detail) WHERE id = ?')
    .run(status, detail ?? null, nodeId);
}

function finish(h: Handle, status: NodeStatus, detail: string | null): void {
  setStatus(h.nodeId, status, detail);
  getDb().prepare('UPDATE node SET finished_at = ? WHERE id = ?').run(Date.now(), h.nodeId);
  const row = nodeRow(h.nodeId);
  if (status === 'Stored' && row) emit(h, { type: 'done', nodeId: h.nodeId, node: row });
  else emit(h, { type: 'failed', nodeId: h.nodeId, status, detail });
  h.stop();
}

/**
 * A 429 here means no task was created, so the same body must be sent again.
 * A 429 while polling means the opposite — the task is running, and a resubmit
 * pays for a second render. `pollOnce` therefore never calls `create`.
 */
async function submitOnce(h: Handle, row: NodeRow, key: string): Promise<void> {
  let inputImage: bfl.CreateInput['inputImage'];
  if (row.parent_id) {
    const parent = nodeRow(row.parent_id);
    const img = parent?.image_id ? readImage(parent.image_id) : null;
    // Not retryable: no attempt can succeed once the parent image is gone.
    if (!img) throw new bfl.BflError('The image this edit is based on is no longer stored.', 410, false);
    inputImage = { mime: img.row.mime, base64: img.bytes.toString('base64') };
  }

  const created = await bfl.create(key, {
    prompt: row.prompt,
    inputImage,
    seed: row.seed,
    width: row.width ?? undefined,
    height: row.height ?? undefined,
    upsample: row.upsample === 1,
  });

  getDb().prepare(
    `UPDATE node SET task_id = ?, polling_url = ?, cost_credits = ?,
                     input_mp = ?, output_mp = ?, error_detail = NULL
     WHERE id = ?`,
  ).run(created.id, created.polling_url, created.cost, created.inputMp, created.outputMp, row.id);

  if (h.detail !== null) { h.detail = null; emitStatus(h); }
}

async function pollOnce(h: Handle, row: NodeRow, key: string): Promise<void> {
  const r = await bfl.poll(key, row.polling_url!);

  if (row.error_detail !== null) {
    getDb().prepare('UPDATE node SET error_detail = NULL WHERE id = ?').run(row.id);
  }
  const status = r.status as NodeStatus;

  // `progress` moves on the FLUX.1 line and is always null on FLUX.2, so it is
  // stored as it arrives and a bar is drawn only for a real number.
  if (r.progress !== h.progress) {
    h.progress = r.progress;
    getDb().prepare('UPDATE node SET progress = ? WHERE id = ?').run(r.progress, row.id);
  }
  if (status !== h.status || h.detail !== null || r.progress !== null) {
    h.status = status;
    h.detail = null;
    if (status !== 'Ready') setStatus(row.id, status);
    emitStatus(h);
  }

  if (status === 'Ready') {
    const url = r.result?.sample;
    if (!url) { finish(h, 'Error', 'Ready with no sample URL.'); return; }
    const { bytes, mime } = await bfl.fetchSample(url);
    const imageId = storeImage(row.session_id, bytes, mime);
    getDb().prepare(
      `UPDATE node SET image_id = ?, effective_prompt = COALESCE(?, effective_prompt),
                       seed = COALESCE(seed, ?) WHERE id = ?`,
    ).run(imageId, r.result?.prompt ?? null, r.result?.seed ?? null, row.id);
    finish(h, 'Stored', null);
    return;
  }
  if (TERMINAL.has(status)) {
    finish(h, status, typeof r.details === 'string' ? r.details : null);
  }
}

/** A node is never worked twice. */
export function ensureWorker(node: NodeRow): Handle | null {
  const existing = reg.handles.get(node.id);
  if (existing) return existing;
  if (TERMINAL.has(node.status)) return null;

  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  const h: Handle = {
    nodeId: node.id,
    sessionId: node.session_id,
    startedAt: node.created_at,
    workerStartedAt: Date.now(),
    keylessSince: null,
    status: node.status,
    progress: node.progress,
    detail: null,
    listeners: new Set(),
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (timer) clearTimeout(timer);
      reg.handles.delete(node.id);
    },
  };
  reg.handles.set(node.id, h);

  let backoff = INTERVAL_MS;

  const tick = async (): Promise<void> => {
    if (stopped) return;

    const key = keyFor(node.session_id);
    if (!key) {
      // `workerStartedAt` is pushed forward on every one of these ticks, so
      // the give-up clock measures work and never waiting. Without that a frame
      // waiting for a key becomes Error, which is terminal, and `resumeSession`
      // could never revive it.
      h.keylessSince ??= Date.now();
      if (h.listeners.size === 0 && Date.now() - h.keylessSince > GIVE_UP_MS) {
        // The row stays unfinished, so the next stream starts a worker again.
        h.stop();
        return;
      }
      h.workerStartedAt = Date.now();
      timer = setTimeout(tick, 2000);
      return;
    }
    h.keylessSince = null;

    if (Date.now() - h.workerStartedAt > GIVE_UP_MS) {
      finish(h, 'Error', 'Gave up after ten minutes without a terminal status.');
      return;
    }
    if (reg.inFlight >= MAX_IN_FLIGHT) {
      timer = setTimeout(tick, INTERVAL_MS * 2);
      return;
    }

    const row = nodeRow(node.id);
    if (!row) { h.stop(); return; }

    reg.inFlight += 1;
    try {
      if (row.polling_url) await pollOnce(h, row, key);
      else await submitOnce(h, row, key);
      backoff = INTERVAL_MS;
      if (!stopped) timer = setTimeout(tick, INTERVAL_MS);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const retryable = err instanceof bfl.BflError ? err.retryable : true;
      if (!retryable) {
        finish(h, 'Error', message);
        return;
      }
      // A retryable failure is not an outcome: a full queue must never destroy
      // a version. On an unfinished node `error_detail` is why it waits.
      getDb().prepare('UPDATE node SET error_detail = ? WHERE id = ?').run(message, node.id);
      if (h.detail !== message) { h.detail = message; emitStatus(h); }
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      timer = setTimeout(tick, backoff);
    } finally {
      reg.inFlight = Math.max(0, reg.inFlight - 1);
    }
  };

  timer = setTimeout(tick, 0);
  return h;
}

/**
 * The count is every unfinished frame and not only the workers this call
 * started. A handle already exists for most rows, because the sheet opens a
 * stream for each on load, so counting new handles would always answer zero.
 */
export function resumeSession(sessionId: string): number {
  const rows = getDb().prepare(
    `SELECT * FROM node WHERE session_id = ? AND status NOT IN
       ('Stored','Request Moderated','Content Moderated','Error','Task not found')`,
  ).all(sessionId) as NodeRow[];
  let waiting = 0;
  for (const r of rows) {
    if (ensureWorker(r)) waiting += 1;
  }
  return waiting;
}
