/**
 * Work on a node belongs to the server (spec section 8). One worker per
 * unfinished node, never one per open tab. That keeps the key server side,
 * survives a page reload, and means a reload re-attaches to a worker that is
 * already running rather than starting a second one.
 *
 * A worker owns both phases of a node. A node with no `polling_url` has not
 * reached the vendor yet, so the worker submits it. A node with one is polled.
 * The two phases share the key lookup, the concurrency ceiling, the retry
 * rules and the give-up clock, so they share a worker.
 */
import { db, TERMINAL, type NodeRow, type NodeStatus } from './db';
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
      /** Set while a transient failure is being retried. Null when all is well. */
      detail: string | null;
    }
  | { type: 'done'; nodeId: string; node: NodeRow }
  | { type: 'failed'; nodeId: string; status: NodeStatus; detail: string | null };

type Listener = (e: NodeEvent) => void;

interface Handle {
  nodeId: string;
  sessionId: string;
  /** When the frame was made. This is the age the visitor sees. */
  startedAt: number;
  /** When this worker started. The give-up clock measures this, not the age,
   *  so a frame resumed after a restart gets a full attempt instead of being
   *  thrown away for having waited while nothing was running. */
  workerStartedAt: number;
  /** When this worker first found no key, or null while a key is there. A
   *  worker that nobody watches is reaped after it waits this long, so a
   *  closed tab does not leave a timer running for the life of the process. */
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

// Survives hot reload, so a dev restart does not orphan a running worker.
const holder = globalThis as unknown as { __csPoll?: Registry };
const reg: Registry = holder.__csPoll ?? (holder.__csPoll = { handles: new Map(), inFlight: 0 });

export function handleFor(nodeId: string): Handle | undefined {
  return reg.handles.get(nodeId);
}

function nodeRow(nodeId: string): NodeRow | undefined {
  return db.prepare('SELECT * FROM node WHERE id = ?').get(nodeId) as NodeRow | undefined;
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
  db.prepare('UPDATE node SET status = ?, error_detail = COALESCE(?, error_detail) WHERE id = ?')
    .run(status, detail ?? null, nodeId);
}

function finish(h: Handle, status: NodeStatus, detail: string | null): void {
  setStatus(h.nodeId, status, detail);
  db.prepare('UPDATE node SET finished_at = ? WHERE id = ?').run(Date.now(), h.nodeId);
  const row = nodeRow(h.nodeId);
  if (status === 'Stored' && row) emit(h, { type: 'done', nodeId: h.nodeId, node: row });
  else emit(h, { type: 'failed', nodeId: h.nodeId, status, detail });
  h.stop();
}

/**
 * Sends the node to the vendor and records the task. Throws a BflError, which
 * the caller classifies: a 429 here means no task was created, so the same
 * body must be sent again. A 429 while polling means the opposite, and is
 * handled in `pollOnce`, which never resubmits.
 */
async function submitOnce(h: Handle, row: NodeRow, key: string): Promise<void> {
  let inputImage: bfl.CreateInput['inputImage'];
  if (row.parent_id) {
    const parent = nodeRow(row.parent_id);
    const img = parent?.image_id ? readImage(parent.image_id) : null;
    // The parent image is gone, so no retry can ever succeed.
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

  db.prepare(
    `UPDATE node SET task_id = ?, polling_url = ?, cost_credits = ?,
                     input_mp = ?, output_mp = ?, error_detail = NULL
     WHERE id = ?`,
  ).run(created.id, created.polling_url, created.cost, created.inputMp, created.outputMp, row.id);

  if (h.detail !== null) { h.detail = null; emitStatus(h); }
}

/** One poll. Finishes the node when it reaches a terminal state. */
async function pollOnce(h: Handle, row: NodeRow, key: string): Promise<void> {
  const r = await bfl.poll(key, row.polling_url!);

  // The vendor answered, so a reason recorded while it did not is stale. This
  // has to happen before any terminal write, which keeps whatever detail is
  // there rather than replacing it.
  if (row.error_detail !== null) {
    db.prepare('UPDATE node SET error_detail = NULL WHERE id = ?').run(row.id);
  }
  const status = r.status as NodeStatus;

  // progress moves on the FLUX.1 line and is always null on FLUX.2, so it
  // is stored as it arrives and the interface draws a bar only when it is
  // a real number. See mvp.md section 4.1.
  if (r.progress !== h.progress) {
    h.progress = r.progress;
    db.prepare('UPDATE node SET progress = ? WHERE id = ?').run(r.progress, row.id);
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
    db.prepare(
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

/**
 * Starts a worker for a node, or returns the running one. Safe to call from a
 * reload: a node already being worked is never worked twice.
 */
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
      // The container restarted and the visitor has not re-entered the key.
      // Wait rather than fail: section 6 says nothing is lost except the wait.
      //
      // The give-up clock is pushed forward on every one of these ticks, so it
      // measures work and not waiting. Read the other way round, a frame that
      // waits more than ten minutes for a key becomes Error, and Error is
      // terminal, so resumeSession can never revive it. The wait would then
      // destroy the frame it is there to protect.
      h.keylessSince ??= Date.now();
      if (h.listeners.size === 0 && Date.now() - h.keylessSince > GIVE_UP_MS) {
        // Nobody holds the page open and no key has arrived for ten minutes.
        // Stop the worker, and do not touch the row: it stays unfinished, so
        // resumeSession starts a new worker the moment a key is entered, and
        // so does the next stream a visitor opens. A waiting worker that no
        // browser watches is a timer that would otherwise run for the life of
        // the process.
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
    // Respect the documented per-key concurrency before spending a request.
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
      // A retryable failure is not an outcome. The frame stays on the sheet
      // and the worker keeps trying, because a full queue must never destroy
      // a version. `error_detail` on an unfinished node is the transient
      // reason it is waiting, and it is cleared on the next success.
      db.prepare('UPDATE node SET error_detail = ? WHERE id = ?').run(message, node.id);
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
 * Restarts work on every unfinished node in a session, and returns how many
 * frames move because of the key that was just entered. Called from
 * `POST /api/session/key`, which is the moment a restarted container can resume
 * (spec section 6). A node that was never submitted resumes too.
 *
 * **The count is every unfinished frame, not only the workers this call
 * started.** A worker with no key does no work: every tick returns at the key
 * check and pushes the give-up clock forward. So a handle is not work, and
 * skipping the rows that had one counted the wrong thing.
 *
 * It also counted nothing at all. The sheet opens a stream for every unfinished
 * frame as soon as the page loads, `GET /api/nodes/:id/stream` calls
 * `ensureWorker`, and a handle therefore exists long before a visitor pastes a
 * key. Every row was skipped and the answer was always zero.
 *
 * The route decides whether the number is worth showing. A visitor who replaces
 * a key that already worked had nothing waiting.
 */
export function resumeSession(sessionId: string): number {
  const rows = db.prepare(
    `SELECT * FROM node WHERE session_id = ? AND status NOT IN
       ('Stored','Request Moderated','Content Moderated','Error','Task not found')`,
  ).all(sessionId) as NodeRow[];
  let waiting = 0;
  for (const r of rows) {
    // ensureWorker starts the ones with no worker and gives back the handle of
    // the ones that were idling without a key. Both move now, so both count.
    // It answers null only for a row that reached a terminal status since the
    // SELECT, and that one moves nowhere.
    if (ensureWorker(r)) waiting += 1;
  }
  return waiting;
}
