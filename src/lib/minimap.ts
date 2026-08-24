/**
 * The geometry and the rules of the whole-tree map. It runs in the browser, so
 * it must not reach a module that opens SQLite.
 */

import { SYNTHETIC_ROOT, assign, type Direction, type Tree } from './miller';

/** WCAG 2.5.8. Lighthouse reads it through the axe `target-size` rule at
 *  weight 7, and a default axe run never reports it. */
export const MIN_TARGET = 24;

/** Two frames is the first sheet where a dot leads anywhere. */
export function mapShows(frames: number): boolean {
  return frames >= 2;
}

export interface Dot {
  id: string;
  gen: number;
  row: number;
}

export interface Edge {
  from: string;
  to: string;
}

export interface Shape {
  dots: Dot[];
  edges: Edge[];
  gens: number;
  rows: number;
  /** Drawn order. The keyboard walks these; `dots` is creation order. */
  byGen: string[][];
}

/** A pitch of one, so `cy` comes back in slot units. `fit` knows the pixels. */
export function shape(t: Tree): Shape {
  const packed = assign(t, t.kids[SYNTHETIC_ROOT], 1);

  const dots: Dot[] = t.ids.map((id) => ({
    id,
    gen: t.gen[id] ?? 0,
    row: packed.cy[id] ?? 0.5,
  }));

  const edges: Edge[] = [];
  for (const id of t.ids) {
    const parent = t.parents[id];
    // A root hangs off the synthetic anchor, which draws no dot.
    if (parent == null || parent === SYNTHETIC_ROOT) continue;
    edges.push({ from: parent, to: id });
  }

  const byGen: string[][] = [];
  for (const dot of dots) {
    (byGen[dot.gen] ??= []).push(dot.id);
  }
  // Creation order is not drawn order: `assign` places a subtree where its
  // leaves are, so a later frame can sit above an earlier one.
  const rowOf = new Map(dots.map((d) => [d.id, d.row]));
  for (const gen of byGen) {
    gen.sort((a, b) => (rowOf.get(a) ?? 0) - (rowOf.get(b) ?? 0));
  }

  return {
    dots,
    edges,
    gens: dots.reduce((most, d) => Math.max(most, d.gen), 0),
    rows: packed.leaves,
    byGen,
  };
}

export interface Room {
  maxWidth: number;
  maxHeight: number;
  minWidth: number;
  minHeight: number;
  /** Half a target plus the focus ring, both inside the box that scrolls. */
  pad: number;
  minGap: number;
  maxGap: number;
}

export interface Fit {
  colGap: number;
  rowGap: number;
  pad: number;
  width: number;
  height: number;
  boxWidth: number;
  boxHeight: number;
  scrolls: boolean;
}

function clamp(low: number, value: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** The size comes from the packing and never a number, which is what holds the
 *  24px rule: dots in different generations are `colGap` apart, and dots in one
 *  generation own disjoint bands and are `rowGap` apart. */
export function fit(s: Shape, room: Room): Fit {
  // Gaps, not dots: a sheet of roots has no gap across, a chain none down.
  const spanX = s.gens;
  const spanY = Math.max(0, s.rows - 1);

  const roomX = room.maxWidth - 2 * room.pad;
  const roomY = room.maxHeight - 2 * room.pad;

  const colGap = spanX === 0
    ? 0
    : clamp(room.minGap, roomX / spanX, room.maxGap);
  const rowGap = spanY === 0
    ? 0
    : clamp(room.minGap, roomY / spanY, room.maxGap);

  const width = 2 * room.pad + spanX * colGap;
  const height = 2 * room.pad + spanY * rowGap;

  return {
    colGap,
    rowGap,
    pad: room.pad,
    width,
    height,
    boxWidth: clamp(room.minWidth, width, room.maxWidth),
    boxHeight: clamp(room.minHeight, height, room.maxHeight),
    scrolls: width > room.maxWidth || height > room.maxHeight,
  };
}

export function at(dot: Dot, f: Fit): { x: number; y: number } {
  // The first leaf slot is 0.5, so this puts the topmost dot one pad down.
  return {
    x: f.pad + dot.gen * f.colGap,
    y: f.pad + (dot.row - 0.5) * f.rowGap,
  };
}

/** The base follows the gap: a 2.2px dot vanishes in an open map. */
export function radii(gap: number): { dim: number; lit: number; sel: number } {
  const dim = clamp(1.5, gap * 0.11, 5);
  return { dim, lit: dim * 1.364, sel: dim * 1.636 };
}

export function strokes(gap: number): { dim: number; lit: number } {
  const dim = clamp(0.8, gap * 0.035, 2.4);
  return { dim, lit: dim * 1.5 };
}

/** Up and Down walk a whole generation and not the siblings `neighbour` walks:
 *  a column of the map draws cousins too. No wrap. */
export function step(s: Shape, t: Tree, id: string, dir: Direction): string | null {
  if (t.gen[id] === undefined || id === SYNTHETIC_ROOT) return null;

  if (dir === 'left') {
    const parent = t.parents[id];
    return parent == null || parent === SYNTHETIC_ROOT ? null : parent;
  }

  if (dir === 'right') return t.kids[id]?.[0] ?? null;

  const column = s.byGen[t.gen[id]] ?? [];
  const index = column.indexOf(id);
  if (index < 0) return null;
  return column[dir === 'up' ? index - 1 : index + 1] ?? null;
}

export function mapLabel(frames: number, path: readonly string[]): string {
  const size = frames === 1 ? 'Map of 1 frame.' : `Map of all ${frames} frames.`;
  if (path.length === 0) return size;
  if (path.length === 1) return `${size} The lit path is ${path[0]}.`;
  return `${size} The lit path is ${path.join(', ')}.`;
}

export function dotLabel(number: string, selected: boolean): string {
  return selected ? `Frame ${number}, where you are` : `Frame ${number}`;
}

export function mapCount(frames: number, lit: number): string {
  return `${frames} · ${lit} lit`;
}

export interface Rect {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LiftRoom {
  /** From the window and the panel size. NEVER read back off a lifted
   *  panel. */
  panel: Rect;
  controls: readonly Rect[];
  /** The highest the panel may go. */
  ceiling: number;
  gap: number;
}

/** THIS CANNOT OSCILLATE, AND THE REASON IS LOAD BEARING. Every input is
 *  independent of the answer: the resting rect never comes off the panel, and
 *  the controls to clear are chosen on the x axis, which no lift changes. */
export function liftOf(room: LiftRoom): number {
  const { panel, controls, ceiling, gap } = room;

  // The x axis only: a lift moves nothing sideways, so this set is fixed.
  const across = controls.filter((c) => c.left < panel.right && panel.left < c.right);
  if (across.length === 0) return 0;

  const touches = across.some((c) => c.top < panel.bottom && panel.top < c.bottom);
  if (!touches) return 0;

  const highest = across.reduce((top, c) => Math.min(top, c.top), Infinity);
  const want = panel.bottom - highest + gap;
  const can = Math.max(0, panel.top - ceiling);
  return clamp(0, want, can);
}
