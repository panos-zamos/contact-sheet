import { db } from '@/lib/db';
import { buildIdentity } from '@/lib/build-id';

/**
 * The container health check, and the deploy check.
 *
 * It opens the database on purpose: the part of this image most likely to be
 * wrong is the native SQLite module, which the standalone output has to carry
 * across from the build. A check that only proved the port was open would
 * report a healthy container that cannot store a single frame.
 *
 * It also says which build answered. Without that, `scripts/deploy.sh` waited
 * for a healthy container and printed `Live: ...` while the droplet still
 * served the previous image — the same fault as the IMAGE_TAG defect of
 * 2026-08-23, which shipped one image and started another. The script now reads
 * this answer and compares the `build` field with the build identity of the
 * image it shipped. See issue #28 and scripts/verify-build.sh.
 *
 * Adding fields is safe for the container health check. `deploy/docker-compose.yml`
 * runs `node -e "fetch(...).then(r=>process.exit(r.ok?0:1))"`, which reads the
 * HTTP status and never the body.
 *
 * The commit is on a public and unauthenticated route on purpose. It tells a
 * stranger which commit of a public repository runs here, and that is already
 * true: the same string is drawn in the build badge in the corner of the page
 * and sits in the `build` meta tag in the head. This route adds no fact that a
 * `curl` of the home page does not already give. Do not remove it on a guess —
 * the deploy check reads it, and a deploy that cannot see the build cannot tell
 * a new image from an old one.
 *
 * The two reads below stay literal. `next build` inlines only a literal
 * `process.env.NEXT_PUBLIC_...` expression, so the values must enter
 * `buildIdentity` here and not inside it.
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
    // The identity travels with a failure as well. A container that cannot open
    // SQLite is exactly the moment you need to know which image it came from.
    return Response.json({ ok: false, ...identity }, { status: 503 });
  }
}
