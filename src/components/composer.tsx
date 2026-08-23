'use client';

import { useCallback, useState, type FormEvent, type RefObject } from 'react';
import { generateOutcomeFor, generateUnreachable, type GenerateFailure } from '@/lib/key-outcome';
import type { NodeRow } from '@/lib/node';

/*
  The composer of design/miller-columns.html, and the two actions beside it.

  One endpoint serves all three ways to make a frame. Only the body differs.
  See docs/flows.md section 4:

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

  The field is controlled, unlike the key field beside it. The key is never held
  in React state because it must not reach the DOM or a second request. A prompt
  has neither constraint, and holding it lets the button refuse an empty one.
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
  /** What the visitor typed. Held by the browser — see the note above. */
  prompt: string;
  onPrompt: (value: string) => void;
  onCreated: (node: NodeRow) => void;
  /** The frame the composer acts on. Null on an empty sheet, where Generate
   *  makes a root and the two sibling actions have no target. */
  selected?: NodeRow | null;
  /** Set on the field, so a click on a frame can move the focus into it. */
  fieldRef?: RefObject<HTMLInputElement | null>;
}

export function Composer({ prompt, onPrompt, onCreated, selected, fieldRef }: ComposerProps) {
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<GenerateFailure | null>(null);

  /** One request, whatever pressed the button. `clear` is true only for the two
   *  actions that read the field. */
  const send = useCallback(
    async (body: NodeRequest, clear: boolean) => {
      if (sending) return;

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
    [onCreated, onPrompt, sending],
  );

  const typed = prompt.trim();

  const submit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (typed === '') return;
      void send({ prompt: typed, parentId: selected?.id ?? null }, true);
    },
    [selected, send, typed],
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

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="cs-prompt" className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
        {selected ? 'Describe the change' : 'Describe the frame'}
      </label>

      <div className="flex items-center gap-2.5">
        <input
          ref={fieldRef}
          id="cs-prompt"
          name="prompt"
          type="text"
          autoComplete="off"
          placeholder={
            selected
              ? 'make the coffee pot deep blue'
              : 'a red enamel coffee pot on a white windowsill'
          }
          value={prompt}
          onChange={(event) => onPrompt(event.target.value)}
          disabled={sending}
          className="min-w-0 flex-1 rounded-[3px] border border-line2 bg-ground px-3.5 py-3 text-[13.5px] text-text placeholder:text-faint focus:border-accent focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={sending || typed === ''}
          className="flex-none rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent disabled:opacity-60"
        >
          {sending ? 'Sending…' : 'Generate'}
          <span className="ml-1.5 text-[9.5px] opacity-60">↵</span>
        </button>
      </div>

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
              disabled={sending || typed === ''}
              className="flex-none rounded-[3px] border border-line2 px-3 py-2 text-xs text-dim hover:border-accent hover:text-accent disabled:opacity-60"
            >
              Start a new frame
            </button>
            <button
              type="button"
              onClick={vary}
              disabled={sending}
              className="flex-none rounded-[3px] border border-line2 px-3 py-2 text-xs text-dim hover:border-accent hover:text-accent disabled:opacity-60"
            >
              Vary this
            </button>
          </div>
          <p className="text-[10.5px] leading-relaxed text-faint">
            Start a new frame sends the same words with no parent. Vary this
            repeats this frame at a new seed.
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
