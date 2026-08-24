'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent,
} from 'react';
import { type Direction, type Tree } from '@/lib/miller';
import {
  MIN_TARGET, at, dotLabel, fit, mapCount, mapLabel, radii, shape, step, strokes,
  type Fit, type Shape,
} from '@/lib/minimap';

/*
  The whole-tree map, issue #7.

  A fixed panel in the bottom-right corner. Closed, it draws the real tree,
  small and dim, with the path from the root to the selection lit. Pressing it
  opens the map and jumps nowhere — that was explicit. Pressing a dot in the
  open map selects that frame and closes the map.

  The geometry, the arrow rule and the words are src/lib/minimap.ts. Nothing
  about the shape of the tree is decided here.

  WHY THE MAP OPENS AT ALL

  A 4px dot can never be a 24px target. The open map is what makes the dots
  reachable, because the dots spread out as the box grows. `fit` takes the room
  the viewport gives and holds both gaps at or above 24px, so the size comes
  from the packing and never from a number somebody liked.

  WHY THE DOTS ARE BUTTONS AND THE DRAWING IS DECORATION

  A <rect width="24" height="24"> inside a scaled viewBox is not 24 CSS pixels,
  and that is how a target-size gate gets missed. The SVG carries the lines and
  the dots and nothing a visitor can press. One absolutely positioned button
  sits over each dot, 24 by 24 in real pixels, with the ring idiom the tiles
  already use.

  WHY THE OPEN MAP IS A MODAL DIALOG

  The map floats over the strip, and at 1280 and on a phone it covers tiles.
  Every column keeps one tab stop, so Tab could otherwise put the focus on a
  card the map hides completely, which fails WCAG 2.4.11. axe has no rule for
  it and Lighthouse does not read it. `aria-modal` plus a two-stop trap keeps
  the focus inside the map, and Escape puts it back on the panel.
*/

/** The room between the panel and the two edges of the window.
 *
 *  It clears the horizontal scrollbar of the strip, which runs along the bottom
 *  edge of the window in the same corner this panel lands in. Measured in
 *  Chrome on 2026-08-24 with a real window and not a headless one: that
 *  scrollbar is 15px tall at 1280 and at 390, where the strip overflows, and it
 *  takes no room at 1920 and 1440, where it does not. 22 clears 15 by seven and
 *  clears the 17px scrollbar of Windows by five. */
const INSET = 22;

/**
 * The closed panel, at two sizes. The ratio is the 260x160 of
 * design/miller-columns.html, near enough, and the small one is for a phone
 * where a 168px box takes a large share of a 390px screen.
 *
 * WHAT THE PANEL COVERS, MEASURED
 *
 * The panel floats over the strip, which the owner asked for, so it covers
 * tiles. Measured in Chrome on 2026-08-24 against a production build, with a
 * selection that has three children and with the strip at both ends of its
 * scroll: at 1920 and 1440 the panel sits beyond the columns and covers
 * nothing. At 1280 it covers up to two cards of a column and 13% of the
 * Generate button, and `elementFromPoint` at the centre of that button still
 * answers the button, so the control stays pressable.
 *
 * Below about 1256px of window width the button's centre goes under the panel.
 * No size and no inset fixes that: the composer sits at a y the layout decides
 * from the top of the page, and this panel sits at a y the window decides from
 * the bottom, so the two bands cross at some window height whatever the numbers
 * are. A right gutter on the strip would fix it and would cost the columns
 * width, which the owner ruled out. It needs an owner decision, and it is in
 * the trace and in the report.
 */
const CLOSED = { wide: { w: 168, h: 104 }, phone: { w: 108, h: 68 } };
const PHONE = 520;

/** The closed panel is one target, so the dots inside it need no 24px of their
 *  own and the cap is what keeps a sheet of three frames from drawing three
 *  dots in the corners of the box. */
const CLOSED_ROOM = { pad: 8, minGap: 0, maxGap: 20 };

/**
 * The open map.
 *
 * The pad holds half a target and the focus ring, and both have to be inside
 * the box when it scrolls: 12 plus 4.
 *
 * The gap cap is what stops the map from becoming the page. The map grows to
 * make the dots reachable and for no other reason, and 44px is already nearly
 * twice the 24 that WCAG 2.5.8 asks. Without a cap the thirty-frame tree drew
 * an 882px box in a 932px window — measured in Chrome on 2026-08-24 — which is
 * a takeover and not a panel in the corner.
 */
const OPEN_ROOM = { pad: 16, minGap: MIN_TARGET, maxGap: 44 };

/** The smallest open map, so a sheet of two frames reads as a panel and not as
 *  a slip. There is no largest: the window is the limit, because the whole
 *  point of opening the map is the room it buys the dots. A sparse tree still
 *  stays small — the gap cap above holds it, not a box size. */
const OPEN_FLOOR = { w: 180, h: 120 };

/** The head row of the open map, the note under it, and the two borders of the
 *  box. The fit rule is given the room that is left, so the map can never grow
 *  taller than the window it floats in. */
const BAR = 34;
const NOTE = 30;
const BORDERS = 2;

/** The four arrow keys, as the browser reports them less the `Arrow` prefix.
 *  `src/components/frame-tile.tsx` keeps the same map for the same reason: the
 *  control reports a direction and never reads the tree. */
const ARROWS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** The lines and the dots. It is decoration in both states — `aria-hidden` in
 *  the open map, where the buttons over it carry the names, and `role="img"`
 *  in the closed panel, where it is the whole of what the panel says. */
function Drawing({
  s, f, lit, selectedId, label, offset,
}: {
  s: Shape;
  f: Fit;
  lit: Set<string>;
  selectedId: string;
  /** The text alternative, or null where the drawing is decoration. */
  label: string | null;
  /** How far to move the drawing so it sits in the middle of a box that is
   *  larger than it. The closed panel is a fixed size and most trees do not
   *  fill it. */
  offset: { x: number; y: number };
}) {
  const r = radii(Math.max(f.colGap, f.rowGap));
  const w = strokes(Math.max(f.colGap, f.rowGap));
  const where = new Map(s.dots.map((d) => [d.id, at(d, f)]));

  return (
    <svg
      className="minimap-svg"
      width={f.boxWidth}
      height={f.boxHeight}
      viewBox={`${-offset.x} ${-offset.y} ${f.boxWidth} ${f.boxHeight}`}
      {...(label === null
        ? { 'aria-hidden': true as const }
        : { role: 'img', 'aria-label': label })}
    >
      {s.edges.map((edge) => {
        const a = where.get(edge.from);
        const b = where.get(edge.to);
        if (!a || !b) return null;
        // An edge is lit when both ends are on the path, which is what makes
        // the lit line one unbroken run from the root to the selection.
        const on = lit.has(edge.from) && lit.has(edge.to);
        return (
          <line
            key={`${edge.from}-${edge.to}`}
            x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            stroke={on ? 'var(--accent)' : 'var(--dot-dim)'}
            strokeWidth={on ? w.lit : w.dim}
          />
        );
      })}
      {s.dots.map((dot) => {
        const p = where.get(dot.id);
        if (!p) return null;
        const on = lit.has(dot.id);
        const here = dot.id === selectedId;
        return (
          <circle
            key={dot.id}
            cx={p.x}
            cy={p.y}
            r={here ? r.sel : on ? r.lit : r.dim}
            fill={on ? 'var(--accent)' : 'var(--dot-dim)'}
          />
        );
      })}
    </svg>
  );
}

export interface MinimapProps {
  t: Tree;
  /** Every frame id to its number on the sheet. The map names dots the way the
   *  tiles do, so a visitor hears the same word in both controls. */
  numbers: Map<string, string>;
  /** Root to selection, the real frames only. `columns()` already made it. */
  path: readonly string[];
  selectedId: string;
  /** Selects a frame and puts the focus back on the sheet. The map closes
   *  first, so the browser never has to know a map was open. */
  onPick: (id: string) => void;
}

export function Minimap({ t, numbers, path, selectedId, onPick }: MinimapProps) {
  const [open, setOpen] = useState(false);

  /**
   * The dot the roving tab stop is on.
   *
   * It is the selection when the map opens, so a visitor starts where they
   * already are. The arrows move it, and the effect below moves the focus with
   * it — the same shape as the column browser, where the stop follows the
   * selection and nothing touches `tabIndex` by hand.
   */
  const [cursor, setCursor] = useState<string>(selectedId);

  /**
   * The size of the window.
   *
   * The open map is sized from the room the viewport gives, so it has to be
   * read and it has to follow a resize. The first render uses a desktop guess
   * and the effect corrects it. Nothing of this reaches the server: the browser
   * draws no map until `GET /api/nodes` has answered.
   */
  const [port, setPort] = useState({ w: 1440, h: 900 });

  useEffect(() => {
    const read = (): void => setPort({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);

  const trigger = useRef<HTMLButtonElement | null>(null);
  const closer = useRef<HTMLButtonElement | null>(null);
  const dots = useRef(new Map<string, HTMLButtonElement>());

  const s = useMemo(() => shape(t), [t]);
  const lit = useMemo(() => new Set(path), [path]);

  const small = port.w < PHONE;
  const box = small ? CLOSED.phone : CLOSED.wide;

  const closedFit = useMemo(
    () => fit(s, { ...CLOSED_ROOM, maxWidth: box.w, maxHeight: box.h, minWidth: box.w, minHeight: box.h }),
    [s, box.w, box.h],
  );

  const openFit = useMemo(() => fit(s, {
    ...OPEN_ROOM,
    // The floor wins over the window, because a map narrower than its own
    // padding is not a map. On a screen that small the box scrolls instead.
    maxWidth: Math.max(OPEN_FLOOR.w, port.w - 2 * INSET - BORDERS),
    maxHeight: Math.max(OPEN_FLOOR.h, port.h - 2 * INSET - BAR - NOTE - BORDERS),
    minWidth: OPEN_FLOOR.w,
    minHeight: OPEN_FLOOR.h,
  }), [s, port.w, port.h]);

  const numberOf = useCallback(
    (id: string) => numbers.get(id) ?? '000',
    [numbers],
  );

  const label = mapLabel(s.dots.length, path.map(numberOf));

  const shut = useCallback(() => {
    setOpen(false);
    // A visitor must never be stranded. The panel is drawn under the open map
    // and never unmounts, so it is always there to take the focus back.
    trigger.current?.focus();
  }, []);

  const show = useCallback(() => {
    // The press opens the map and selects nothing. Panos was explicit: a press
    // on the closed panel must jump nowhere.
    setCursor(selectedId);
    setOpen(true);
  }, [selectedId]);

  const pick = useCallback((id: string) => {
    setOpen(false);
    // The focus goes to the sheet and not back to the panel, so the visitor
    // lands on the frame they just chose. The browser owns that move.
    onPick(id);
  }, [onPick]);

  /**
   * The focus follows the roving stop while the map is open.
   *
   * It runs on open as well, which is what puts the first focus on the dot of
   * the current selection rather than on the box.
   */
  useEffect(() => {
    if (!open) return;
    dots.current.get(cursor)?.focus();
  }, [open, cursor]);

  /**
   * Escape and the focus trap.
   *
   * The map has two tab stops: the close button and whichever dot holds the
   * roving stop. Tab moves between the two and never leaves, so the focus can
   * never land on a card the map covers. `aria-modal` says the same thing to a
   * screen reader, and neither one hides anything with `aria-hidden` — that
   * trips the axe `aria-hidden-focus` rule with the focus inside.
   */
  const trap = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      shut();
      return;
    }
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const onCloser = document.activeElement === closer.current;
    if (onCloser) dots.current.get(cursor)?.focus();
    else closer.current?.focus();
  }, [cursor, shut]);

  /** One arrow key on a dot. `step` holds the rule and the edges. */
  const arrow = useCallback((id: string, event: KeyboardEvent<HTMLButtonElement>) => {
    const dir = ARROWS[event.key];
    if (!dir) return;
    // The box scrolls when the sheet is dense, and the browser would scroll it
    // on an arrow key as well. Both would fight over the same scrollport.
    event.preventDefault();
    const next = step(s, t, id, dir);
    if (next === null) return;
    setCursor(next);
  }, [s, t]);

  const openOffset = { x: 0, y: 0 };
  const closedOffset = {
    x: (closedFit.boxWidth - closedFit.width) / 2,
    y: (closedFit.boxHeight - closedFit.height) / 2,
  };

  const field = {
    '--map-box-w': `${openFit.boxWidth}px`,
    '--map-box-h': `${openFit.boxHeight}px`,
  } as CSSProperties;

  return (
    <div className="minimap-dock">
      {/* The closed panel. It carries no visible words at all: the drawing is
          the label, which is what Panos asked for, and a button with no visible
          text cannot fail `label-content-name-mismatch`. The name comes from
          the drawing inside it, which names the lit path — that is acceptance
          criterion 7 of issue #7, met by the element the criterion names. */}
      <button
        ref={trigger}
        type="button"
        className="minimap-shut"
        aria-haspopup="dialog"
        onClick={show}
      >
        <Drawing
          s={s}
          f={closedFit}
          lit={lit}
          selectedId={selectedId}
          label={label}
          offset={closedOffset}
        />
      </button>

      {open && (
        <>
          {/* The scrim. It makes the modality real for a pointer as well as for
              a screen reader, and it is the way out for a visitor who opened
              the map and wants nothing from it. */}
          <div className="minimap-scrim" onClick={shut} aria-hidden="true" />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="minimap-open"
            onKeyDown={trap}
          >
            <div className="minimap-bar">
              <p className="minimap-title">whole tree</p>
              <p className="minimap-count">{mapCount(s.dots.length, path.length)}</p>
              <button
                ref={closer}
                type="button"
                className="minimap-close"
                aria-label="Close the map"
                aria-keyshortcuts="Escape"
                onClick={shut}
              >
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 3l6 6M9 3l-6 6" />
                </svg>
              </button>
            </div>

            {/* The box scrolls only when the sheet is denser than the window
                can hold at 24px. The dots keep their target either way — a map
                that shrank them would ship overlapping controls. */}
            <div className="minimap-field" style={field}>
              <div
                className="minimap-canvas"
                style={{ width: openFit.width, height: openFit.height }}
              >
                <Drawing
                  s={s}
                  f={{ ...openFit, boxWidth: openFit.width, boxHeight: openFit.height }}
                  lit={lit}
                  selectedId={selectedId}
                  label={null}
                  offset={openOffset}
                />
                {/* The same vocabulary as the sheet: a list, one item per
                    frame, and a `role="button"` on the thing that is pressed.
                    A frame on the lit path carries `aria-current="true"` and
                    one off it carries nothing, which is the rule
                    src/components/frame-tile.tsx already follows. */}
                <div className="minimap-dots" role="list" aria-label="Every frame on this sheet">
                  {s.dots.map((dot) => {
                    const p = at(dot, openFit);
                    const here = dot.id === selectedId;
                    return (
                      <div role="listitem" key={dot.id}>
                        <button
                          ref={(node) => {
                            if (node) dots.current.set(dot.id, node);
                            else dots.current.delete(dot.id);
                          }}
                          type="button"
                          className="minimap-dot"
                          style={{ left: p.x - MIN_TARGET / 2, top: p.y - MIN_TARGET / 2 }}
                          aria-current={lit.has(dot.id) ? 'true' : undefined}
                          aria-label={dotLabel(numberOf(dot.id), here)}
                          tabIndex={dot.id === cursor ? 0 : -1}
                          onClick={() => pick(dot.id)}
                          onKeyDown={(event) => arrow(dot.id, event)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="minimap-note">
              Press a frame to go to it. Arrows move, Escape closes.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
