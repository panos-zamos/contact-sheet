import type { Metadata } from 'next';
import { KeyForm } from '@/components/key-form';

/*
  The page that takes the key, issue #23.

  It is a way in and never the front door. `mvp.md` section 11 makes demo mode
  the landing for a visitor with no key, and `/` still is one: it prerenders as
  static, it asks for no key to draw the example sheet, and the row above the
  columns is what points here.

  Like `/`, this stays a server component with no dynamic call in it, so it
  prerenders as static as well. Nothing on it reads the session: the form posts
  to `/api/session/key`, which is the one route that holds a key, and it does so
  from the browser.
*/

/** The one page in this app with a title of its own. Next announces the title
 *  of a page it navigates to, so a screen reader visitor who presses `Add a
 *  key` hears where they landed instead of the name of the site again. */
export const metadata: Metadata = { title: 'Add your key' };

export default function KeyPageRoute() {
  return <KeyForm />;
}
