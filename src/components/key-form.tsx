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
  THE KEY IS NEVER HELD: the field is uncontrolled and the value is read once
  from the FormData of the submit.

  Three properties keep it out of the address bar, and all three are needed.
  `preventDefault` in `submit`, `type="password"` with `autoComplete="off"`, and
  `method="post"` — this page is prerendered, so a visitor can press Enter
  before the JavaScript arrives and the default GET would put the key in the URL.
*/

/** Module constants: a new function each render resubscribes React. */
const noSubscription = () => () => {};
const departureNow = () => read(sessionStore()).from;
const noDeparture = () => null;

/** The lapse note is the field's description, so they are read together. */
export function KeyForm() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [failure, setFailure] = useState<FailedOutcome | null>(null);
  const field = useRef<HTMLInputElement>(null);
  // Not a read during the render: this page is prerendered, so that would draw
  // a note the server never sent.
  const from = useSyncExternalStore(noSubscription, departureNow, noDeparture);

  useEffect(() => {
    field.current?.focus();
  }, []);

  // An outage does not: the key in the field is still the right one.
  useEffect(() => {
    if (failure?.kind === 'rejected') field.current?.focus();
  }, [failure]);

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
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
      const store = sessionStore();
      stash(store, accept(read(store), { credits: outcome.credits, resumed: outcome.resumed }));
      setAccepted(true);
      // `replace` and not `push`: a Back would otherwise offer a form to a
      // visitor whose key is already held.
      router.replace('/');
      return;
    }
    setSending(false);
    setFailure(outcome);
  }, [router]);

  /* On the form and not the field, because the focus can also be on Continue.
     Shut while a request is out: the answer would land on a page they left. */
  const leave = useCallback(() => {
    if (sending || accepted) return;
    router.push('/');
  }, [accepted, router, sending]);

  const lapseId = 'cs-lapse';

  return (
    <main className="flex min-h-dvh items-start justify-center px-8 py-12">
      <div className="flex w-full max-w-[544px] flex-col gap-4">
        <h1 className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
          Add your key
        </h1>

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

        {/* A link, so it works before the JavaScript arrives. The 24px is
            what WCAG 2.5.8 asks of a target. */}
        <Link href="/" className="key-link self-start text-xs text-dim">
          Back to your sheet
        </Link>
      </div>
    </main>
  );
}
