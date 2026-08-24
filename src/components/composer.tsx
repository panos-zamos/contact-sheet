'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, type FormEvent, type RefObject } from 'react';
import { requestParent, type HeldState } from '@/lib/frame-view';
import { KEY_PAGE } from '@/lib/handoff';
import { generateOutcomeFor, generateUnreachable, type GenerateFailure } from '@/lib/key-outcome';
import type { NodeRow } from '@/lib/node';

/*
  One endpoint serves all three ways to make a frame, and only the body differs
  — see docs/architecture.md section 7.2. The typed prompt is not held here:
  this block remounts every time the selection moves.
*/

/** Seed is left out on purpose: the server picks one, which is what makes a
 *  variation different from a repeat. */
interface NodeRequest {
  prompt: string;
  parentId?: string | null;
  upsample?: boolean;
}

export interface ComposerProps {
  prompt: string;
  onPrompt: (value: string) => void;
  onCreated: (node: NodeRow) => void;
  selected?: NodeRow | null;
  held?: HeldState | null;
  fieldRef?: RefObject<HTMLInputElement | null>;
  /** The sibling actions then carry `aria-disabled` and keep their tab stop:
   *  `disabled` takes a control out of the tab order, and the reason is what a
   *  keyboard visitor needs to reach. */
  reason?: string | null;
  onLeave?: (() => void) | null;
  onEscape?: () => void;
}

export function Composer({
  prompt, onPrompt, onCreated, selected, held = null, fieldRef, reason = null,
  onLeave = null, onEscape,
}: ComposerProps) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<GenerateFailure | null>(null);

  const locked = reason !== null;
  /** Fixed, so only one composer on the page may carry a reason. */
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
        // The row exists before the vendor knows about it, so a retried submit
        // does not take the frame off the sheet.
        const { node } = answer as { node?: NodeRow };
        if (node) {
          onCreated(node);
          if (clear) onPrompt('');
          return;
        }
      }
      setFailure(generateOutcomeFor(status, answer));
    },
    [locked, onCreated, onPrompt, sending],
  );

  const typed = prompt.trim();

  // A held frame holds no image, so the route would answer 409 for ever.
  const target = selected ? requestParent(selected, held) : null;

  const toKeyPage = useCallback(() => {
    onLeave?.();
    router.push(KEY_PAGE);
  }, [onLeave, router]);

  const submit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      // The control under this field is a link here, so Enter must follow it.
      if (locked) {
        toKeyPage();
        return;
      }
      if (typed === '') return;
      void send({ prompt: typed, parentId: target }, true);
    },
    [locked, send, target, toKeyPage, typed],
  );

  const startRoot = useCallback(() => {
    if (typed === '') return;
    void send({ prompt: typed }, true);
  }, [send, typed]);

  // A variation takes the selection's PARENT, which is what makes a sibling.
  // `Try again` is the same request: a held frame holds no seed.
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

  // Sends nothing: the same words would be held again. The frame's own
  // `prompt` comes back and never `effective_prompt`.
  const recover = useCallback(() => {
    if (locked || sending || !selected) return;
    onPrompt(selected.prompt);
    fieldRef?.current?.focus();
  }, [fieldRef, locked, onPrompt, selected, sending]);

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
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
            // Some browsers empty an input on Escape.
            event.preventDefault();
            onEscape();
          }}
          // `readOnly` and never `disabled`. A disabled field cannot hold the
          // focus, so Generate would drop it to the body for the length of the
          // request. `send` already refuses a second request while one is out.
          readOnly={sending}
          aria-busy={sending || undefined}
          className="min-w-0 flex-1 rounded-[3px] border border-line2 bg-ground px-3.5 py-3 text-[13.5px] text-text placeholder:text-faint read-only:opacity-60 focus:border-accent focus:outline-none"
        />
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

      {/* A plain paragraph and never `role="alert"`: nothing happened. Every
          control names it, so it is read with the button. */}
      {locked && (
        <p id={reasonId} className="border-l-2 border-accent pl-3 text-xs leading-relaxed text-dim">
          {reason}
        </p>
      )}

      {/* Both buttons live in the form, so both must name their type. A button
          with no type submits, and either one would run Generate instead. */}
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
