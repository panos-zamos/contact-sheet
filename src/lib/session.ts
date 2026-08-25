import { cookies } from 'next/headers';
import { getDb } from './db';
import { id } from './ids';

export const COOKIE = 'cs_session';

// The visitor key is held in memory only, never in SQLite and never in a log.
// A key on disk is a key in a backup. See mvp.md section 6.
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

export async function currentSession(): Promise<string | null> {
  const jar = await cookies();
  const sid = jar.get(COOKIE)?.value;
  if (!sid) return null;
  const row = getDb().prepare('SELECT id FROM session WHERE id = ?').get(sid);
  if (!row) return null;
  getDb().prepare('UPDATE session SET last_seen_at = ? WHERE id = ?').run(Date.now(), sid);
  return sid;
}

export async function ensureSession(): Promise<string> {
  const existing = await currentSession();
  if (existing) return existing;
  const sid = id('s');
  const now = Date.now();
  getDb().prepare('INSERT INTO session (id, created_at, last_seen_at) VALUES (?, ?, ?)')
    .run(sid, now, now);
  (await cookies()).set(COOKIE, sid, {
    httpOnly: true, sameSite: 'lax', path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 7,
  });
  return sid;
}
