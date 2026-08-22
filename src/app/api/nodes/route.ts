import { db, type NodeRow } from '@/lib/db';
import { id } from '@/lib/ids';
import { currentSession, ensureSession, keyFor } from '@/lib/session';
import { ensureWorker } from '@/lib/poller';
import { readImage } from '@/lib/store';
import * as bfl from '@/lib/bfl';

/** The whole tree for this session. Order is creation order, so the client can
 *  build the tree in one pass without sorting. */
export async function GET() {
  const sid = await currentSession();
  if (!sid) return Response.json({ nodes: [], hasKey: false });
  const nodes = db.prepare('SELECT * FROM node WHERE session_id = ? ORDER BY created_at')
    .all(sid) as NodeRow[];
  return Response.json({ nodes, hasKey: !!keyFor(sid) });
}

interface Body {
  prompt?: string;
  parentId?: string | null;
  seed?: number | null;
  upsample?: boolean;
  width?: number;
  height?: number;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Body;
  const prompt = (body.prompt ?? '').trim();
  if (!prompt) return Response.json({ error: 'A prompt is required.' }, { status: 400 });

  const sid = await ensureSession();
  const key = keyFor(sid);
  if (!key) return Response.json({ error: 'Enter your API key first.' }, { status: 401 });

  // An edit is a generation with a parent. One node type, one endpoint.
  // These checks run here, not in the worker, so a bad parent is an answer to
  // this request instead of a frame that fails a moment later.
  if (body.parentId) {
    const parent = db.prepare('SELECT * FROM node WHERE id = ? AND session_id = ?')
      .get(body.parentId, sid) as NodeRow | undefined;
    if (!parent) return Response.json({ error: 'That frame is not on your sheet.' }, { status: 404 });
    if (!parent.image_id) {
      return Response.json({ error: 'That frame has no image to edit.' }, { status: 409 });
    }
    if (!readImage(parent.image_id)) {
      return Response.json({ error: 'That image is no longer stored.' }, { status: 410 });
    }
  }

  const nodeId = id('n');
  db.prepare(
    `INSERT INTO node (id, session_id, parent_id, prompt, upsample, model, seed, width, height,
                       status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
  ).run(nodeId, sid, body.parentId ?? null, prompt, body.upsample ? 1 : 0, bfl.MODEL,
        body.seed ?? null, body.width ?? null, body.height ?? null, Date.now());

  // The frame exists before the vendor knows about it. The worker sends it and
  // keeps sending it while the failure is transient, because a full queue must
  // never destroy a version. See mvp.md section 4.1.
  const row = db.prepare('SELECT * FROM node WHERE id = ?').get(nodeId) as NodeRow;
  ensureWorker(row);
  return Response.json({ node: row }, { status: 201 });
}
