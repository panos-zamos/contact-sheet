import { currentSession } from '@/lib/session';
import { readImage } from '@/lib/store';

/**
 * The only image source the browser ever knows. The signed delivery URL from
 * Black Forest Labs expires in ten minutes and never reaches here, which is
 * what makes a sheet still work at minute eleven (spec section 4.2).
 */
export async function GET(_req: Request, ctx: RouteContext<'/i/[imageId]'>) {
  const { imageId } = await ctx.params;
  const sid = await currentSession();
  if (!sid) return new Response('No session', { status: 401 });

  const found = readImage(imageId);
  if (!found) return new Response('Not found', { status: 404 });
  if (found.row.session_id !== sid) return new Response('Not found', { status: 404 });

  return new Response(new Uint8Array(found.bytes), {
    headers: {
      'Content-Type': found.row.mime,
      'Content-Length': String(found.row.bytes),
      // The id is derived from the content, so the bytes never change.
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
}
