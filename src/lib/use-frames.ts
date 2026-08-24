import { useCallback, useEffect, useRef, useState } from 'react';
import { startedAtFromServer } from './elapsed';
import { TERMINAL, type NodeRow, type NodeStatus } from './node';

/**
 * Every frame of the session, and the streams that keep them moving.
 *
 * This is the loop slice 3 wrote inside the sheet. It is moved here unchanged,
 * because gate 6 rests on it and the column browser around it is large enough
 * to hide a change to it. One `EventSource` per frame that is not terminal.
 * That is a requirement and not a nicety: `GET /api/nodes` starts no worker, so
 * a frame that nobody opens a stream for sits at `Pending` for ever after a
 * reload. See `docs/architecture.md` section 6.1.
 */

/** What the stream adds to the row it opens with. */
type StateEvent = NodeRow & { elapsedMs: number };

/** The status event from src/lib/poller.ts. */
interface StatusEvent {
  nodeId: string;
  status: NodeStatus;
  progress: number | null;
  elapsedMs: number;
  detail: string | null;
}

/** The failed event. It carries no row, so it is merged and never substituted. */
interface FailedEvent {
  nodeId: string;
  status: NodeStatus;
  detail: string | null;
}

export interface Clock {
  startedAt: number;
  seedMs: number;
}

/**
 * How the one read of `GET /api/nodes` went.
 *
 * `failed` exists because that read carries two answers — the frames and
 * whether the session holds a key. An empty sheet and a sheet that could not
 * be read look the same in the data and are not the same thing, and a failure
 * that is drawn as "no frames, no key" tells the visitor two false things at
 * once. Neither is corrected later, because the read happens once.
 */
export type SheetRead = 'reading' | 'ready' | 'failed';

export interface Frames {
  /** Null until the read succeeds. A failed read leaves it null, because
   *  nothing is known about the sheet, not that the sheet is empty. */
  nodes: NodeRow[] | null;
  /** Whether the server holds a key for this session. `GET /api/nodes` answers
   *  it, so nothing else has to ask. Read only when `read` is `ready`.
   *
   *  It is set by the read and by nothing else. `keyAccepted` used to raise it
   *  from the panel in the band, and issue #23 moved the key form to a page of
   *  its own: the sheet is read again on the way back, so the answer to this
   *  question comes from the server every time it changes. */
  hasKey: boolean;
  read: SheetRead;
  /** Asks again. The only way out of `failed`, short of a reload. */
  retry: () => void;
  clocks: Record<string, Clock>;
  /** Frames whose stream closed on a status answer and has not come back. */
  outOfTouch: number;
  /** Puts a row on the sheet, or replaces the one with the same id. */
  put: (row: NodeRow) => void;
}

/** The first wait before a dropped stream is reopened. It doubles to 30 s. */
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;

export function useFrames(): Frames {
  const [nodes, setNodes] = useState<NodeRow[] | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [read, setRead] = useState<SheetRead>('reading');
  /** Bumped by retry(), which is what makes the read below run again. */
  const [attempt, setAttempt] = useState(0);
  const [clocks, setClocks] = useState<Record<string, Clock>>({});
  /** Frames whose stream closed on a status and has not come back yet. */
  const [dropped, setDropped] = useState<Record<string, true>>({});
  /** Bumped when a retry is due, which is what makes the effect below run. */
  const [reopen, setReopen] = useState(0);

  const replaceRow = useCallback((row: NodeRow) => {
    setNodes((prev) => {
      if (!prev) return [row];
      const at = prev.findIndex((n) => n.id === row.id);
      if (at < 0) return [...prev, row];
      const next = prev.slice();
      next[at] = row;
      return next;
    });
  }, []);

  const mergeRow = useCallback((id: string, patch: Partial<NodeRow>) => {
    setNodes((prev) => (prev ? prev.map((n) => (n.id === id ? { ...n, ...patch } : n)) : prev));
  }, []);

  // The reading is the server's, always. A browser clock can be minutes off, so
  // the start time is derived from elapsedMs and re-derived on every event. A
  // stream that drops and reconnects therefore corrects itself.
  const anchor = useCallback((id: string, elapsedMs: number) => {
    setClocks((prev) => ({ ...prev, [id]: { startedAt: startedAtFromServer(elapsedMs), seedMs: elapsedMs } }));
  }, []);

  const heard = useCallback((id: string) => {
    setDropped((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  // Both changes belong to the click, not to the effect: React reports a
  // setState in an effect body as a cascading render, and this one has no
  // reason to be there.
  const retry = useCallback(() => {
    setRead('reading');
    setAttempt((n) => n + 1);
  }, []);

  // The whole tree, once. This route starts nothing — it only reads, and it
  // reads the session without creating one. It answers hasKey in the same
  // breath, which is why no second route has to.
  //
  // A status the route never sends, or a request that never arrives, is a
  // failure and is reported as one. It is not an empty sheet. A visitor whose
  // container was restarting must not be told that their frames are gone and
  // that they hold no key, and then be left with no way to ask again.
  useEffect(() => {
    let live = true;
    fetch('/api/nodes')
      .then((res) => {
        if (!res.ok) throw new Error(`GET /api/nodes answered ${res.status}`);
        return res.json() as Promise<{ nodes?: NodeRow[]; hasKey?: boolean }>;
      })
      .then((body) => {
        if (!live) return;
        setNodes(body.nodes ?? []);
        setHasKey(!!body.hasKey);
        setRead('ready');
      })
      .catch(() => {
        // Neither answer arrived, so neither is guessed at. `nodes` stays
        // null, which also keeps the stream effect below from running.
        if (live) setRead('failed');
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const streams = useRef<Map<string, EventSource>>(new Map());
  const retryIn = useRef<Map<string, number>>(new Map());
  const retryTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    if (!nodes) return;
    const open = streams.current;

    for (const node of nodes) {
      if (TERMINAL.has(node.status)) {
        open.get(node.id)?.close();
        open.delete(node.id);
        continue;
      }
      if (open.has(node.id)) continue;

      const source = new EventSource(`/api/nodes/${node.id}/stream`);
      open.set(node.id, source);

      // The server closes the stream on a terminal node. A close from the
      // server is what makes an EventSource reconnect, so the client closes it
      // too. Without this the browser reopens the stream every few seconds,
      // reads the same terminal state and closes again, for ever.
      const finish = (): void => {
        source.close();
        open.delete(node.id);
      };

      // A stream closes for two different reasons and the browser treats them
      // differently. A dropped connection leaves readyState at CONNECTING and
      // the browser reopens the stream itself, so there is nothing to do. A
      // status answer — a 401 once the session is evicted, a 502 while the
      // container restarts — closes it for good, and readyState is CLOSED.
      // That entry has to leave the map. Left in it, the guard above refuses
      // every reopen for the life of the page, and the frame is never heard
      // from again although the worker on the server keeps going.
      source.addEventListener('error', () => {
        if (source.readyState !== EventSource.CLOSED) return;
        finish();
        setDropped((prev) => (prev[node.id] ? prev : { ...prev, [node.id]: true }));
        const wait = Math.min((retryIn.current.get(node.id) ?? FIRST_RETRY_MS) * 2, MAX_RETRY_MS);
        retryIn.current.set(node.id, wait);
        const timer = setTimeout(() => {
          retryTimers.current.delete(timer);
          setReopen((n) => n + 1);
        }, wait);
        retryTimers.current.add(timer);
      });

      source.addEventListener('state', (event) => {
        // elapsedMs is a reading, not a column. It is taken off the payload
        // here so that the row held in state stays a row.
        const { elapsedMs, ...row } = JSON.parse((event as MessageEvent<string>).data) as StateEvent;
        // The stream answered, so the backoff starts again from the beginning.
        retryIn.current.delete(node.id);
        heard(node.id);
        replaceRow(row);
        anchor(row.id, elapsedMs);
        if (TERMINAL.has(row.status)) finish();
      });

      source.addEventListener('status', (event) => {
        const e = JSON.parse((event as MessageEvent<string>).data) as StatusEvent;
        mergeRow(e.nodeId, { status: e.status, progress: e.progress, error_detail: e.detail });
        anchor(e.nodeId, e.elapsedMs);
      });

      source.addEventListener('done', (event) => {
        // done carries the finished row, so it replaces.
        replaceRow(JSON.parse((event as MessageEvent<string>).data) as NodeRow);
        finish();
      });

      source.addEventListener('failed', (event) => {
        // failed carries no row. Merging keeps the prompt, the cost and the
        // creation time that the tile still draws.
        const e = JSON.parse((event as MessageEvent<string>).data) as FailedEvent;
        mergeRow(e.nodeId, { status: e.status, error_detail: e.detail });
        finish();
      });
    }
  }, [nodes, reopen, replaceRow, mergeRow, anchor, heard]);

  // A closed tab must not leave a connection open on the server, or a timer
  // running against a page that has gone.
  useEffect(() => {
    const open = streams.current;
    const timers = retryTimers.current;
    return () => {
      for (const source of open.values()) source.close();
      open.clear();
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // The clock on a frame whose stream dropped keeps counting, and that is
  // right: it reads the age of the frame from the server anchor, and the
  // worker on the server carries on whatever the browser hears. What is lost
  // is the news, so the browser says that and does not freeze the number.
  const outOfTouch = (nodes ?? []).filter((n) => !TERMINAL.has(n.status) && dropped[n.id]).length;

  return { nodes, hasKey, read, retry, clocks, outOfTouch, put: replaceRow };
}
