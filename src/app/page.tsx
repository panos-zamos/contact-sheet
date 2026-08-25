import { Browser } from '@/components/browser';

/* A server component with no dynamic call, so `/` prerenders as static. That
   is what keeps SQLite out of the client bundle: `src/lib/db.ts` carries the
   native binding, which no browser can load. */
export default function Home() {
  return <Browser />;
}
