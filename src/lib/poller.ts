/**
 * Polling belongs to the server (spec section 8). One poller per in-flight
 * node, never one per open tab. That keeps the key server side, survives a
 * page reload, and means a reload re-attaches to a poller that is already
 * running rather than starting a second one.
 */
import { db, TERMINAL, type NodeRow, type NodeStatus } from './db';
import { keyFor } from './session';
import * as bfl from './bfl';
import { storeImage } from './store';

const INTERVAL_MS = 500;          // the vendor's own examples use 500 ms
const MAX_IN_FLIGHT = 24;         // the documented per-key concurrency
const MAX_BACKOFF_MS = 30_000;
const GIVE_UP_MS = 10 * 60_000;

export type NodeEvent =
  | { type: 'status'; nodeId: string; status: NodeStatus; progress: number | null; elapsedMs: number }
  | { type: 'done'; nodeId: string; node: NodeRow }
  | { type: 'failed'; nodeId: string; status: NodeStatus; detail: string | null };

type Listener = (e: NodeEvent) => void;

interface Handle {
  nodeId: string;
  sessionId: string;
  startedAt: number;
  status: NodeStatus;
  progress: number | null;
  listeners: Set<Listener>;
  stop: () => void;
}

interface Registry { handles: Map<string, Handle>; inFlight: number }

// Survives hot reload, so a dev restart does not orphan a running poller.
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
    try { l(e); } catch { /* a dead SSE connection must not stop the poller */ }
  }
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
 * Starts a poller for a node, or returns the running one. Safe to call from a
 * reload: a node already being polled is never polled twice.
 */
export function ensurePoller(node: NodeRow): Handle | null {
  const existing = reg.handles.get(node.id);
  if (existing) return existing;
  if (TERMINAL.has(node.status)) return null;
  if (!node.polling_url) return null;

  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  const h: Handle = {
    nodeId: node.id,
    sessionId: node.session_id,
    startedAt: node.created_at,
    status: node.status,
    progress: node.progress,
    listeners: new Set(),
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (timer) clearTimeout(timer);
      reg.handles.delete(node.id);
      reg.inFlight = Math.max(0, reg.inFlight - 1);
    },
  };
  reg.handles.set(node.id, h);
  reg.inFlight += 1;

  let backoff = INTERVAL_MS;

  const tick = async (): Promise<void> => {
    if (stopped) return;

    if (Date.now() - h.startedAt > GIVE_UP_MS) {
      finish(h, 'Error', 'Gave up after ten minutes without a terminal status.');
      return;
    }
    const key = keyFor(node.session_id);
    if (!key) {
      // The container restarted and the visitor has not re-entered the key.
      // Wait rather than fail: section 6 says nothing is lost except the wait.
      timer = setTimeout(tick, 2000);
      return;
    }
    // Respect the documented per-key concurrency before spending a request.
    if (reg.inFlight > MAX_IN_FLIGHT) {
      timer = setTimeout(tick, INTERVAL_MS * 2);
      return;
    }

    try {
      const r = await bfl.poll(key, node.polling_url!);
      backoff = INTERVAL_MS;
      const status = r.status as NodeStatus;

      // progress moves on the FLUX.1 line and is always null on FLUX.2, so it
      // is stored as it arrives and the interface draws a bar only when it is
      // a real number. See mvp.md section 4.1.
      if (r.progress !== h.progress) {
        h.progress = r.progress;
        db.prepare('UPDATE node SET progress = ? WHERE id = ?').run(r.progress, node.id);
      }
      if (status !== h.status || r.progress !== null) {
        h.status = status;
        if (status !== 'Ready') setStatus(node.id, status);
        emit(h, {
          type: 'status', nodeId: node.id, status,
          progress: r.progress, elapsedMs: Date.now() - h.startedAt,
        });
      }

      if (status === 'Ready') {
        const url = r.result?.sample;
        if (!url) { finish(h, 'Error', 'Ready with no sample URL.'); return; }
        const { bytes, mime } = await bfl.fetchSample(url);
        const imageId = storeImage(node.session_id, bytes, mime);
        db.prepare(
          `UPDATE node SET image_id = ?, effective_prompt = COALESCE(?, effective_prompt),
                           seed = COALESCE(seed, ?) WHERE id = ?`,
        ).run(imageId, r.result?.prompt ?? null, r.result?.seed ?? null, node.id);
        finish(h, 'Stored', null);
        return;
      }
      if (TERMINAL.has(status)) {
        finish(h, status, typeof r.details === 'string' ? r.details : null);
        return;
      }
      timer = setTimeout(tick, INTERVAL_MS);
    } catch (err) {
      const retryable = err instanceof bfl.BflError ? err.retryable : true;
      if (!retryable) {
        finish(h, 'Error', err instanceof Error ? err.message : String(err));
        return;
      }
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      timer = setTimeout(tick, backoff);
    }
  };

  timer = setTimeout(tick, 0);
  return h;
}

/**
 * Restarts polling for every unfinished node in a session. Called when a
 * visitor enters their key, which is the moment a restarted container can
 * resume (spec section 6).
 */
export function resumeSession(sessionId: string): number {
  const rows = db.prepare(
    `SELECT * FROM node WHERE session_id = ? AND status NOT IN
       ('Stored','Request Moderated','Content Moderated','Error','Task not found')`,
  ).all(sessionId) as NodeRow[];
  let started = 0;
  for (const r of rows) if (ensurePoller(r)) started += 1;
  return started;
}
