import { Browser } from '@/components/browser';

/* A server component with no dynamic call, so `/` prerenders as static. That
   is what keeps SQLite out of the client bundle: `src/lib/db.ts` opens the
   database when the module loads. */
export default function Home() {
  return <Browser />;
}
