'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { KeyLapse } from '@/lib/key-lapse';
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
  /**
   * The words for a session that kept its frames and lost its key, issue #17,
   * or null when there is nothing to say. The browser derives it — see
   * `src/lib/key-lapse.ts` — and this panel draws it and decides nothing.
   *
   * It is a prop and never a phase. The phase below is read once at mount and
   * is never asked again, so a phase that carried this news would stand for the
   * life of the page and would still be there after the key was accepted. This
   * prop is derived from the same `hasKey` as everything else in the browser,
   * so it turns null in the same beat.
   */
  lapse: KeyLapse | null;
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

export function KeyPanel({ held, lapse, onAccepted }: KeyPanelProps) {
  const [phase, setPhase] = useState<Phase>(held ? 'held' : 'prompt');
  /*
    Whether the server holds a key at all. It is seeded from the same prop and
    at the same moment as the phase, for the same reason, and it turns true when
    a key is accepted. It never turns false: nothing in this interface removes a
    key from the server. It decides one thing — whether Cancel has a state to
    return to.
  */
  const [onServer, setOnServer] = useState(held);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [failure, setFailure] = useState<FailedOutcome | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const replaceButton = useRef<HTMLButtonElement>(null);
  /*
    Where the focus goes after the next render.

    The panel swaps a row for a form and a form for a row, and the control that
    had the focus goes with it. Measured before this was here: pressing `Use a
    different key` left the focus on the body, and so did a key that was
    accepted. A keyboard visitor then had to walk from the top of the page
    again.

    It is a ref and not state, so the first paint keeps whatever focus it had. A
    visitor who never touched the panel never loses their place to it.
  */
  const pendingFocus = useRef<'field' | 'row' | null>(null);

  // `held` is read once, at mount. The browser mounts this only after
  // `GET /api/nodes` has answered, so the first paint is already the right
  // one and a visitor with a key never sees the form flash past.

  // A rejected key needs the field back under the cursor. An outage does not,
  // because the key in the field is still the right one.
  useEffect(() => {
    if (failure?.kind === 'rejected') field.current?.focus();
  }, [failure]);

  // The one place the focus moves. It runs on a phase change and only when the
  // phase that asked for the move set the ref.
  useEffect(() => {
    const want = pendingFocus.current;
    if (!want) return;
    pendingFocus.current = null;
    const target = want === 'field' ? field.current : replaceButton.current;
    target?.focus();
  }, [phase]);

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
      setOnServer(true);
      pendingFocus.current = 'row';
      setPhase('accepted');
      onAccepted();
      return;
    }
    setFailure(outcome);
    setPhase('prompt');
  }, [onAccepted]);

  // The balance is not cleared here. The server still holds the key that earned
  // it, and Cancel below returns to a row that must still be true.
  const replace = useCallback(() => {
    setFailure(null);
    pendingFocus.current = 'field';
    setPhase('prompt');
  }, []);

  /*
    The way back out of the form.

    Escape is the same idiom as the composer, which uses it to leave a block and
    put the focus back on the thing above. The handler sits on the form and not
    on the field, because the focus can also be on Continue or on Cancel.

    Both doors are shut while a request is out. The answer would land on a state
    the visitor had already left, and `submit` has no way to know it was
    cancelled.
  */
  const canCancel = onServer && phase === 'prompt';

  const cancel = useCallback(() => {
    setFailure(null);
    pendingFocus.current = 'row';
    setPhase('held');
  }, []);

  return (
    <div className="py-4">
      {/*
        One row for both states with a key.

        Slice 4 drew the accepted state as a tall block: a heading, the credits
        at 24px, a paragraph and a button. It was 195px against the 48px of the
        held row, so accepting a key took 147px from the column strip and a
        reload gave them back. The panel disagreed with itself.

        The phase is right, and the drawing was wrong. `accepted` and `held` are
        the same fact — the server holds a key — so they draw the same row and
        differ in one word. The credits join the row when they are known.

        The privacy paragraph is gone with the block. The prompt phase makes the
        same statement above the field, which the visitor has just read, so the
        repeat cost 90px of the sheet and said nothing new.
      */}
      {(phase === 'held' || phase === 'accepted') && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {/* The live region carries the words only. A region that held the
              button as well would read the button out again on every change. */}
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <Label tone="text-check-stored">
              {phase === 'accepted' ? 'Key accepted' : 'Key held'}
            </Label>
            {balance && (
              <p className="font-mono text-xs text-dim">
                {formatCredits(balance.credits)} credits
                <span className="text-faint">
                  {' '}
                  — about {formatSpend(balance.credits)}
                </span>
              </p>
            )}
            {/* The resumed count reports one event and is not a standing fact,
                so it leaves with the phase that reported it. The credits stay,
                because the server still holds the key that earned them. */}
            {phase === 'accepted' && balance && balance.resumed > 0 && (
              <p className="text-xs text-faint">
                {balance.resumed === 1
                  ? '1 frame was waiting for a key and now polls again.'
                  : `${balance.resumed} frames were waiting for a key and now poll again.`}
              </p>
            )}
          </div>
          <button
            ref={replaceButton}
            type="button"
            onClick={replace}
            className="text-xs text-dim underline underline-offset-2 transition-colors hover:text-accent"
          >
            Use a different key
          </button>
        </div>
      )}

      {(phase === 'prompt' || phase === 'sending') && (
        <form
          onSubmit={submit}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !canCancel) return;
            // Some browsers empty an input on Escape, and this key is a way out
            // of the form and never a way to lose what was pasted. The guard
            // above leaves Escape alone when there is nothing to return to.
            event.preventDefault();
            cancel();
          }}
          className="flex flex-col gap-3"
        >
          {/*
            Why this visitor is asked for a key again, issue #17.

            It stands above the field, so the reason arrives before the request
            it explains, and it is inside the form, so it can never be drawn
            beside the `Key accepted` row for a paint.

            It carries no live region and no role, on purpose. The prop is null
            or the same note from the first paint of this panel, and it can only
            turn null — when a key is accepted, which takes the whole form with
            it. So nothing ever arrives in a region here. A region that is
            mounted with words already in it announces nothing in some readers,
            and this panel already holds two of them, which must not nest.

            It is drawn in the quiet rule and the dim label, which is what the
            failure block below uses for everything that is not a rejection.
            The accent means "act here" — the Generate button and the ring on
            the selected frame. A visitor who pastes a wrong key would meet two
            accent blocks around one field, and neither would win. This note
            explains and reassures. The rejection under the field is the one
            that demands a new answer, so it keeps the colour.
          */}
          {lapse && (
            <div className="flex max-w-md flex-col gap-1.5 border-l-2 border-line2 pl-3">
              <Label tone="text-dim">{lapse.label}</Label>
              <p className="text-sm leading-relaxed text-text">{lapse.message}</p>
              <p className="text-xs leading-relaxed text-faint">{lapse.hint}</p>
            </div>
          )}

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
            {/* `type="button"` is load-bearing. This control is inside the
                form, and the default type is submit, which would post the key
                the visitor is trying to keep. It is drawn only when a key is
                already on the server, because there is nothing to return to
                otherwise, and it is disabled while a request is out, to match
                Continue beside it. */}
            {onServer && (
              <button
                type="button"
                onClick={cancel}
                disabled={phase === 'sending'}
                className="flex-none rounded-[3px] border border-line2 bg-transparent px-4 py-3 text-xs font-medium text-dim transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
              >
                Cancel
              </button>
            )}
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
