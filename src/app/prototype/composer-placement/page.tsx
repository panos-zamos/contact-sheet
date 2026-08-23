'use client';

/* eslint-disable @next/next/no-img-element */

/*
  PROTOTYPE — throwaway. Not production code, and it is not on any route the
  app links to. Delete the folder and public/prototype when the question is
  answered.

  THE QUESTION
  Where does the "Describe the change" form belong, now that the selected
  column lists the selection and all of its siblings?

  Three variants of the selected column on this one route, switchable with
  ?variant=A|B|C and the bar at the bottom.

    A — Column bar     The form is sticky at the bottom of the selected
                       column, which is what slice 4 built. A header row names
                       the frame it acts on, because the position does not.
    B — Under the card The form is inside the selected card, under its meta
                       line, which is what design/miller-columns.html has. It
                       scrolls away with the frame it belongs to.
    C — Page bar       The form leaves the column and becomes a bar under the
                       whole strip, which is what mvp.md section 10 describes.

  Pick a sibling other than the first one. That is where the three disagree.

  Nothing is wired. Generate logs and does nothing.
*/

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import './prototype.css';

const VARIANTS = [
  { key: 'A', name: 'Column bar' },
  { key: 'B', name: 'Under the card' },
  { key: 'C', name: 'Page bar' },
] as const;

interface Frame {
  n: string;
  img: string;
  prompt: string;
  edits: string;
}

/** The selected generation: four siblings, all edits of frame 017. */
const SIBLINGS: Frame[] = [
  { n: '024', img: '/prototype/stage.jpg', prompt: 'a red enamel coffee pot on a white windowsill, softer light', edits: '1 edit ›' },
  { n: '025', img: '/prototype/n001.jpg', prompt: 'a red enamel coffee pot on a white windowsill, hard noon sun', edits: 'no edits' },
  { n: '026', img: '/prototype/n002.jpg', prompt: 'a red enamel coffee pot on a white windowsill, seen from above', edits: '2 edits ›' },
  { n: '027', img: '/prototype/n003.jpg', prompt: 'a red enamel coffee pot on a white windowsill, steam rising', edits: 'no edits' },
];

const OLDER: Frame[] = [
  { n: '017', img: '/prototype/n004.jpg', prompt: '', edits: '4 edits ›' },
  { n: '018', img: '/prototype/n001.jpg', prompt: '', edits: 'no edits' },
];

const NEWER: Frame[] = [
  { n: '031', img: '/prototype/n002.jpg', prompt: '', edits: 'no edits' },
];

function Card({ frame, tier, selected, onSelect, cardRef, children }: {
  frame: Frame;
  tier: 272 | 544;
  selected?: boolean;
  onSelect?: () => void;
  cardRef?: React.RefObject<HTMLDivElement | null>;
  children?: React.ReactNode;
}) {
  return (
    <div className="card" ref={cardRef} onClick={onSelect}>
      <div className={`tile s${tier}${selected ? ' is-selected' : ''}`} data-status="Stored">
        <img src={frame.img} alt={`Frame ${frame.n}`} />
        {selected && <span className="notch" aria-hidden="true" />}
      </div>
      <div className="meta">
        <span className={`frame-id${selected ? ' is-sel' : ''}`}>{frame.n}</span>
        <svg className="chk ok" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 6.4 4.7 9 10 3.2" />
        </svg>
        <span className="state">Stored</span>
        <span className="count">{frame.edits}</span>
      </div>
      {children}
    </div>
  );
}

/** The form itself is the same in all three. Only where it sits changes. */
function Composer({ target }: { target: Frame }) {
  const [text, setText] = useState('');
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => { e.preventDefault(); console.log('[prototype] generate', text, 'parent', target.n); }}
    >
      <label htmlFor="p-prompt" className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
        Describe the change to Frame {target.n}
      </label>
      <div className="flex items-center gap-2.5">
        <input
          id="p-prompt"
          type="text"
          autoComplete="off"
          placeholder="softer light, and move the pot to the left"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="min-w-0 flex-1 rounded-[3px] border border-line2 bg-ground px-3.5 py-3 text-[13.5px] text-text placeholder:text-faint focus:border-accent focus:outline-none"
        />
        <button type="submit" className="flex-none rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent">
          Generate
        </button>
        <button
          type="button"
          onClick={() => console.log('[prototype] new root with', text)}
          className="flex-none rounded-[3px] border border-line2 bg-transparent px-4 py-3 text-xs font-medium text-dim"
        >
          Start a new frame
        </button>
      </div>
    </form>
  );
}

function SelBlock({ frame }: { frame: Frame }) {
  return (
    <div className="sel-block" role="group" aria-label={`Frame ${frame.n}, the selected frame`}>
      <div className="prompt-row">
        <p className="prompt">{frame.prompt}</p>
      </div>
      <Composer target={frame} />
    </div>
  );
}

function Column({ frames, tier, head, distance }: {
  frames: Frame[]; tier: 272 | 544; head: string; distance: number;
}) {
  return (
    <section className={`col col-${tier}`} style={{ width: tier }} key={distance}>
      <h2 className="col-head">{head}</h2>
      <div className="col-list">
        {frames.map((f) => <Card key={f.n} frame={f} tier={tier} />)}
      </div>
    </section>
  );
}

function Prototype() {
  const params = useSearchParams();
  const router = useRouter();
  const asked = (params.get('variant') ?? 'A').toUpperCase();
  const variant = VARIANTS.some((v) => v.key === asked) ? asked : 'A';

  const [picked, setPicked] = useState(1);
  const selected = SIBLINGS[picked];

  // browser.tsx does the same on every change of selection. Without it the
  // prototype would show a detachment the real app does not have.
  const selCard = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    selCard.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [picked, variant]);

  const go = useCallback((step: number) => {
    const i = VARIANTS.findIndex((v) => v.key === variant);
    const next = VARIANTS[(i + step + VARIANTS.length) % VARIANTS.length].key;
    router.replace(`?variant=${next}`, { scroll: false });
  }, [router, variant]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const now = VARIANTS.find((v) => v.key === variant) ?? VARIANTS[0];

  return (
    <main className={`proto-${variant.toLowerCase()} flex h-dvh flex-col`}>
      <header className="flex-none border-b border-line px-8 py-3">
        <p className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
          Prototype · where the composer sits · click any frame in the wide column
        </p>
      </header>

      <div className="strip-wrap min-h-0 flex-1">
        <div className="strip">
          <Column frames={OLDER} tier={272} head="gen 3 · edits of 010" distance={-1} />

          <section className="col col-544" style={{ width: 544 }}>
            <h2 className="col-head">gen 4 · edits of 017 · where you are</h2>
            <div className="col-list">
              {SIBLINGS.map((f, i) => (
                <Card
                  key={f.n}
                  frame={f}
                  tier={544}
                  selected={i === picked}
                  onSelect={() => setPicked(i)}
                  cardRef={i === picked ? selCard : undefined}
                >
                  {variant === 'B' && i === picked && <SelBlock frame={f} />}
                </Card>
              ))}
            </div>
            {variant === 'A' && (
              <div className="sel-block" role="group" aria-label={`Frame ${selected.n}, the selected frame`}>
                <div className="sel-head">
                  <img src={selected.img} alt="" />
                  <span className="who">Frame {selected.n}</span>
                </div>
                <div className="prompt-row">
                  <p className="prompt">{selected.prompt}</p>
                </div>
                <Composer target={selected} />
              </div>
            )}
          </section>

          <Column frames={NEWER} tier={272} head="gen 5 · edits of 024" distance={1} />
        </div>
      </div>

      {variant === 'C' && (
        <div className="page-bar">
          <div className="inner">
            <img src={selected.img} alt="" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="who">Acting on frame {selected.n}</span>
              <p className="prompt truncate">{selected.prompt}</p>
              <Composer target={selected} />
            </div>
          </div>
        </div>
      )}

      <div className="proto-switch">
        <span className="tag">proto</span>
        <button type="button" onClick={() => go(-1)} aria-label="Previous variant">‹</button>
        <span className="now">{now.key} — {now.name}</span>
        <button type="button" onClick={() => go(1)} aria-label="Next variant">›</button>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Prototype />
    </Suspense>
  );
}
