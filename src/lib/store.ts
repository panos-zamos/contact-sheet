import fs from 'node:fs';
import path from 'node:path';
import { getDb, IMAGE_DIR, type ImageRow } from './db';
import { id } from './ids';

/** A path Turbopack cannot resolve at build time makes it trace the whole
 *  project into the server output, so the marker below stops it. */
function imagePath(rel: string): string {
  return path.join(/*turbopackIgnore: true*/ IMAGE_DIR, rel);
}

function dimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };   // PNG
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {               // JPEG
    let off = 2;
    while (off + 9 < buf.length) {
      if (buf[off] !== 0xff) { off++; continue; }
      const marker = buf[off + 1];
      // SOF0..SOF15, skipping the four that are not frame headers.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(off + 5), width: buf.readUInt16BE(off + 7) };
      }
      off += 2 + buf.readUInt16BE(off + 2);
    }
  }
  return null;
}

/** Bytes first, then the row: a row whose file is missing draws a broken
 *  frame, and a file with no row is only wasted disk. */
export function storeImage(sessionId: string, bytes: Buffer, mime: string): string {
  const imageId = id('i');
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const rel = `${imageId}.${ext}`;
  // The only thing that makes the directory, and the bytes go in before the
  // first query would.
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
  fs.writeFileSync(imagePath(rel), bytes);

  const dim = dimensions(bytes);
  getDb().prepare(
    `INSERT INTO image (id, session_id, path, mime, bytes, width, height, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(imageId, sessionId, rel, mime, bytes.length, dim?.width ?? null, dim?.height ?? null, Date.now());
  return imageId;
}

export function imageRow(imageId: string): ImageRow | undefined {
  return getDb().prepare('SELECT * FROM image WHERE id = ?').get(imageId) as ImageRow | undefined;
}

export function readImage(imageId: string): { row: ImageRow; bytes: Buffer } | null {
  const row = imageRow(imageId);
  if (!row) return null;
  try {
    return { row, bytes: fs.readFileSync(imagePath(row.path)) };
  } catch {
    return null;
  }
}
