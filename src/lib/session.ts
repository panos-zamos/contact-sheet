import { cookies } from 'next/headers';
import { db } from './db';
import { id } from './ids';

export const COOKIE = 'cs_session';

// Section 6 of the spec: the visitor key is held in memory only, never in
// SQLite and never in a log. A restart drops every key, the visitor enters it
// again, and polling resumes. A key on disk is a key in a backup.
const holder = globalThis as unknown as { __csKeys?: Map<string, string> };
const keys: Map<string, string> = holder.__csKeys ?? (holder.__csKeys = new Map());

export function keyFor(sessionId: string): string | undefined {
  return keys.get(sessionId);
}

export function setKey(sessionId: string, key: string): void {
  keys.set(sessionId, key);
}

export function hasKey(sessionId: string): boolean {
  return keys.has(sessionId);
}

/** Reads the session cookie and touches last_seen_at, which drives eviction. */
export async function currentSession(): Promise<string | null> {
  const jar = await cookies();
  const sid = jar.get(COOKIE)?.value;
  if (!sid) return null;
  const row = db.prepare('SELECT id FROM session WHERE id = ?').get(sid);
  if (!row) return null;
  db.prepare('UPDATE session SET last_seen_at = ? WHERE id = ?').run(Date.now(), sid);
  return sid;
}

/** Reads the session, creating one if the visitor has none yet. */
export async function ensureSession(): Promise<string> {
  const existing = await currentSession();
  if (existing) return existing;
  const sid = id('s');
  const now = Date.now();
  db.prepare('INSERT INTO session (id, created_at, last_seen_at) VALUES (?, ?, ?)')
    .run(sid, now, now);
  (await cookies()).set(COOKIE, sid, {
    httpOnly: true, sameSite: 'lax', path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 7,
  });
  return sid;
}
