import { Browser } from '@/components/browser';

/*
  The page is the column browser and nothing else.

  Slices 1 to 3 drew a panel, a title and a paragraph around the work. The
  drawn frame of design/miller-columns.html has none of them: no header, no
  chrome bar, no stage. Five columns fill the screen and every word that is
  left belongs to a frame.

  This stays a server component with no dynamic call in it, so `/` prerenders
  as static. That is the check that keeps SQLite out of the client bundle:
  `src/lib/db.ts` opens the database when the module loads, and the browser
  vocabulary lives in `src/lib/node.ts` for exactly that reason.
*/
export default function Home() {
  return <Browser />;
}
