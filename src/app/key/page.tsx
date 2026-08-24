import type { Metadata } from 'next';
import { KeyForm } from '@/components/key-form';

/* A server component with no dynamic call, so it prerenders as static. Nothing
   here reads the session: the form posts from the browser. */

/** Next announces this on the way in, so a screen reader visitor hears where
 *  they landed. */
export const metadata: Metadata = { title: 'Add your key' };

export default function KeyPageRoute() {
  return <KeyForm />;
}
