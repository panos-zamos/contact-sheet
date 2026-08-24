'use client';

import Link from 'next/link';
import { useState, type RefObject } from 'react';
import { ThemeSwitch } from '@/components/theme-switch';
import { DEMO_CREDITS } from '@/lib/demo-tree';
import { KEY_PAGE, type Accepted, type Departure } from '@/lib/handoff';
import { formatCredits, formatSpend } from '@/lib/key-outcome';
import type { KeyLapse } from '@/lib/key-lapse';

/* One line at one height in three states, and it decides nothing. The palette
   switch is never pushed to the right end: `.build-badge` is fixed in that
   corner at z-index 2 and would paint over it. */

const MORE = 'cs-demo-more';

export interface KeyRowProps {
  held: boolean;
  lapse: KeyLapse | null;
  demoFrames: number;
  /** It decorates the held row and never decides it. */
  accepted: Accepted | null;
  onLeave: (from: Departure) => void;
  linkRef: RefObject<HTMLAnchorElement | null>;
}

function Label({ children, tone }: { children: string; tone: string }) {
  return (
    <p className={`flex-none font-mono text-[9px] tracking-[0.1em] uppercase ${tone}`}>
      {children}
    </p>
  );
}

export function KeyRow({ held, lapse, demoFrames, accepted, onLeave, linkRef }: KeyRowProps) {
  const [open, setOpen] = useState(false);

  const way = (from: Departure, words: string) => (
    <Link
      ref={linkRef}
      href={KEY_PAGE}
      onClick={() => onLeave(from)}
      className="key-link flex-none text-xs text-dim"
    >
      {words}
    </Link>
  );

  if (held) {
    return (
      <div className="key-band">
        <div className="key-row">
          {/* No live region: this arrives with the words already in it, which
              announces nothing in some readers. */}
          <Label tone="text-check-stored">{accepted ? 'Key accepted' : 'Key held'}</Label>
          {accepted && (
            <p className="flex-none font-mono text-xs text-dim">
              {formatCredits(accepted.credits)} credits
              <span className="text-faint"> — about {formatSpend(accepted.credits)}</span>
            </p>
          )}
          {accepted && accepted.resumed > 0 && (
            <p className="min-w-0 text-xs text-faint">
              {accepted.resumed === 1
                ? '1 frame was waiting for a key and now polls again.'
                : `${accepted.resumed} frames were waiting for a key and now poll again.`}
            </p>
          )}
          {way('replace', 'Use a different key')}
          <ThemeSwitch />
        </div>
      </div>
    );
  }

  if (lapse) {
    return (
      <div className="key-band">
        <div className="key-row">
          <Label tone="text-dim">{lapse.label}</Label>
          <p className="min-w-0 text-xs text-text">{lapse.hint}</p>
          {way('lapse', 'Add a key')}
          <ThemeSwitch />
        </div>
      </div>
    );
  }

  return (
    <div className="key-band">
      <div className="key-row">
        <Label tone="text-accent">An example sheet</Label>
        <p className="min-w-0 text-xs text-dim">
          These {demoFrames} frames are real. They cost {formatCredits(DEMO_CREDITS)}{' '}
          credits — about {formatSpend(DEMO_CREDITS)}.
        </p>
        <button
          type="button"
          onClick={() => setOpen((was) => !was)}
          aria-expanded={open}
          aria-controls={MORE}
          /* The drawn word stays `more`, so the name can contain it. */
          aria-label="More about the example sheet"
          className="row-more"
        >
          more
        </button>
        {way('demo', 'Add a key')}
        <ThemeSwitch />
      </div>
      {/* `hidden` and not a branch: the named block has to exist. */}
      <div id={MORE} hidden={!open} className="demo-more">
        <p>
          They were made with a real key on 23 August 2026. Move through them,
          pick any frame and read the words that made it.
        </p>
        <p>
          Two prompts start a tree here, and one of them was answered twice at
          two seeds. Both answers are still on the sheet, which is the whole
          point of this thing: no version is ever lost.
        </p>
      </div>
    </div>
  );
}
