'use client';

import { type KeyboardEvent, type MouseEvent, type RefObject } from 'react';
import { formatElapsed, useElapsed } from '@/lib/elapsed';
import { frameView, imageHref, type FrameKind } from '@/lib/frame-view';
import { editLabel, editLabelShort, type Direction } from '@/lib/miller';
import type { NodeRow } from '@/lib/node';
import { NEWEST_KEY } from '@/lib/quick-nav';

/*
  One frame in a column.

  The markup, the glyphs and the sizes come from design/miller-columns.html. A
  tile is a square that holds either the stored image or a placeholder, and a
  meta line under it that carries the frame number, a check mark, the state and
  the edit count. Every tile carries data-status with the server's own string,
  so state styling stays one attribute away — that is what slice 6 needs.

  The four size tiers are CSS classes, not utilities, because the tier changes
  the typography of descendants. See the components layer of globals.css.

  The card is the button, not the tile inside it. Pressing a card moves the
  browser to that frame, which is what a button does, and the meta line belongs
  to the same frame as the picture above it. The card is a `div` and not a
  `button` element, because a button cannot hold this layout without a fight
  with the browser's own button styling.

  A frame on the path carries `aria-current="true"`. A frame off the path
  carries no `aria-current` at all, because the value `false` is noise that
  every reader must then throw away. `aria-selected` says which option of a
  listbox is chosen, and the card is neither of those things.
*/

/** The four column widths. The tile fills its column, so the class carries the
 *  typography and not the size. */
export type Tier = 68 | 136 | 272 | 544;

interface Clock {
  /** Browser time the frame started, derived from the server reading. */
  startedAt: number;
  /** The last elapsed reading the server sent. It fills the tenth of a second
   *  before the first browser tick, so a reloaded page never shows 0.0s under a
   *  frame that has been running for a minute. */
  seedMs: number;
}

export interface FrameTileProps {
  node: NodeRow;
  /** 001, 002, 003 — the number of the frame on this sheet. */
  number: string;
  /** Null until the stream says how old the frame is. */
  clock: Clock | null;
  /** Frames that name this one as their parent. */
  edits: number;
  tier: Tier;
  /** The one frame the whole browser is built around. */
  selected: boolean;
  /** On the line from a root to the selection. The selection is on it too. */
  onPath: boolean;
  /** One card per column carries tabIndex 0, and the browser moves that stop by
   *  moving the selection. This is the half that makes the control reachable at
   *  all. */
  tabIndex: number;
  /**
   * Selects this frame. `toField` asks for the focus to go on to the prompt
   * field, which is what a pointer click asks for — see decision 3 of issue #5
   * — and what Space asks for as well. Enter and the arrows leave the focus on
   * a card, because a focused text field swallows every arrow key.
   */
  onSelect: (id: string, toField: boolean) => void;
  /** One arrow key on this card. The card reports the direction and never sees
   *  the tree — `neighbour` in src/lib/miller.ts reads it. */
  onMove: (id: string, dir: Direction) => void;
  /** `End` on this card, issue #21. The card reports the press and never asks
   *  which frame is the newest — `quickTarget` in src/lib/quick-nav.ts holds
   *  that, and the browser refuses the move where there is none. */
  onNewest: () => void;
  /** Set on the selected card only, so the browser can bring it into view. */
  cardRef?: RefObject<HTMLDivElement | null>;
}

/** The state glyphs, drawn at 12×12 in design/miller-columns.html. */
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

/** The edit count as a screen reader should hear it. The chevron of the drawn
 *  label is a direction, not a word. */
function editsSpoken(count: number): string {
  if (count === 0) return 'no edits';
  return count === 1 ? '1 edit' : `${count} edits`;
}

/** The four arrow keys, and nothing else this handler answers. */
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

  // The clock belongs to the server. useElapsed counts from a start time in
  // browser time, and that start time comes from the elapsed reading the stream
  // sends, never from Date.now() at mount. See src/lib/elapsed.ts.
  const ticked = useElapsed(clock?.startedAt ?? null, view.running);
  const elapsed = ticked > 0 ? ticked : (clock?.seedMs ?? 0);
  const reading = formatElapsed(elapsed);

  const description = node.effective_prompt ?? node.prompt;

  // The name is composed here rather than read off the tile, for one reason:
  // the elapsed reading changes ten times a second and must not travel in an
  // accessible name. The state word does, at every tier, including the 68px
  // one where it is not on screen.
  const name = `Frame ${number}, ${view.label}, ${editsSpoken(edits)}, ${description}`;

  const choose = (toField: boolean): void => { onSelect(node.id, toField); };

  // A click from a mouse, a pen or a finger reports a click count of 1 or more.
  // A click that assistive technology synthesises reports 0, and that one is a
  // keyboard action wearing a click, so it must not move the focus.
  const point = (event: MouseEvent<HTMLDivElement>): void => { choose(event.detail > 0); };

  const key = (event: KeyboardEvent<HTMLDivElement>): void => {
    // The prompt field of the selected frame is a sibling of this card and not
    // a child of it, so a key pressed in that field never arrives here and the
    // arrows still move the caret through what the visitor typed.
    const dir = ARROWS[event.key];
    if (dir) {
      // The browser scrolls a column on an arrow key, and this control moves
      // the selection instead. Both would fight over the same scrollport.
      event.preventDefault();
      onMove(node.id, dir);
      return;
    }

    // The quick move to the newest frame, issue #21. It is read here for the
    // same reason the arrows are: `End` means end-of-line in a text field, and
    // the prompt field and the key field are siblings of a card and never
    // children of one. A listener on the document or on the strip would take
    // the key from every field on the page.
    if (event.key === NEWEST_KEY) {
      // The column scrolls to its end on `End`, so the key is stopped even
      // where the move has nowhere to go. A key that changes no selection must
      // not move the browser under the visitor either.
      event.preventDefault();
      onNewest();
      return;
    }

    // Enter selects and stays. Space selects and goes on to the prompt field,
    // which is the second half of the same move and saves a Tab through the
    // rest of the column. Both are here because a card that answers a click
    // and nothing else is a control no keyboard can work.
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
          // A plain img, not next/image. See design/handoff.md section 6: the
          // optimiser wants sharp inside the standalone image, and the droplet
          // that serves this cannot run a build.
          // A demo frame draws from a committed file and a real one from the
          // route that checks the session. `imageHref` is the only place that
          // knows the difference.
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
