import { db } from '@/lib/db';
import { buildIdentity } from '@/lib/build-id';

/**
 * It opens the database on purpose: the native SQLite module is the part of a
 * standalone image most likely to be wrong. `scripts/deploy.sh` reads the
 * `build` field to tell a new image from an old one, so do not remove it, and
 * the two reads below stay literal.
 */
export function GET() {
  const identity = buildIdentity(
    process.env.NEXT_PUBLIC_BUILD_ID,
    process.env.NEXT_PUBLIC_BUILT_AT,
  );
  try {
    db.prepare('SELECT 1').get();
    return Response.json({ ok: true, ...identity });
  } catch (err) {
    console.error('health check failed', err);
    // With a failure too: that is when the image matters most.
    return Response.json({ ok: false, ...identity }, { status: 503 });
  }
}
