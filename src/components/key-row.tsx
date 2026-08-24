'use client';

import Link from 'next/link';
import { useState, type RefObject } from 'react';
import { ThemeSwitch } from '@/components/theme-switch';
import { DEMO_CREDITS } from '@/lib/demo-tree';
import { KEY_PAGE, type Accepted, type Departure } from '@/lib/handoff';
import { formatCredits, formatSpend } from '@/lib/key-outcome';
import type { KeyLapse } from '@/lib/key-lapse';

/*
  The row above the columns, issue #23.

  It is one line, at one height, in every state. Measured on the deployed image
  of 2026-08-24 at 1920×932: the key form was 166.5px and the demo banner 97.5px,
  so the first tile started 320.5px down — a third of the first screen, and 40%
  of an 800px laptop. The visitor who had not yet decided they wanted in was
  shown the whole form, privacy paragraph included, above the thing that would
  persuade them.

  Slice 4 met the same problem inside the panel and answered it the same way:
  the accepted state was drawn as a 195px block and became a 48px row, because
  a panel that took 147px from the column strip disagreed with itself. This row
  is that row, and the other two states join it.

    no key, no frames    the sheet is an example, and here is the way in
    no key, with frames  the key lapsed, issue #17, in the row and not above a
                         field that is no longer there
    key held             unchanged — the state, the credits, and a way to swap

  The three draw one line of 24px inside 12px of padding, so the band is the
  48px it already was with a key held, whatever the state.

  The palette switch joins the line in all three states, issue #26. It is the
  last item and it is never pushed to the right end: `.build-badge` is fixed in
  that corner at z-index 2 and would paint over it. It costs the band nothing —
  measured in Chrome at 1920, 1440, 1280 and 390, in every state, against the
  same build without it.

  The row decides nothing. `hasKey`, the lapse note and demo mode are all
  derived in the browser, from the one read of `GET /api/nodes`, and arrive here
  as props. There is no phase to seed and nothing to keep in step with the
  sheet: the panel this replaces seeded its phase once at mount so a guess could
  not stand for the life of the page, and a row with no state of its own cannot
  make that guess at all. The browser still mounts it only once the read has
  answered, so a visitor with a key never sees another state flash past.
*/

/** The words under the example sheet that do not fit in one line. They are one
 *  press away and closed to start with, which is the whole point of the row. */
const MORE = 'cs-demo-more';

export interface KeyRowProps {
  /** Whether the server holds a key for this session. */
  held: boolean;
  /** The words for a session that kept its frames and lost its key, issue #17,
   *  or null when there is nothing to say. */
  lapse: KeyLapse | null;
  /** How many frames the example sheet is drawing. It is read in the demo
   *  state alone, which is the state that draws it. */
  demoFrames: number;
  /** What the key page reported, or null. It decorates the held row and never
   *  decides it: `held` is the sheet's own answer, and a row that took its
   *  state from a value in the store could say a key is held when it is not. */
  accepted: Accepted | null;
  /** The trip to the key page is about to start. The browser writes the drafts
   *  and the departure to the store, so both survive the page load. */
  onLeave: (from: Departure) => void;
  /** The link, so the browser can put the focus back on it when the visitor
   *  comes back with no key. */
  linkRef: RefObject<HTMLAnchorElement | null>;
}

/** The mono label of the design language — see design/miller-columns.html. */
function Label({ children, tone }: { children: string; tone: string }) {
  return (
    <p className={`flex-none font-mono text-[9px] tracking-[0.1em] uppercase ${tone}`}>
      {children}
    </p>
  );
}

export function KeyRow({ held, lapse, demoFrames, accepted, onLeave, linkRef }: KeyRowProps) {
  const [open, setOpen] = useState(false);

  /** The one control that leaves this page, in every state. It carries the
   *  departure, so the key page can say why it was opened and the sheet knows
   *  where the focus goes when the visitor comes back. */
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
          {/* No live region here, and the panel had one. The row now arrives
              with the news already drawn, one page load after the key was
              taken, and a region that is mounted with words in it announces
              nothing in some readers. The browser announces the acceptance
              from the region it mounts empty for the life of the page. */}
          <Label tone="text-check-stored">{accepted ? 'Key accepted' : 'Key held'}</Label>
          {accepted && (
            <p className="flex-none font-mono text-xs text-dim">
              {formatCredits(accepted.credits)} credits
              <span className="text-faint"> — about {formatSpend(accepted.credits)}</span>
            </p>
          )}
          {/* The resumed count reports one event and is not a standing fact, so
              it is drawn only on the arrival that carried it. */}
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
          {/* The hint and not the message. It says what is safe and what to do,
              which is what a line has room for. The key page carries the whole
              note, beside the field that acts on it. */}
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
        {/* The numbers stay in the line. They are the honesty of the product —
            what the seven frames cost, in credits and in money — and they are
            the reason the banner was three sentences long. */}
        <p className="min-w-0 text-xs text-dim">
          These {demoFrames} frames are real. They cost {formatCredits(DEMO_CREDITS)}{' '}
          credits — about {formatSpend(DEMO_CREDITS)}.
        </p>
        <button
          type="button"
          onClick={() => setOpen((was) => !was)}
          aria-expanded={open}
          aria-controls={MORE}
          /* The drawn word stays `more` in both states, so the accessible name
             can stay one string and contain it. `aria-expanded` carries the
             state, which is what a screen reader reads it from. */
          aria-label="More about the example sheet"
          className="row-more"
        >
          more
        </button>
        {way('demo', 'Add a key')}
        <ThemeSwitch />
      </div>
      {/* `hidden` and not a branch. The block the control names has to exist
          for the name to be valid, and a hidden element is out of the
          accessibility tree and takes no height. */}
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
