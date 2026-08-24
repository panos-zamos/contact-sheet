import { useCallback, useEffect, useRef, useState } from 'react';
import { startedAtFromServer } from './elapsed';
import { TERMINAL, type NodeRow, type NodeStatus } from './node';

/** One `EventSource` per frame that is not terminal, and that is a requirement:
 *  `GET /api/nodes` starts no worker, so a frame nobody opens a stream for sits
 *  at `Pending` for ever after a reload. See docs/architecture.md 6.1. */

type StateEvent = NodeRow & { elapsedMs: number };

interface StatusEvent {
  nodeId: string;
  status: NodeStatus;
  progress: number | null;
  elapsedMs: number;
  detail: string | null;
}

interface FailedEvent {
  nodeId: string;
  status: NodeStatus;
  detail: string | null;
}

export interface Clock {
  startedAt: number;
  seedMs: number;
}

/** `failed` is separate because an empty sheet and a sheet that could not be
 *  read look the same in the data. */
export type SheetRead = 'reading' | 'ready' | 'failed';

export interface Frames {
  /** Null until the read succeeds: unknown, not empty. */
  nodes: NodeRow[] | null;
  /** Set by the read and nothing else, so the server always answers it. */
  hasKey: boolean;
  read: SheetRead;
  retry: () => void;
  clocks: Record<string, Clock>;
  outOfTouch: number;
  put: (row: NodeRow) => void;
}

/** Doubles to 30 s. */
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;

export function useFrames(): Frames {
  const [nodes, setNodes] = useState<NodeRow[] | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [read, setRead] = useState<SheetRead>('reading');
  const [attempt, setAttempt] = useState(0);
  const [clocks, setClocks] = useState<Record<string, Clock>>({});
  const [dropped, setDropped] = useState<Record<string, true>>({});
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

  // A browser clock can be minutes off, so the start time is derived from
  // `elapsedMs` on every event and a reconnect corrects itself.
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

  // On the click, not in an effect: React reports that as a cascading render.
  const retry = useCallback(() => {
    setRead('reading');
    setAttempt((n) => n + 1);
  }, []);

  // The whole tree, once. Anything other than the answer the route sends is a
  // failure and never an empty sheet: a visitor whose container was restarting
  // must not be told their frames are gone.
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

      // A close from the server makes an EventSource reconnect, so the client
      // closes it too, or the browser reopens it every few seconds for ever.
      const finish = (): void => {
        source.close();
        open.delete(node.id);
      };

      // A dropped connection leaves `readyState` at CONNECTING and the browser
      // reopens it. A status answer leaves CLOSED, and that entry has to leave
      // the map, or the guard above refuses every reopen for the page's life.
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
        // `elapsedMs` is a reading and not a column, so it is taken off here.
        const { elapsedMs, ...row } = JSON.parse((event as MessageEvent<string>).data) as StateEvent;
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
        replaceRow(JSON.parse((event as MessageEvent<string>).data) as NodeRow);
        finish();
      });

      source.addEventListener('failed', (event) => {
        const e = JSON.parse((event as MessageEvent<string>).data) as FailedEvent;
        mergeRow(e.nodeId, { status: e.status, error_detail: e.detail });
        finish();
      });
    }
  }, [nodes, reopen, replaceRow, mergeRow, anchor, heard]);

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

  // The clock keeps counting when a stream drops: the worker carries on
  // whatever the browser hears.
  const outOfTouch = (nodes ?? []).filter((n) => !TERMINAL.has(n.status) && dropped[n.id]).length;

  return { nodes, hasKey, read, retry, clocks, outOfTouch, put: replaceRow };
}
