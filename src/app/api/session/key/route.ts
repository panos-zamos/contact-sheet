import { ensureSession, setKey } from '@/lib/session';
import { resumeSession } from '@/lib/poller';
import * as bfl from '@/lib/bfl';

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
    const status = err instanceof bfl.BflError && err.status === 401 ? 401 : 502;
    return Response.json(
      { error: status === 401 ? 'That key was not accepted.' : 'Could not reach Black Forest Labs.' },
      { status },
    );
  }

  setKey(sid, key.trim());
  const resumed = resumeSession(sid);
  return Response.json({ credits: balance, resumed });
}
