/**
 * `GET /i/{imageId}` and the guard that demo mode must not weaken.
 *
 * Slice 8 gives the prepared tree its own path to its bytes — committed files
 * under `public/`, served with no cookie and no row. The reason that path
 * exists at all is that this route stays closed: an image belongs to one
 * session, and anybody else is told the image is not there.
 *
 * The check is proved here and not against the development server on purpose.
 * A request that carries a valid cookie makes `currentSession` write
 * `last_seen_at` on the live database, and `data/` is state this work must not
 * touch. A request with no cookie, or with a cookie that names no row, returns
 * before any statement runs — those two are safe against a real server and
 * were also run there.
 */
import { describe, expect, it, vi } from 'vitest';
import { jpegBytes, newSession } from './helpers';

/** The cookie the mocked jar hands back. `vi.hoisted` is what lets the factory
 *  below reach it, because `vi.mock` is lifted above every import. */
const jar = vi.hoisted(() => ({ sid: null as string | null }));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'cs_session' && jar.sid !== null ? { name, value: jar.sid } : undefined,
  }),
}));

const { GET } = await import('@/app/i/[imageId]/route');
const { storeImage } = await import('@/lib/store');

/** The route reads its parameters from a promise, as Next hands them over. */
function ask(imageId: string): Promise<Response> {
  return GET(new Request(`http://localhost/i/${imageId}`), {
    params: Promise.resolve({ imageId }),
  });
}

describe('GET /i/{imageId}', () => {
  it('gives the bytes to the session that owns them', async () => {
    const owner = newSession();
    const imageId = storeImage(owner, jpegBytes(1024, 1024), 'image/jpeg');

    jar.sid = owner;
    const res = await ask(imageId);

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect((await res.arrayBuffer()).byteLength).toBe(24);
  });

  it('answers 404 to a stranger who holds a session of their own', async () => {
    const owner = newSession();
    const stranger = newSession();
    const imageId = storeImage(owner, jpegBytes(1024, 1024), 'image/jpeg');

    jar.sid = stranger;
    const res = await ask(imageId);

    // Not 403. The route says nothing about whether the image exists.
    expect(res.status).toBe(404);
  });

  it('answers 401 with no cookie at all', async () => {
    const owner = newSession();
    const imageId = storeImage(owner, jpegBytes(1024, 1024), 'image/jpeg');

    jar.sid = null;
    const res = await ask(imageId);

    expect(res.status).toBe(401);
  });

  it('answers 401 for a cookie that names no session', async () => {
    const owner = newSession();
    const imageId = storeImage(owner, jpegBytes(1024, 1024), 'image/jpeg');

    jar.sid = 's_nosuchsession';
    const res = await ask(imageId);

    expect(res.status).toBe(401);
  });

  it('answers 404 for an image id that was never stored', async () => {
    jar.sid = newSession();
    expect((await ask('i_neverstored')).status).toBe(404);
  });

  it('never serves a demo image, whatever the session', async () => {
    // A demo image has no row, so this route cannot reach it. The bytes come
    // from `public/demo/` instead. See `imageHref` in src/lib/frame-view.ts.
    jar.sid = newSession();
    expect((await ask('d_pot')).status).toBe(404);
  });
});
