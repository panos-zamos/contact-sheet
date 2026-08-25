/**
 * The store writes the file before the row. Section 4.2 of the spec names the
 * failure that ordering prevents: a row whose file is missing draws a broken
 * frame on the sheet, while a file with no row is only wasted disk.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { getDb, IMAGE_DIR, migrate } from '@/lib/db';
import { imageRow, readImage, storeImage } from '@/lib/store';
import { jpegBytes, newSession, pngBytes } from './helpers';

function imageCount(sessionId: string): number {
  const r = getDb().prepare('SELECT count(*) AS n FROM image WHERE session_id = ?')
    .get(sessionId) as { n: number };
  return r.n;
}

afterEach(() => {
  // Undo the sabotage in the ordering test, whatever the outcome was.
  if (fs.existsSync(IMAGE_DIR) && !fs.statSync(IMAGE_DIR).isDirectory()) {
    fs.rmSync(IMAGE_DIR);
  }
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
});

describe('storeImage', () => {
  it('writes the file and the row together', () => {
    const sid = newSession();
    const imageId = storeImage(sid, pngBytes(1024, 768), 'image/png');
    const row = imageRow(imageId)!;
    expect(row.width).toBe(1024);
    expect(row.height).toBe(768);
    expect(fs.existsSync(path.join(IMAGE_DIR, row.path))).toBe(true);
  });

  it('reads dimensions from a JPEG frame header', () => {
    const sid = newSession();
    const imageId = storeImage(sid, jpegBytes(1536, 1152), 'image/jpeg');
    expect(imageRow(imageId)).toMatchObject({ width: 1536, height: 1152 });
  });

  it('stores an unrecognised format with no dimensions rather than failing', () => {
    const sid = newSession();
    const imageId = storeImage(sid, Buffer.from('not an image at all'), 'image/webp');
    expect(imageRow(imageId)).toMatchObject({ width: null, height: null });
  });

  it('inserts no row when the file cannot be written', () => {
    const sid = newSession();
    // Replace the image directory with a file, so any write below it fails.
    fs.rmSync(IMAGE_DIR, { recursive: true, force: true });
    fs.writeFileSync(IMAGE_DIR, 'not a directory');

    expect(() => storeImage(sid, pngBytes(8, 8), 'image/png')).toThrow();
    expect(imageCount(sid)).toBe(0);
  });
});

describe('readImage', () => {
  it('returns null when the row survives but the file does not', () => {
    const sid = newSession();
    const imageId = storeImage(sid, pngBytes(64, 64), 'image/png');
    fs.rmSync(path.join(IMAGE_DIR, imageRow(imageId)!.path));
    expect(readImage(imageId)).toBeNull();
  });

  it('returns null for an image that was never stored', () => {
    expect(readImage('i_missing')).toBeNull();
  });
});

describe('migrate', () => {
  // Nothing else covers this. Every test run opens a new database, where the
  // schema creates every column and the migration has nothing to do. The case
  // that matters is the opposite one, and it is the case that reaches the
  // droplet: a database written before a column existed.
  it('adds a column that a database written earlier does not have', () => {
    const file = path.join(os.tmpdir(), `cs-migrate-${Date.now()}.sqlite`);
    const old = new Database(file);
    old.exec(`CREATE TABLE node (id TEXT PRIMARY KEY, status TEXT NOT NULL)`);
    old.prepare("INSERT INTO node (id, status) VALUES ('n_1', 'Stored')").run();

    migrate(old);

    const names = (old.prepare('PRAGMA table_info(node)').all() as Array<{ name: string }>)
      .map((c) => c.name);
    expect(names).toContain('progress');
    expect(names).toContain('input_mp');
    expect(names).toContain('output_mp');
    // The rows that were already there survive it.
    expect(old.prepare("SELECT status FROM node WHERE id = 'n_1'").get())
      .toEqual({ status: 'Stored' });

    // Running it twice must not fail, because it runs on every start.
    expect(() => { migrate(old); }).not.toThrow();
    old.close();
    fs.rmSync(file, { force: true });
  });
});
