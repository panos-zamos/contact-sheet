'use client';

import { formatElapsed, useElapsed } from '@/lib/elapsed';
import { frameView, type FrameKind } from '@/lib/frame-view';
import type { NodeRow } from '@/lib/node';

/*
  One frame on the sheet.

  The markup, the glyphs and the sizes come from design/miller-columns.html. A
  tile is a square that holds either the stored image or a placeholder, and a
  meta line under it that carries the frame number, a check mark, the state and
  the edit count. Every tile carries data-status with the server's own string,
  so state styling stays one attribute away.

  Slice 3 draws one size tier, the 272 px one. Slice 4 needs all four — 68, 136,
  272 and 544 — because the column width follows the distance from the selection.
*/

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
  /** Frames that name this one as their parent. Always 0 until slice 5. */
  edits: number;
}

/** The state glyphs, drawn at 12×12 in design/miller-columns.html. */
function Glyph({ kind }: { kind: FrameKind }) {
  const common = { viewBox: '0 0 12 12', 'aria-hidden': true, className: 'size-[15px] flex-none' };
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

export function FrameTile({ node, number, clock, edits }: FrameTileProps) {
  const view = frameView(node.status, !!node.image_id);

  // The clock belongs to the server. useElapsed counts from a start time in
  // browser time, and that start time comes from the elapsed reading the stream
  // sends, never from Date.now() at mount. See src/lib/elapsed.ts.
  const ticked = useElapsed(clock?.startedAt ?? null, view.running);
  const elapsed = ticked > 0 ? ticked : (clock?.seedMs ?? 0);
  const reading = formatElapsed(elapsed);

  const description = node.effective_prompt ?? node.prompt;

  return (
    <li className="flex flex-col gap-1.5">
      <div
        data-status={node.status}
        className="relative aspect-square w-full flex-none overflow-hidden rounded-[2px] border border-line bg-raised"
      >
        {view.kind === 'image' && node.image_id ? (
          // A plain img, not next/image. See design/handoff.md section 6: the
          // optimiser wants sharp inside the standalone image, and the droplet
          // that serves this cannot run a build.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/i/${node.image_id}`}
            alt={`Frame ${number} — ${description}`}
            className="block h-full w-full object-cover"
          />
        ) : (
          <div
            className={`flex h-full w-full flex-col items-center justify-center gap-[5px] bg-panel p-1.5 text-center text-dim${
              view.running ? ' border border-dashed border-line2' : ''
            }`}
          >
            <Glyph kind={view.kind} />
            <span className="text-[13px] leading-[1.15]">{view.label}</span>
            {view.running && (
              <span className="font-mono text-[17px] tabular-nums text-text">{reading}</span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 font-mono text-[10px] text-text">
        <span>{number}</span>
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          className={`size-[11px] flex-none fill-none ${
            view.kind === 'image' ? 'stroke-check-stored' : 'stroke-faint'
          }`}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 6.4 4.7 9 10 3.2" />
        </svg>
        <span className="text-[9px] tracking-[0.06em] text-dim">
          {view.running ? reading : view.label}
        </span>
        <span className="ml-auto text-[9px] whitespace-nowrap text-faint">
          {edits === 0 ? 'no edits' : edits === 1 ? '1 edit ›' : `${edits} edits ›`}
        </span>
      </div>
    </li>
  );
}
