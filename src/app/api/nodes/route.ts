import { db, type NodeRow } from '@/lib/db';
import { id } from '@/lib/ids';
import { currentSession, ensureSession, keyFor } from '@/lib/session';
import { ensurePoller } from '@/lib/poller';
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
  let inputImage: bfl.CreateInput['inputImage'];
  let parent: NodeRow | undefined;
  if (body.parentId) {
    parent = db.prepare('SELECT * FROM node WHERE id = ? AND session_id = ?')
      .get(body.parentId, sid) as NodeRow | undefined;
    if (!parent) return Response.json({ error: 'That frame is not on your sheet.' }, { status: 404 });
    if (!parent.image_id) {
      return Response.json({ error: 'That frame has no image to edit.' }, { status: 409 });
    }
    const img = readImage(parent.image_id);
    if (!img) return Response.json({ error: 'That image is no longer stored.' }, { status: 410 });
    inputImage = { mime: img.row.mime, base64: img.bytes.toString('base64') };
  }

  const nodeId = id('n');
  const now = Date.now();
  db.prepare(
    `INSERT INTO node (id, session_id, parent_id, prompt, upsample, model, seed, width, height,
                       status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
  ).run(nodeId, sid, parent?.id ?? null, prompt, body.upsample ? 1 : 0, bfl.MODEL,
        body.seed ?? null, body.width ?? null, body.height ?? null, now);

  try {
    const created = await bfl.create(key, {
      prompt, inputImage, seed: body.seed ?? null,
      width: body.width, height: body.height, upsample: !!body.upsample,
    });
    db.prepare('UPDATE node SET task_id = ?, polling_url = ?, cost_credits = ? WHERE id = ?')
      .run(created.id, created.polling_url, created.cost, nodeId);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    db.prepare("UPDATE node SET status = 'Error', error_detail = ?, finished_at = ? WHERE id = ?")
      .run(detail, Date.now(), nodeId);
    const failed = db.prepare('SELECT * FROM node WHERE id = ?').get(nodeId) as NodeRow;
    return Response.json({ node: failed }, { status: 502 });
  }

  const row = db.prepare('SELECT * FROM node WHERE id = ?').get(nodeId) as NodeRow;
  ensurePoller(row);
  return Response.json({ node: row }, { status: 201 });
}
