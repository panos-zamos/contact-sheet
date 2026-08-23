import { currentSession, ensureSession, hasKey, setKey } from '@/lib/session';
import { resumeSession } from '@/lib/poller';
import * as bfl from '@/lib/bfl';

/**
 * Answers one question: does this session already hold a key?
 *
 * The panel asks on load, so that a visitor who entered a key before a reload
 * does not see the prompt again. Only the fact travels — the key stays on the
 * server. This reads the session and never creates one, so a request from a
 * visitor with no cookie costs no row and no cookie.
 */
export async function GET() {
  const sid = await currentSession();
  return Response.json({ hasKey: sid ? hasKey(sid) : false });
}

/** Takes the visitor key into memory, proves it works, and resumes any node
 *  that was still running when the container last stopped. */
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
    // The browser only needs two answers: the key is wrong, or the vendor did
    // not answer. bfl.isKeyRejection holds the measured statuses that mean the
    // first. The route keeps 401 outward, whatever the vendor sent inward.
    const rejected = err instanceof bfl.BflError && bfl.isKeyRejection(err.status);
    const status = rejected ? 401 : 502;
    return Response.json(
      { error: status === 401 ? 'That key was not accepted.' : 'Could not reach Black Forest Labs.' },
      { status },
    );
  }

  // Whether this session had a key before decides what the count means. Only
  // the first key of a session unblocks frames. A visitor who replaces a key
  // that already worked had nothing waiting, so the number is not reported —
  // resumeSession still runs, because it is what gives a worker to any frame
  // that has none.
  const wasHeld = hasKey(sid);
  setKey(sid, key.trim());
  const resumed = resumeSession(sid);
  return Response.json({ credits: balance, resumed: wasHeld ? 0 : resumed });
}
