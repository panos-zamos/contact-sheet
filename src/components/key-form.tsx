'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent,
} from 'react';
import { accept, read, sessionStore, stash } from '@/lib/handoff';
import { LAPSE } from '@/lib/key-lapse';
import { outcomeFor, unreachableOutcome, type FailedOutcome } from '@/lib/key-outcome';

/*
  The key form. It is the whole loop through the stack: paste a key, post it,
  read the balance.

  Slice 2 drew it, slice 4 put it in the band above the columns, and issue #23
  gives it a page. The band was 320.5px of a 932px screen and the form was
  166.5px of that — the whole of it, privacy paragraph included, above the
  example sheet that is the thing worth showing. The band draws one row now and
  points here.

  The key is never held. The field is uncontrolled and the value is read once,
  from the FormData of the submit, and sent. It enters no state, no storage and
  no second request. See mvp.md section 6.

  Two properties of the panel are carried here whole, and one is new:

  1. `event.preventDefault()` in `submit`. Without it the browser submits the
     form itself and puts the key in the query string of the address bar.
  2. The field is `type="password"` with `autoComplete="off"`, so nothing offers
     to remember it.
  3. `method="post"`. This is new, and this page is why. The panel was mounted
     by React after the sheet had answered, so a form of its own could never be
     submitted before the handler existed. This page is prerendered, so the form
     is in the HTML and a visitor can press Enter before the JavaScript arrives.
     The default method is GET, which would put the key in the URL — the one
     thing `preventDefault` exists to stop. A POST puts it in a body that goes
     to a page route with no POST handler, and the address bar stays clean.

  What the visitor typed on the sheet is not here either. It travels in
  `src/lib/handoff.ts`, which carries the drafts and never the key.
*/

/** Nothing changes the trip while this page is open, so there is nothing to
 *  subscribe to. The three functions are module constants, because a new
 *  function on every render would make React subscribe again on every one. */
const noSubscription = () => () => {};
const departureNow = () => read(sessionStore()).from;
const noDeparture = () => null;

/** Where the focus goes on arrival, and why it is the field.

    This page is one field and one button. A visitor who pressed `Add a key`
    asked for exactly this, so the field takes the focus and the first Tab
    reaches Continue. The words that explain a lapsed key are the description of
    the field, so a screen reader reads them at the same moment.

    The document title is `Add your key`, which is what Next announces on the
    way in. */
export function KeyForm() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [failure, setFailure] = useState<FailedOutcome | null>(null);
  const field = useRef<HTMLInputElement>(null);
  /**
   * Where the visitor came from. It decides the words above the field and
   * nothing else — the state of the sheet is the sheet's business, and this
   * page never guesses at it.
   *
   * `useSyncExternalStore` and not a read during the render. This page is
   * prerendered, so the HTML carries no note, and a render that read the store
   * would draw one the server never sent. The server snapshot is what
   * hydration uses, and the store is read in the render after it.
   */
  const from = useSyncExternalStore(noSubscription, departureNow, noDeparture);

  useEffect(() => {
    field.current?.focus();
  }, []);

  // A rejected key needs the field back under the cursor. An outage does not,
  // because the key in the field is still the right one.
  useEffect(() => {
    if (failure?.kind === 'rejected') field.current?.focus();
  }, [failure]);

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    // Without this the browser submits the form itself. See the note above.
    event.preventDefault();

    const form = event.currentTarget;
    const key = String(new FormData(form).get('key') ?? '');

    setSending(true);
    setFailure(null);

    let status: number;
    let body: unknown;
    try {
      const res = await fetch('/api/session/key', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      status = res.status;
      body = await res.json().catch(() => ({}));
    } catch {
      setFailure(unreachableOutcome());
      setSending(false);
      return;
    }

    const outcome = outcomeFor(status, body);
    if (outcome.clearField) form.reset();

    if (outcome.kind === 'accepted') {
      // The words the visitor typed, and the two numbers the server just said.
      // The sheet reads both on arrival and the entry is gone the moment it
      // does. The key is in none of it.
      const store = sessionStore();
      stash(store, accept(read(store), { credits: outcome.credits, resumed: outcome.resumed }));
      setAccepted(true);
      // `replace` and not `push`. The trip is over, and a Back that came here
      // again would offer a form to a visitor whose key is already held.
      router.replace('/');
      return;
    }
    setSending(false);
    setFailure(outcome);
  }, [router]);

  /* The way back out, and the same idiom as the composer and the panel before
     it: Escape leaves the form. The handler sits on the form and not on the
     field, because the focus can also be on Continue.

     It is shut while a request is out. The answer would land on a page the
     visitor had already left, and `submit` has no way to know it was cancelled. */
  const leave = useCallback(() => {
    if (sending || accepted) return;
    router.push('/');
  }, [accepted, router, sending]);

  /** The note that says why this visitor is asked for a key again, issue #17.
   *  It names the field, so it is read with the label on arrival. */
  const lapseId = 'cs-lapse';

  return (
    <main className="flex min-h-dvh items-start justify-center px-8 py-12">
      <div className="flex w-full max-w-[544px] flex-col gap-4">
        <h1 className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
          Add your key
        </h1>

        {/* The reason the sheet sent them here, for the one state that has a
            reason. It carries no live region: it is drawn on the first paint of
            this page and never changes after it. */}
        {from === 'lapse' && (
          <div
            id={lapseId}
            className="flex flex-col gap-1.5 border-l-2 border-line2 pl-3"
          >
            <p className="font-mono text-[9px] tracking-[0.1em] text-dim uppercase">
              {LAPSE.label}
            </p>
            <p className="text-sm leading-relaxed text-text">{LAPSE.message}</p>
            <p className="text-xs leading-relaxed text-faint">{LAPSE.hint}</p>
          </div>
        )}

        <form
          method="post"
          onSubmit={submit}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            // Some browsers empty an input on Escape, and this key is a way out
            // of the form and never a way to lose what was pasted.
            event.preventDefault();
            leave();
          }}
          className="flex flex-col gap-3"
        >
          <label
            htmlFor="bfl-key"
            className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase"
          >
            Your Black Forest Labs API key
          </label>

          <div className="flex items-center gap-2.5">
            <input
              ref={field}
              id="bfl-key"
              name="key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste your key"
              disabled={sending || accepted}
              aria-describedby={from === 'lapse' ? lapseId : undefined}
              className="min-w-0 flex-1 rounded-[3px] border border-line2 bg-ground px-3.5 py-3 font-mono text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || accepted}
              className="flex-none rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent disabled:opacity-60"
            >
              {sending || accepted ? 'Checking…' : 'Continue'}
            </button>
          </div>

          <p className="text-xs leading-relaxed text-faint">
            The key buys your own generations. The server holds it in memory for
            this session and sends it to Black Forest Labs. It never reaches the
            database, a log or a backup.
          </p>

          <div role="status" aria-live="polite">
            {accepted && (
              <p className="text-sm leading-relaxed text-text">
                Key accepted. Taking you back to your sheet.
              </p>
            )}
            {failure && (
              <div
                className={`mt-1 flex flex-col gap-1.5 border-l-2 pl-3 ${
                  failure.kind === 'rejected' ? 'border-accent' : 'border-line2'
                }`}
              >
                <p
                  className={`font-mono text-[9px] tracking-[0.1em] uppercase ${
                    failure.kind === 'rejected' ? 'text-accent' : 'text-dim'
                  }`}
                >
                  {failure.label}
                </p>
                <p className="text-sm leading-relaxed text-text">
                  {failure.message}
                </p>
                <p className="text-xs leading-relaxed text-faint">
                  {failure.hint}
                </p>
              </div>
            )}
          </div>
        </form>

        {/* A link and not a button. It is a way to another page, it works
            before the JavaScript arrives, and it keeps the middle-click and the
            new tab a link gives. The 24px of height is what WCAG 2.5.8 asks of
            a target — see the `.key-link` rule. */}
        <Link href="/" className="key-link self-start text-xs text-dim">
          Back to your sheet
        </Link>
      </div>
    </main>
  );
}
