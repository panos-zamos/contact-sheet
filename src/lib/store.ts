import fs from 'node:fs';
import path from 'node:path';
import { db, IMAGE_DIR, type ImageRow } from './db';
import { id } from './ids';

/**
 * The image directory is a data volume, not part of the build. Turbopack
 * cannot see that: a filesystem path it cannot resolve at build time makes it
 * trace the whole project into the server output, which is source and public
 * files this app never reads. The marker below tells it to leave these two
 * calls alone. Nothing about them is static — the name is a row id.
 */
function imagePath(rel: string): string {
  return path.join(/*turbopackIgnore: true*/ IMAGE_DIR, rel);
}

/** Reads pixel dimensions from a JPEG or PNG header. Null when unrecognised. */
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

/**
 * Writes the bytes, then the row. That order matters: a row whose file is
 * missing would draw a broken image on the sheet, which is the failure
 * section 4.2 exists to prevent. A file with no row is only wasted disk.
 */
export function storeImage(sessionId: string, bytes: Buffer, mime: string): string {
  const imageId = id('i');
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const rel = `${imageId}.${ext}`;
  fs.writeFileSync(imagePath(rel), bytes);

  const dim = dimensions(bytes);
  db.prepare(
    `INSERT INTO image (id, session_id, path, mime, bytes, width, height, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(imageId, sessionId, rel, mime, bytes.length, dim?.width ?? null, dim?.height ?? null, Date.now());
  return imageId;
}

export function imageRow(imageId: string): ImageRow | undefined {
  return db.prepare('SELECT * FROM image WHERE id = ?').get(imageId) as ImageRow | undefined;
}

/** Returns the bytes, or null when the row exists but the file does not. */
export function readImage(imageId: string): { row: ImageRow; bytes: Buffer } | null {
  const row = imageRow(imageId);
  if (!row) return null;
  try {
    return { row, bytes: fs.readFileSync(imagePath(row.path)) };
  } catch {
    return null;
  }
}
