import { db } from '@/lib/db';

/**
 * The container health check. It opens the database on purpose: the part of
 * this image most likely to be wrong is the native SQLite module, which the
 * standalone output has to carry across from the build. A check that only
 * proved the port was open would report a healthy container that cannot store
 * a single frame.
 */
export function GET() {
  try {
    db.prepare('SELECT 1').get();
    return Response.json({ ok: true });
  } catch (err) {
    console.error('health check failed', err);
    return Response.json({ ok: false }, { status: 503 });
  }
}
