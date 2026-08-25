import { getDb, type NodeRow } from '@/lib/db';
import { id } from '@/lib/ids';
import { setKey } from '@/lib/session';
import { MODEL } from '@/lib/bfl';

/** A session row plus a key in the in-memory map, which is what a worker needs.
 *  Pass null for a session whose visitor has not entered a key yet. */
export function newSession(key: string | null = 'bfl_test_key'): string {
  const sid = id('s');
  const now = Date.now();
  getDb().prepare('INSERT INTO session (id, created_at, last_seen_at) VALUES (?, ?, ?)')
    .run(sid, now, now);
  if (key !== null) setKey(sid, key);
  return sid;
}

interface NodeOptions {
  parentId?: string | null;
  createdAt?: number;
  pollingUrl?: string | null;
  prompt?: string;
}

export function insertNode(sessionId: string, o: NodeOptions = {}): NodeRow {
  const nodeId = id('n');
  getDb().prepare(
    `INSERT INTO node (id, session_id, parent_id, prompt, upsample, model,
                       polling_url, status, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, 'Pending', ?)`,
  ).run(nodeId, sessionId, o.parentId ?? null, o.prompt ?? 'a red enamel coffee pot',
        MODEL, o.pollingUrl ?? null, o.createdAt ?? Date.now());
  return row(nodeId);
}

export function row(nodeId: string): NodeRow {
  return getDb().prepare('SELECT * FROM node WHERE id = ?').get(nodeId) as NodeRow;
}

/** A PNG that carries real dimensions in its header and nothing else. */
export function pngBytes(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  b.writeUInt32BE(0x89504e47, 0);
  b.writeUInt32BE(0x0d0a1a0a, 4);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

/** A JPEG stripped down to the SOF0 frame header the parser looks for. */
export function jpegBytes(width: number, height: number): Buffer {
  const b = Buffer.alloc(24);
  b[0] = 0xff; b[1] = 0xd8;          // SOI
  b[2] = 0xff; b[3] = 0xc0;          // SOF0
  b.writeUInt16BE(17, 4);            // segment length
  b[6] = 8;                          // sample precision
  b.writeUInt16BE(height, 7);
  b.writeUInt16BE(width, 9);
  return b;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
