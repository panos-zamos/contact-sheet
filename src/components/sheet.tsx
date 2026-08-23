'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Composer } from '@/components/composer';
import { FrameTile } from '@/components/frame-tile';
import { startedAtFromServer } from '@/lib/elapsed';
import { frameNumber } from '@/lib/frame-view';
import { TERMINAL, type NodeRow, type NodeStatus } from '@/lib/node';

/*
  The sheet. It holds every frame of the session and it owns the streams.

  One EventSource per frame that is not terminal. This is a requirement and not
  a nicety: GET /api/nodes starts no worker, so a frame that nobody opens a
  stream for sits at Pending for ever after a reload. See docs/flows.md
  section 5.

  Slice 4 replaces this grid with the five-column browser. The stream handling,
  the clock anchoring and the tile survive that; the grid does not.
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

interface Clock {
  startedAt: number;
  seedMs: number;
}

/** The first wait before a dropped stream is reopened. It doubles to 30 s. */
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;

export function Sheet() {
  const [nodes, setNodes] = useState<NodeRow[] | null>(null);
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

  // The whole tree, once. This route starts nothing — it only reads.
  useEffect(() => {
    let live = true;
    fetch('/api/nodes')
      .then((res) => (res.ok ? res.json() : { nodes: [] }))
      .then((body: { nodes?: NodeRow[] }) => {
        if (live) setNodes(body.nodes ?? []);
      })
      .catch(() => {
        if (live) setNodes([]);
      });
    return () => {
      live = false;
    };
  }, []);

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

  const edits = new Map<string, number>();
  for (const node of nodes ?? []) {
    if (node.parent_id) edits.set(node.parent_id, (edits.get(node.parent_id) ?? 0) + 1);
  }

  // The clock on a frame whose stream dropped keeps counting, and that is
  // right: it reads the age of the frame from the server anchor, and the
  // worker on the server carries on whatever the browser hears. What is lost
  // is the news, so the sheet says that and does not freeze the number.
  const outOfTouch = (nodes ?? []).filter((n) => !TERMINAL.has(n.status) && dropped[n.id]).length;

  return (
    <section className="mt-9 flex flex-col gap-6 border-t border-line pt-6">
      <Composer onCreated={replaceRow} />

      <h2 className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
        {nodes === null
          ? 'Reading your sheet…'
          : nodes.length === 0
            ? 'No frames yet'
            : `${nodes.length} ${nodes.length === 1 ? 'frame' : 'frames'}`}
      </h2>

      {outOfTouch > 0 && (
        <p role="status" aria-live="polite" className="max-w-md text-xs leading-relaxed text-dim">
          {outOfTouch === 1
            ? 'The sheet lost the connection to 1 frame and is trying again. The frame carries on either way.'
            : `The sheet lost the connection to ${outOfTouch} frames and is trying again. They carry on either way.`}
        </p>
      )}

      {nodes !== null && nodes.length === 0 && (
        <p className="max-w-md text-xs leading-relaxed text-faint">
          Type a prompt and press Generate. The frame appears here before the
          model knows about it, and it counts up until the image is on disk.
        </p>
      )}

      {nodes !== null && nodes.length > 0 && (
        <ul className="grid list-none grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-5 gap-y-2.5">
          {nodes.map((node, index) => (
            <FrameTile
              key={node.id}
              node={node}
              number={frameNumber(index)}
              clock={clocks[node.id] ?? null}
              edits={edits.get(node.id) ?? 0}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
