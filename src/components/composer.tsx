'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { generateOutcomeFor, generateUnreachable, type GenerateFailure } from '@/lib/key-outcome';
import type { NodeRow } from '@/lib/node';

/*
  The composer of design/miller-columns.html: one field and one Generate button.

  Slice 3 sends a prompt and no parent, which makes a root frame. Slice 5 adds
  the parent and turns the same request into an edit.

  The field is controlled, unlike the key field beside it. The key is never held
  in React state because it must not reach the DOM or a second request. A prompt
  has neither constraint, and holding it lets the button refuse an empty one.
*/

export function Composer({ onCreated }: { onCreated: (node: NodeRow) => void }) {
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<GenerateFailure | null>(null);

  const submit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (sending || prompt.trim() === '') return;

      setSending(true);
      setFailure(null);

      let status: number;
      let body: unknown;
      try {
        const res = await fetch('/api/nodes', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ prompt: prompt.trim() }),
        });
        status = res.status;
        body = await res.json().catch(() => ({}));
      } catch {
        setFailure(generateUnreachable());
        setSending(false);
        return;
      }

      setSending(false);

      if (status === 201) {
        // The row exists before the vendor knows about it, which is what keeps
        // the frame on the sheet if the submit has to be retried.
        const { node } = body as { node?: NodeRow };
        if (node) {
          onCreated(node);
          setPrompt('');
          return;
        }
      }
      setFailure(generateOutcomeFor(status, body));
    },
    [onCreated, prompt, sending],
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="cs-prompt" className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
        Describe the frame
      </label>

      <div className="flex items-center gap-2.5">
        <input
          id="cs-prompt"
          name="prompt"
          type="text"
          autoComplete="off"
          placeholder="a red enamel coffee pot on a white windowsill"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          disabled={sending}
          className="min-w-0 flex-1 rounded-[3px] border border-line2 bg-ground px-3.5 py-3 text-[13.5px] text-text placeholder:text-faint focus:border-accent focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={sending || prompt.trim() === ''}
          className="flex-none rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent disabled:opacity-60"
        >
          {sending ? 'Sending…' : 'Generate'}
          <span className="ml-1.5 text-[9.5px] opacity-60">↵</span>
        </button>
      </div>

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
