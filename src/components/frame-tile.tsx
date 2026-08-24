'use client';

import { type KeyboardEvent, type MouseEvent, type RefObject } from 'react';
import { formatElapsed, useElapsed } from '@/lib/elapsed';
import { frameView, imageHref, type FrameKind } from '@/lib/frame-view';
import { editLabel, editLabelShort, type Direction } from '@/lib/miller';
import type { NodeRow } from '@/lib/node';
import { NEWEST_KEY } from '@/lib/quick-nav';

/*
  The four size tiers are CSS classes and not utilities, because the tier
  changes the typography of descendants. The card is a `div` with
  `role="button"`, which a `button` element cannot hold this layout as. A frame
  off the path carries no `aria-current`, because `false` is noise.
*/

export type Tier = 68 | 136 | 272 | 544;

interface Clock {
  startedAt: number;
  /** Fills the tenth of a second before the first browser tick, so a reload
   *  never shows 0.0s under an old frame. */
  seedMs: number;
}

export interface FrameTileProps {
  node: NodeRow;
  number: string;
  clock: Clock | null;
  edits: number;
  tier: Tier;
  selected: boolean;
  onPath: boolean;
  tabIndex: number;
  /** `toField` moves the focus on to the prompt field, as a click and Space
   *  ask for. Enter and the arrows do not. */
  onSelect: (id: string, toField: boolean) => void;
  onMove: (id: string, dir: Direction) => void;
  onNewest: () => void;
  cardRef?: RefObject<HTMLDivElement | null>;
}

function Glyph({ kind }: { kind: FrameKind }) {
  const common = { viewBox: '0 0 12 12', 'aria-hidden': true, className: 'gl' };
  switch (kind) {
    case 'moderated-request':
      return (
        <svg {...common}>
          <rect x="1.5" y="1.5" width="9" height="9" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <line x1="1.5" y1="6" x2="10.5" y2="6" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'moderated-content':
      return (
        <svg {...common}>
          <rect x="1.5" y="1.5" width="9" height="9" rx="1" fill="currentColor" />
          <line x1="1.5" y1="6" x2="10.5" y2="6" stroke="var(--panel)" strokeWidth="1.8" />
        </svg>
      );
    case 'error':
      return (
        <svg {...common}>
          <path d="M6 1.5 11 10.5H1z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'not-found':
      return (
        <svg {...common}>
          <rect
            x="1.5" y="1.5" width="9" height="9" rx="1" fill="none"
            stroke="currentColor" strokeWidth="1.4" strokeDasharray="2.6 2.2"
          />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="1.5" y="1.5" width="9" height="9" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
  }
}

function editsSpoken(count: number): string {
  if (count === 0) return 'no edits';
  return count === 1 ? '1 edit' : `${count} edits`;
}

const ARROWS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

export function FrameTile({
  node, number, clock, edits, tier, selected, onPath, tabIndex,
  onSelect, onMove, onNewest, cardRef,
}: FrameTileProps) {
  const view = frameView(node.status, !!node.image_id);

  // The clock belongs to the server: the start time comes from the elapsed
  // reading the stream sends, never from `Date.now()` at mount.
  const ticked = useElapsed(clock?.startedAt ?? null, view.running);
  const elapsed = ticked > 0 ? ticked : (clock?.seedMs ?? 0);
  const reading = formatElapsed(elapsed);

  const description = node.effective_prompt ?? node.prompt;

  // Composed here and not read off the tile: the elapsed reading changes ten
  // times a second and must not travel in an accessible name.
  const name = `Frame ${number}, ${view.label}, ${editsSpoken(edits)}, ${description}`;

  const choose = (toField: boolean): void => { onSelect(node.id, toField); };

  // A real pointer click reports a count of 1 or more. A click assistive
  // technology synthesises reports 0, and must not move the focus.
  const point = (event: MouseEvent<HTMLDivElement>): void => { choose(event.detail > 0); };

  const key = (event: KeyboardEvent<HTMLDivElement>): void => {
    // The prompt field is a sibling and never a child, so a key pressed there
    // never arrives here.
    const dir = ARROWS[event.key];
    if (dir) {
      // The browser would scroll the column on an arrow key too.
      event.preventDefault();
      onMove(node.id, dir);
      return;
    }

    // On the card and never on the document: `End` means end-of-line in a text
    // field, and a listener higher up would take the key from every field.
    if (event.key === NEWEST_KEY) {
      // The column scrolls to its end on `End`, so stop it either way.
      event.preventDefault();
      onNewest();
      return;
    }

    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    choose(event.key === ' ');
  };

  return (
    <div
      ref={cardRef}
      role="button"
      aria-current={onPath ? 'true' : undefined}
      aria-label={name}
      tabIndex={tabIndex}
      className="card"
      onClick={point}
      onKeyDown={key}
    >
      <div
        data-status={node.status}
        className={`tile s${tier}${onPath ? ' is-path' : ''}${selected ? ' is-selected' : ''}`}
      >
        {view.kind === 'image' && node.image_id ? (
          // A plain img and not next/image: the optimiser wants sharp inside
          // the standalone image, and the droplet cannot run a build.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageHref(node.image_id)} alt={`Frame ${number} — ${description}`} />
        ) : (
          <div className={`ph${view.running ? ' is-running' : ''}`}>
            <Glyph kind={view.kind} />
            <span className="ph-label">{view.label}</span>
            {view.running && <span className="ph-elapsed">{reading}</span>}
          </div>
        )}
        {selected && <span className="notch" aria-hidden="true" />}
      </div>

      <div className="meta">
        <span className={`frame-id${selected ? ' is-sel' : onPath ? ' is-path' : ''}`}>{number}</span>
        <svg className={`chk ${view.kind === 'image' ? 'ok' : 'wait'}`} viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 6.4 4.7 9 10 3.2" />
        </svg>
        <span className="state">{view.running ? reading : view.label}</span>
        <span className="count">{tier === 68 ? editLabelShort(edits) : editLabel(edits)}</span>
      </div>
    </div>
  );
}
