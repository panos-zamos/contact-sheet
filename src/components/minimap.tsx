'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent, type RefObject,
} from 'react';
import { type Direction, type Tree } from '@/lib/miller';
import {
  MIN_TARGET, at, dotLabel, fit, liftOf, mapCount, mapLabel, radii, shape, step, strokes,
  type Fit, type Shape,
} from '@/lib/minimap';

/*
  THE DOTS ARE BUTTONS AND THE DRAWING IS DECORATION. A <rect width="24"> inside
  a scaled viewBox is not 24 CSS pixels, which is how a target-size gate gets
  missed. One absolutely positioned button sits over each dot instead.

  THE OPEN MAP IS A MODAL DIALOG. It covers tiles, and every column keeps one
  tab stop, so Tab could otherwise land on a card the map hides — WCAG 2.4.11,
  which axe has no rule for and Lighthouse does not read.
*/

/** It clears the strip's horizontal scrollbar, which lands in the same corner:
 *  15px in Chrome, 17px on Windows. */
const INSET = 22;

/** No size and no inset stops the panel covering a control of the composer:
 *  one y is measured from the top of the page and one from the bottom of the
 *  window, so the two bands cross at some height. It lifts instead. */
const CLOSED = { wide: { w: 168, h: 104 }, phone: { w: 108, h: 68 } };
const PHONE = 520;

/** The closed panel is one target, so its dots need no 24px of their own. */
const CLOSED_ROOM = { pad: 8, minGap: 0, maxGap: 20 };

/** The pad is half a target plus the focus ring. Without the gap cap a
 *  thirty-frame tree drew an 882px box in a 932px window. */
const OPEN_ROOM = { pad: 16, minGap: MIN_TARGET, maxGap: 44 };

const OPEN_FLOOR = { w: 180, h: 120 };

/** Four of the eight pixels are the 2px focus ring at 2px offset. */
const LIFT_GAP = 8;

const BAR = 34;
const NOTE = 30;
const BORDERS = 2;

const ARROWS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** `aria-hidden` in the open map, `role="img"` in the closed panel. */
function Drawing({
  s, f, lit, selectedId, label, offset,
}: {
  s: Shape;
  f: Fit;
  lit: Set<string>;
  selectedId: string;
  label: string | null;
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
  numbers: Map<string, string>;
  path: readonly string[];
  selectedId: string;
  onPick: (id: string) => void;
  blockRef: RefObject<HTMLDivElement | null>;
  stripRef: RefObject<HTMLDivElement | null>;
}

export function Minimap({ t, numbers, path, selectedId, onPick, blockRef, stripRef }: MinimapProps) {
  const [open, setOpen] = useState(false);

  const [cursor, setCursor] = useState<string>(selectedId);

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

  const [raise, setRaise] = useState(0);

  // The resting rect never comes off the panel: that keeps the input of the
  // rule clear of its own output.
  const remeasure = useCallback(() => {
    const panel = trigger.current;
    if (!panel) return;
    const size = panel.getBoundingClientRect();
    const rest = {
      left: window.innerWidth - INSET - size.width,
      right: window.innerWidth - INSET,
      top: window.innerHeight - INSET - size.height,
      bottom: window.innerHeight - INSET,
    };
    const block = blockRef.current;
    const controls = block
      ? [...block.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href]')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
      : [];
    setRaise(liftOf({
      panel: rest,
      controls,
      ceiling: stripRef.current?.getBoundingClientRect().top ?? 0,
      gap: LIFT_GAP,
    }));
  }, [blockRef, stripRef]);

  // The composer moves on a resize, a new selection, an image, and the column
  // scroll. Never animated: a transition would chase a loading card.
  useEffect(() => {
    remeasure();
    const watch = new ResizeObserver(remeasure);
    const block = blockRef.current;
    const strip = stripRef.current;
    if (block) watch.observe(block);
    if (strip) watch.observe(strip);
    const column = block?.closest('.col') ?? null;
    column?.addEventListener('scroll', remeasure, { passive: true });
    window.addEventListener('resize', remeasure);
    return () => {
      watch.disconnect();
      column?.removeEventListener('scroll', remeasure);
      window.removeEventListener('resize', remeasure);
    };
  }, [remeasure, blockRef, stripRef, selectedId]);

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
    trigger.current?.focus();
  }, []);

  const show = useCallback(() => {
    setCursor(selectedId);
    setOpen(true);
  }, [selectedId]);

  const pick = useCallback((id: string) => {
    setOpen(false);
    onPick(id);
  }, [onPick]);

  useEffect(() => {
    if (!open) return;
    dots.current.get(cursor)?.focus();
  }, [open, cursor]);

  // Two tab stops, and Tab never leaves them. Nothing under the map is
  // `aria-hidden`: that trips axe `aria-hidden-focus` with the focus inside.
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

  const arrow = useCallback((id: string, event: KeyboardEvent<HTMLButtonElement>) => {
    const dir = ARROWS[event.key];
    if (!dir) return;
    // The browser would scroll the box on an arrow key too.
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

  /* THE OPEN MAP MUST NOT LIFT. Its size comes from the room between its corner
     and the top of the window, so a lift pushes it off the top — measured at
     70px past the top of an 800px window. */
  const lifted = { bottom: INSET + raise } as CSSProperties;

  return (
    <div className="minimap-dock" style={lifted}>
      {/* No visible words: a button with no visible text cannot fail
          `label-content-name-mismatch`. */}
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
