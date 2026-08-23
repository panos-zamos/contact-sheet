'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  formatCredits,
  formatSpend,
  outcomeFor,
  unreachableOutcome,
  type FailedOutcome,
} from '@/lib/key-outcome';

/*
  The key panel. It is the whole loop through the stack: paste a key, post it,
  read the balance.

  Slice 4 puts it in the band above the column browser and hands it the answer
  it used to ask for. `GET /api/nodes` already says whether the session holds a
  key, so the panel takes it as a prop and `GET /api/session/key` is gone. One
  question, one route.

  The key is never held. The field is uncontrolled and the value is read once,
  from the FormData of the submit, and sent. It enters no state, no storage and
  no second request. See mvp.md section 6.
*/

type Phase = 'prompt' | 'sending' | 'accepted' | 'held';

export interface KeyPanelProps {
  /** Whether the server already holds a key for this session. */
  held: boolean;
  /** Told when a key is accepted, so the browser around this can stop asking. */
  onAccepted: () => void;
}

interface Balance {
  credits: number;
  resumed: number;
}

/** The mono label of the design language — see design/miller-columns.html. */
function Label({ children, tone }: { children: string; tone: string }) {
  return (
    <p
      className={`font-mono text-[9px] tracking-[0.1em] uppercase ${tone}`}
    >
      {children}
    </p>
  );
}

export function KeyPanel({ held, onAccepted }: KeyPanelProps) {
  const [phase, setPhase] = useState<Phase>(held ? 'held' : 'prompt');
  const [balance, setBalance] = useState<Balance | null>(null);
  const [failure, setFailure] = useState<FailedOutcome | null>(null);
  const field = useRef<HTMLInputElement>(null);

  // `held` is read once, at mount. The browser mounts this only after
  // `GET /api/nodes` has answered, so the first paint is already the right
  // one and a visitor with a key never sees the form flash past.

  // A rejected key needs the field back under the cursor. An outage does not,
  // because the key in the field is still the right one.
  useEffect(() => {
    if (failure?.kind === 'rejected') field.current?.focus();
  }, [failure]);

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    // Without this the browser submits the form itself and puts the key in the
    // query string of the address bar. It is the one way this panel could leak.
    event.preventDefault();

    const form = event.currentTarget;
    const key = String(new FormData(form).get('key') ?? '');

    setPhase('sending');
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
      setPhase('prompt');
      return;
    }

    const outcome = outcomeFor(status, body);
    if (outcome.clearField) form.reset();

    if (outcome.kind === 'accepted') {
      setBalance({ credits: outcome.credits, resumed: outcome.resumed });
      setPhase('accepted');
      onAccepted();
      return;
    }
    setFailure(outcome);
    setPhase('prompt');
  }, [onAccepted]);

  const replace = useCallback(() => {
    setBalance(null);
    setFailure(null);
    setPhase('prompt');
  }, []);

  return (
    <div className="py-4">
      {/* The held state is one line. The browser under it needs the height,
          and a visitor whose key already works has nothing to read. */}
      {phase === 'held' && (
        <div className="flex flex-wrap items-center gap-3">
          <Label tone="text-check-stored">Key held</Label>
          <button
            type="button"
            onClick={replace}
            className="text-xs text-dim underline underline-offset-2 transition-colors hover:text-accent"
          >
            Use a different key
          </button>
        </div>
      )}

      {phase === 'accepted' && balance && (
        <div className="flex flex-col gap-3">
          <Label tone="text-check-stored">Key accepted</Label>
          <p className="font-mono text-2xl text-text">
            {formatCredits(balance.credits)}{' '}
            <span className="text-sm text-dim">credits</span>
          </p>
          <p className="text-xs leading-relaxed text-faint">
            About {formatSpend(balance.credits)} of generation, at one US cent a
            credit. The key is in the memory of the server for this session
            only. It is not in the database and not in a log.
          </p>
          {balance.resumed > 0 && (
            <p className="text-xs text-dim">
              {balance.resumed === 1
                ? '1 frame was waiting for a key and now polls again.'
                : `${balance.resumed} frames were waiting for a key and now poll again.`}
            </p>
          )}
          <div>
            <button
              type="button"
              onClick={replace}
              className="rounded-[3px] border border-line2 bg-transparent px-3.5 py-2 text-xs font-medium text-text transition-colors hover:border-accent hover:text-accent"
            >
              Use a different key
            </button>
          </div>
        </div>
      )}

      {(phase === 'prompt' || phase === 'sending') && (
        <form onSubmit={submit} className="flex flex-col gap-3">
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
              disabled={phase === 'sending'}
              className="min-w-0 flex-1 rounded-[3px] border border-line2 bg-ground px-3.5 py-3 font-mono text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={phase === 'sending'}
              className="flex-none rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent disabled:opacity-60"
            >
              {phase === 'sending' ? 'Checking…' : 'Continue'}
            </button>
          </div>

          <p className="max-w-md text-xs leading-relaxed text-faint">
            The key buys your own generations. The server holds it in memory for
            this session and sends it to Black Forest Labs. It never reaches the
            database, a log or a backup.
          </p>

          <div role="status" aria-live="polite">
            {failure && (
              <div
                className={`mt-1 flex flex-col gap-1.5 border-l-2 pl-3 ${
                  failure.kind === 'rejected' ? 'border-accent' : 'border-line2'
                }`}
              >
                <Label
                  tone={failure.kind === 'rejected' ? 'text-accent' : 'text-dim'}
                >
                  {failure.label}
                </Label>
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
      )}
    </div>
  );
}
