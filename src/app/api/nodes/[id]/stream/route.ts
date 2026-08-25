import { getDb, TERMINAL, type NodeRow } from '@/lib/db';
import { currentSession } from '@/lib/session';
import { ensureWorker, type NodeEvent } from '@/lib/poller';

/** One SSE connection per open node. A reload re-attaches to a running worker
 *  rather than starting a second one. */
export async function GET(_req: Request, ctx: RouteContext<'/api/nodes/[id]/stream'>) {
  const { id } = await ctx.params;
  const sid = await currentSession();
  if (!sid) return new Response('No session', { status: 401 });

  const node = getDb().prepare('SELECT * FROM node WHERE id = ? AND session_id = ?')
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

      // The current row first, so a client that reconnects does not wait for
      // the next change. `elapsedMs` is measured here because a browser clock
      // can be minutes off. On FLUX.2 the status can stay Pending from the
      // first poll to the last, so this is the only reading a reload gets.
      send('state', { ...node, elapsedMs: Date.now() - node.created_at });
      if (TERMINAL.has(node.status)) { close(); return; }

      // Both phases: a frame with no `polling_url` is still being sent.
      const handle = ensureWorker(node);
      if (!handle) { close(); return; }

      const listener = (e: NodeEvent): void => {
        if (e.type === 'status') send('status', e);
        else if (e.type === 'done') { send('done', e.node); close(); }
        else { send('failed', e); close(); }
      };
      handle.listeners.add(listener);

      // A comment line every 20 s, so a proxy does not close an idle stream.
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
