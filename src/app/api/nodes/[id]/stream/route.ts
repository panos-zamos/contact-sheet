import { db, TERMINAL, type NodeRow } from '@/lib/db';
import { currentSession } from '@/lib/session';
import { ensurePoller, handleFor, type NodeEvent } from '@/lib/poller';

/**
 * One SSE connection per open node. A reload re-attaches to a poller that is
 * already running (spec section 11 item 6) rather than starting a second one,
 * and a node that finished while the page was closed replays its final state
 * immediately and closes.
 */
export async function GET(_req: Request, ctx: RouteContext<'/api/nodes/[id]/stream'>) {
  const { id } = await ctx.params;
  const sid = await currentSession();
  if (!sid) return new Response('No session', { status: 401 });

  const node = db.prepare('SELECT * FROM node WHERE id = ? AND session_id = ?')
    .get(id, sid) as NodeRow | undefined;
  if (!node) return new Response('No such node', { status: 404 });

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (event: string, data: unknown): void => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };
      const close = (): void => {
        if (closed) return;
        closed = true;
        try { controller.close(); } catch { /* already closed by the client */ }
      };

      // Whatever the node is now, say so before anything else. A client that
      // reconnects must not have to wait for the next status change.
      send('state', node);
      if (TERMINAL.has(node.status)) { close(); return; }

      const handle = ensurePoller(node) ?? handleFor(node.id);
      if (!handle) {
        // Not terminal, but not pollable either — no polling_url was stored.
        send('failed', { nodeId: node.id, status: 'Error', detail: 'This frame never started.' });
        close();
        return;
      }

      const listener = (e: NodeEvent): void => {
        if (e.type === 'status') send('status', e);
        else if (e.type === 'done') { send('done', e.node); close(); }
        else { send('failed', e); close(); }
      };
      handle.listeners.add(listener);

      // A comment line every 20 seconds, so a proxy does not close an idle
      // connection while a long generation runs.
      const keepAlive = setInterval(() => {
        if (closed) { clearInterval(keepAlive); return; }
        try { controller.enqueue(encoder.encode(': keep-alive\n\n')); } catch { closed = true; }
      }, 20_000);

      _req.signal.addEventListener('abort', () => {
        handle.listeners.delete(listener);
        clearInterval(keepAlive);
        close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
