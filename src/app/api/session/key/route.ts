import { ensureSession, hasKey, setKey } from '@/lib/session';
import { resumeSession } from '@/lib/poller';
import * as bfl from '@/lib/bfl';

/* There is no GET here. `GET /api/nodes` answers "does this session hold a
   key" beside the tree, and it creates no session, so a visitor with no cookie
   costs no row. */

export async function POST(request: Request) {
  const { key } = (await request.json().catch(() => ({}))) as { key?: string };
  if (!key || typeof key !== 'string' || key.length < 8) {
    return Response.json({ error: 'Enter your Black Forest Labs API key.' }, { status: 400 });
  }
  const sid = await ensureSession();

  let balance: number;
  try {
    balance = await bfl.credits(key.trim());
  } catch (err) {
    // Two answers only: the key is wrong, or the vendor did not answer. The
    // route keeps 401 outward, whatever the vendor sent inward.
    const rejected = err instanceof bfl.BflError && bfl.isKeyRejection(err.status);
    const status = rejected ? 401 : 502;
    return Response.json(
      { error: status === 401 ? 'That key was not accepted.' : 'Could not reach Black Forest Labs.' },
      { status },
    );
  }

  // Only the first key of a session unblocks frames, so a replacement reports
  // no count. `resumeSession` still runs: it gives a worker to any frame with
  // none.
  const wasHeld = hasKey(sid);
  setKey(sid, key.trim());
  const resumed = resumeSession(sid);
  return Response.json({ credits: balance, resumed: wasHeld ? 0 : resumed });
}
