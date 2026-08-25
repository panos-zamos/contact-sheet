import { getDb } from '@/lib/db';
import { buildIdentity } from '@/lib/build-id';

/**
 * The `SELECT 1` is the point of the route: it opens the database on the first
 * call, and the native SQLite module is the part of a standalone image most
 * likely to be wrong. `scripts/deploy.sh` reads the `build` field to tell a new
 * image from an old one, so do not remove it, and the two `process.env` reads
 * stay literal.
 */
export function GET() {
  const identity = buildIdentity(
    process.env.NEXT_PUBLIC_BUILD_ID,
    process.env.NEXT_PUBLIC_BUILT_AT,
  );
  try {
    getDb().prepare('SELECT 1').get();
    return Response.json({ ok: true, ...identity });
  } catch (err) {
    console.error('health check failed', err);
    // With a failure too: that is when the image matters most.
    return Response.json({ ok: false, ...identity }, { status: 503 });
  }
}
