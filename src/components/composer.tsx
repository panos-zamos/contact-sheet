'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, type FormEvent, type RefObject } from 'react';
import { requestParent, type HeldState } from '@/lib/frame-view';
import { KEY_PAGE } from '@/lib/handoff';
import { generateOutcomeFor, generateUnreachable, type GenerateFailure } from '@/lib/key-outcome';
import type { NodeRow } from '@/lib/node';

/*
  The composer of design/miller-columns.html, and the two actions beside it.

  One endpoint serves all three ways to make a frame. Only the body differs.
  See docs/architecture.md section 7.2:

    Generate           prompt: typed          parentId: the selection  → a child
    Start a new frame  prompt: typed          parentId: none           → a root
    Vary this          prompt: the frame's    parentId: its PARENT     → a sibling

  A variation repeats the run and not the typing. It sends the frame's own
  `prompt` and its `upsample` flag, never `effective_prompt`, and it sends no
  seed, so the server picks a new one.

  The typed prompt is not held here. It belongs to the browser. The block now
  sits under the selected card, so it remounts every time the selection moves,
  and a prompt held here would be lost on every click. `sending` and `failure`
  stay, because each describes one request and each should go when the
  selection moves.

  Issue #16 makes that one string a draft for each frame. Nothing changes here:
  the composer still reads one value and calls one setter, and the browser
  decides which frame the pair belongs to. The pair is bound at the render that
  drew the field, so `onPrompt('')` after a 201 clears the draft of the frame
  the request went from and never the draft of the new child.

  The field is controlled, unlike the key field beside it. The key is never held
  in React state because it must not reach the DOM or a second request. A prompt
  has neither constraint, and holding it lets the button refuse an empty one.

  Slice 8 adds `reason`. It holds the actions shut and says why, which is what
  demo mode needs. The field stays live: what the visitor types survives into
  the real session, because the prompt string belongs to the browser.

  Issue #23 takes Generate out of that set. In demo mode it is a link to the key
  page reading `Add key to generate`, and the two sibling actions keep the shut
  state and the reason. The words the visitor typed go to the store before the
  page changes, which is how they survive the trip — see `onLeave`.
*/

/** The body of `POST /api/nodes`. Width, height and seed are left out on
 *  purpose: the server picks a seed, which is what makes a variation different
 *  from a repeat. */
interface NodeRequest {
  prompt: string;
  parentId?: string | null;
  upsample?: boolean;
}

export interface ComposerProps {
  /** What the visitor typed in this frame's field. The browser holds one draft
   *  for each frame — see the note above. */
  prompt: string;
  /** Writes that draft. It names one frame, and never the selection of the
   *  moment it is called. */
  onPrompt: (value: string) => void;
  onCreated: (node: NodeRow) => void;
  /** The frame the composer acts on. Null on an empty sheet, where Generate
   *  makes a root and the two sibling actions have no target. */
  selected?: NodeRow | null;
  /** Set when the selection stopped and holds no image. It changes what
   *  Generate targets and it replaces `Vary this` — see slice 6. Null on every
   *  frame that is an image or is still working. */
  held?: HeldState | null;
  /** Set on the field, so a click on a frame can move the focus into it. */
  fieldRef?: RefObject<HTMLInputElement | null>;
  /**
   * Why no control here can spend money, or null while they all can. Demo mode
   * sets it — see slice 8.
   *
   * The two sibling actions then carry `aria-disabled` and refuse the work, and
   * they keep their tab stop. The `disabled` attribute would take them out of
   * the tab order, and a keyboard visitor would meet buttons that do nothing
   * and no words that say why. The reason is the invitation, so it has to be
   * reachable. Generate is a link to the key page instead — issue #23.
   */
  reason?: string | null;
  /**
   * The trip to the key page, issue #23. It is set with `reason`, and it is
   * what turns Generate into `Add key to generate`.
   *
   * The callback writes what the visitor typed to the store, so the words are
   * on the other side of the page load. The browser owns the drafts and owns
   * this — see `src/lib/handoff.ts`.
   */
  onLeave?: (() => void) | null;
  /** Escape in the prompt field. The browser puts the focus back on the card
   *  this composer acts on. Absent on the empty sheet, where there is no card
   *  to go back to. */
  onEscape?: () => void;
}

export function Composer({
  prompt, onPrompt, onCreated, selected, held = null, fieldRef, reason = null,
  onLeave = null, onEscape,
}: ComposerProps) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<GenerateFailure | null>(null);

  /** One request, whatever pressed the button. `clear` is true only for the two
   *  actions that read the field, and it empties the draft of the frame the
   *  request was sent from. */
  /** One gate for all three actions. Nothing below it reaches the network. */
  const locked = reason !== null;
  /** The paragraph that says why, named by every control it holds shut.
   *
   *  The id is fixed, so only one composer on the page may carry a reason. It
   *  holds because `reason` is set in demo mode alone, and demo mode draws the
   *  browser and never the empty sheet. Give a second composer a reason and
   *  this id has to become a prop. */
  const reasonId = 'cs-locked';

  const send = useCallback(
    async (body: NodeRequest, clear: boolean) => {
      if (locked || sending) return;

      setSending(true);
      setFailure(null);

      let status: number;
      let answer: unknown;
      try {
        const res = await fetch('/api/nodes', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        status = res.status;
        answer = await res.json().catch(() => ({}));
      } catch {
        setFailure(generateUnreachable());
        setSending(false);
        return;
      }

      setSending(false);

      if (status === 201) {
        // The row exists before the vendor knows about it, which is what keeps
        // the frame on the sheet if the submit has to be retried.
        const { node } = answer as { node?: NodeRow };
        if (node) {
          onCreated(node);
          if (clear) onPrompt('');
          return;
        }
      }
      // The 404, 409 and 410 the route answers for a bad parent arrive here
      // with the server's own sentence, and generateOutcomeFor keeps it.
      setFailure(generateOutcomeFor(status, answer));
    },
    [locked, onCreated, onPrompt, sending],
  );

  const typed = prompt.trim();

  // The frame the request hangs from. It is the selection, except while the
  // selection is held: a held frame holds no image, so the route would answer
  // 409 for ever and every action on a held card would be a dead end. See
  // `requestParent`.
  const target = selected ? requestParent(selected, held) : null;

  /** The way to the key page. It writes the drafts first, so the words survive
   *  the page load, and it is one function for the link and for the key. */
  const toKeyPage = useCallback(() => {
    onLeave?.();
    router.push(KEY_PAGE);
  }, [onLeave, router]);

  const submit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      // In demo mode the button under this field is a link to the key page, so
      // the key that the button draws has to do what the button does. Enter was
      // answered with nothing here, which is the same dead end the shut button
      // was.
      if (locked) {
        toKeyPage();
        return;
      }
      if (typed === '') return;
      void send({ prompt: typed, parentId: target }, true);
    },
    [locked, send, target, toKeyPage, typed],
  );

  // Decision 2 of issue #5: this sends what is already typed rather than
  // clearing the field. Re-typing a prompt costs more than a root the visitor
  // can ignore.
  const startRoot = useCallback(() => {
    if (typed === '') return;
    void send({ prompt: typed }, true);
  }, [send, typed]);

  // The parent of a variation is the selection's parent, not the selection.
  // That one difference makes a sibling instead of a child, and a variation of
  // a root makes another root.
  //
  // `Try again` and `Run it again` are the same request. A held frame carries
  // its `prompt`, its `parent_id` and its `upsample`, and it holds no seed
  // because the worker records one only from a result. So the body of a repeat
  // is the body of a variation, to the byte, and one callback serves both.
  const vary = useCallback(() => {
    if (!selected) return;
    void send(
      {
        prompt: selected.prompt,
        parentId: selected.parent_id,
        upsample: selected.upsample === 1,
      },
      false,
    );
  }, [selected, send]);

  // `Edit prompt`, the recovery for the two moderation states. It sends
  // nothing: the same words would be held again, so the words are what has to
  // change. The frame's own `prompt` comes back, never `effective_prompt`,
  // because the visitor's words are the thing to recover.
  //
  // It overwrites what is typed. Slice 5 decision 2 protects a typed prompt
  // from a change of selection, and this is not that — the visitor pressed a
  // button that says what it does.
  const recover = useCallback(() => {
    if (locked || sending || !selected) return;
    onPrompt(selected.prompt);
    fieldRef?.current?.focus();
  }, [fieldRef, locked, onPrompt, selected, sending]);

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {/* The words follow the target and not the selection. A held frame with
          no parent sends a root, so it asks for a frame and not a change. */}
      <label htmlFor="cs-prompt" className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
        {target ? 'Describe the change' : 'Describe the frame'}
      </label>

      <div className="flex items-center gap-2.5">
        <input
          ref={fieldRef}
          id="cs-prompt"
          name="prompt"
          type="text"
          autoComplete="off"
          placeholder={
            target
              ? 'make the coffee pot deep blue'
              : 'a red enamel coffee pot on a white windowsill'
          }
          value={prompt}
          onChange={(event) => onPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !onEscape) return;
            // Some browsers empty an input on Escape, and this key is a way
            // out of the composer and never a way to lose what was typed.
            event.preventDefault();
            onEscape();
          }}
          // `readOnly` and not `disabled`, slice 9. A disabled field cannot
          // hold the focus, so pressing Generate dropped the focus to the body
          // for as long as the request ran, and the composer then remounted
          // under the new child. Read-only refuses the typing and keeps the
          // caret. `send` already refuses a second request while one is out.
          readOnly={sending}
          aria-busy={sending || undefined}
          className="min-w-0 flex-1 rounded-[3px] border border-line2 bg-ground px-3.5 py-3 text-[13.5px] text-text placeholder:text-faint read-only:opacity-60 focus:border-accent focus:outline-none"
        />
        {/* Issue #23. In demo mode this is a link and not a button: the visitor
            has no key, so there is nothing to generate, and a live control with
            a destination beats a shut one with a reason. It carries no
            `aria-disabled` and no `aria-describedby` — it is the invitation the
            reason paragraph was making, and it says the whole thing itself.

            It is live with an empty field as well. The visitor who has typed
            nothing is the one this control is for. */}
        {locked ? (
          <Link
            href={KEY_PAGE}
            onClick={() => onLeave?.()}
            className="flex-none rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent"
          >
            Add key to generate
            <span className="ml-1.5 text-[9.5px] opacity-60">↵</span>
          </Link>
        ) : (
          /* `sending` carries `aria-disabled` and never `disabled`, slice 9. A
             disabled button drops the focus the moment it is pressed, and the
             focus then lands on the body for the length of the request. The
             callbacks refuse a second request instead — `send` returns at once
             while one is out. An empty field is a real `disabled`: it is not an
             invitation and nothing is running. */
          <button
            type="submit"
            disabled={!sending && typed === ''}
            aria-disabled={sending || undefined}
            className="flex-none rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent disabled:opacity-60 aria-disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Generate'}
            <span className="ml-1.5 text-[9.5px] opacity-60">↵</span>
          </button>
        )}
      </div>

      {/* The reason every control above and below is shut. It is a plain
          paragraph and never `role="alert"`: nothing happened, and the words
          are an invitation and not a fault. Every one of the three controls
          names it, so a screen reader reads the reason with the button. */}
      {locked && (
        <p id={reasonId} className="border-l-2 border-accent pl-3 text-xs leading-relaxed text-dim">
          {reason}
        </p>
      )}

      {/* Both buttons live in the form, so both must name their type. A button
          with no type submits, and either one would run Generate instead.

          They appear only with a selection. On an empty sheet Generate already
          makes a root, and there is no frame to vary. */}
      {selected && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={startRoot}
              disabled={!locked && !sending && typed === ''}
              aria-disabled={locked || sending || undefined}
              aria-describedby={locked ? reasonId : undefined}
              className="flex-none rounded-[3px] border border-line2 px-3 py-2 text-xs text-dim hover:border-accent hover:text-accent disabled:opacity-60 aria-disabled:opacity-60 aria-disabled:hover:border-line2 aria-disabled:hover:text-dim"
            >
              Start a new frame
            </button>
            {/* One button, three labels. A held frame has one way on and
                `Vary this` is not it: a repeat of words the model held would
                be held again, and there is nothing to vary in a frame that
                made no image. The words are the drawn ones from issue #6. */}
            <button
              type="button"
              onClick={held && !held.resend ? recover : vary}
              aria-disabled={locked || sending || undefined}
              aria-describedby={locked ? reasonId : undefined}
              className="flex-none rounded-[3px] border border-line2 px-3 py-2 text-xs text-dim hover:border-accent hover:text-accent disabled:opacity-60 aria-disabled:opacity-60 aria-disabled:hover:border-line2 aria-disabled:hover:text-dim"
            >
              {held ? held.action : 'Vary this'}
            </button>
          </div>
          <p className="text-[10.5px] leading-relaxed text-faint">
            Start a new frame sends the same words with no parent.{' '}
            {held
              ? held.hint
              : 'Vary this repeats this frame at a new seed, as a sibling beside it.'}
          </p>
        </>
      )}

      <div role="status" aria-live="polite">
        {failure && (
          <div className="mt-1 flex flex-col gap-1.5 border-l-2 border-accent pl-3">
            <p className="font-mono text-[9px] tracking-[0.1em] text-accent uppercase">
              {failure.label}
            </p>
            <p className="text-sm leading-relaxed text-text">{failure.message}</p>
            <p className="text-xs leading-relaxed text-faint">{failure.hint}</p>
          </div>
        )}
      </div>
    </form>
  );
}
