/**
 * The whole-tree map, issue #7.
 *
 * The column browser draws five generations around one selection, so a sheet
 * that holds more than one tree keeps most of itself off screen. `last made`
 * (issue #21) answers "take me back to what I just made", and after
 * `Start a new frame` that frame is a root. Nothing reached the deep end of a
 * sheet. This module is the geometry and the rules of the thing that does.
 *
 * The projection is not new work. `assign`, `mx` and `my` in `src/lib/miller.ts`
 * were ported for this issue and have been dead code since the cut. `assign`
 * packs subtrees so cousins never collide, and this module reads the `cy` it
 * produces. `mx` and `my` project that packing onto one fixed 260x160 box,
 * which is the drawn closed state of `design/miller-columns.html`. The open map
 * has to grow until every dot is a 24px target, so this module carries a fit
 * rule that takes the room it is given, and `mx`/`my` stay as the drawn
 * constants they always were.
 *
 * Every rule that the pointer and the keyboard both need is here, for the same
 * reason `neighbour` and `quickTarget` are pure: one predicate serves the
 * press and the key, so the two can never disagree.
 *
 * This module imports the tree types and nothing else. It runs in the browser,
 * so it must not reach a module that opens SQLite when it loads.
 */

import { SYNTHETIC_ROOT, assign, type Direction, type Tree } from './miller';

/**
 * The smallest distance WCAG 2.5.8 allows between the centres of two targets,
 * in CSS pixels.
 *
 * Lighthouse reads that rule through the axe `target-size` rule at weight 7,
 * and axe's default run never reports it. A 13.5px control dropped this project
 * from 100 to 96 during issue #21. A 4px dot can never be a target, which is
 * the whole reason the map opens: the dots spread out as the box grows.
 */
export const MIN_TARGET = 24;

/**
 * Whether the sheet is worth a map at all.
 *
 * One frame is a map of itself. The panel would draw one dot, open to one dot,
 * and select the frame the visitor is already on. Two frames is the first sheet
 * where a dot can take the visitor somewhere, so that is where the panel
 * starts. An empty sheet never reaches this code — the browser draws no columns
 * either — but the rule states the whole answer in one place.
 */
export function mapShows(frames: number): boolean {
  return frames >= 2;
}

/** One frame in the map. */
export interface Dot {
  id: string;
  /** Generations from a real root. A root is 0. This is the x axis. */
  gen: number;
  /** The packing slot centre, in slot units. The first leaf is 0.5. This is the
   *  y axis, and `assign` in src/lib/miller.ts decides it. */
  row: number;
}

/** A parent and one of its children. The map draws one line for each. */
export interface Edge {
  from: string;
  to: string;
}

export interface Shape {
  /** Every frame, in creation order, which is the order the sheet is numbered
   *  in. The synthetic root is not one of them. */
  dots: Dot[];
  edges: Edge[];
  /** The generation of the deepest frame. A sheet of roots only answers 0. */
  gens: number;
  /** The number of leaf slots the packing used. It is the height of the map in
   *  slot units, plus one. */
  rows: number;
  /** Every generation, top to bottom as the map draws them. The keyboard walks
   *  these, and `dots` cannot serve because it is in creation order. */
  byGen: string[][];
}

/**
 * The map of one tree.
 *
 * `assign` is called with a pitch of one, so `cy` comes back in slot units and
 * nothing here has to divide a pixel value back out again. The fit rule below
 * turns slots into pixels, and it is the only place that knows about pixels.
 */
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
    // A root hangs off the synthetic anchor, which draws no dot, so it gets no
    // line. Every other frame gets exactly one.
    if (parent == null || parent === SYNTHETIC_ROOT) continue;
    edges.push({ from: parent, to: id });
  }

  const byGen: string[][] = [];
  for (const dot of dots) {
    (byGen[dot.gen] ??= []).push(dot.id);
  }
  // Creation order is not drawn order. A frame made later can sit above one
  // made earlier, because `assign` places a subtree where its leaves are.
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

/** What the caller gives the fit rule. Every value is in CSS pixels. */
export interface Room {
  /** The largest box the viewport allows. The map scrolls inside itself when
   *  the dots need more than this. */
  maxWidth: number;
  maxHeight: number;
  /** The smallest box, so a sheet of two frames still reads as a panel and not
   *  as an accident. */
  minWidth: number;
  minHeight: number;
  /** The room between the edge of the box and the centre of a dot. In the open
   *  map it holds half a target plus the focus ring, and both have to be inside
   *  the box that scrolls. */
  pad: number;
  /** The smallest distance between two dot centres. `MIN_TARGET` in the open
   *  map, and 0 in the closed panel, which is one target and not many. */
  minGap: number;
  /** The largest. Without it two frames would spread across the whole screen
   *  and say nothing about the shape of the tree. */
  maxGap: number;
}

export interface Fit {
  /** The distance between two generations, along x. */
  colGap: number;
  /** The distance between two packing slots, along y. */
  rowGap: number;
  pad: number;
  /** The size of everything the map draws. */
  width: number;
  height: number;
  /** The size of the box on screen. It is smaller than the content when the
   *  dots need more room than the viewport gives. */
  boxWidth: number;
  boxHeight: number;
  /** The content does not fit and the box scrolls. The dots keep their 24px
   *  either way — a map that shrank them would ship overlapping targets. */
  scrolls: boolean;
}

function clamp(low: number, value: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/**
 * The pixel geometry of one map, from the room it is given.
 *
 * **Why the size comes from the packing and never from a number.** A dot is a
 * target in the open map, so the map is only usable if the dots are far enough
 * apart. The rule holds in both axes at once, and the proof is short:
 *
 * 1. Two dots in different generations sit at different x, and the distance is
 *    `colGap` or a multiple of it.
 * 2. Two dots in one generation own disjoint, ordered bands of leaf slots —
 *    that is what `assign` guarantees — so their `row` values differ by at
 *    least one slot, and the distance is at least `rowGap`.
 *
 * So every pair of dots is at least `min(colGap, rowGap)` apart in one axis or
 * the other, and holding both above `MIN_TARGET` is the whole of the 24px rule.
 * `tests/minimap.test.ts` measures it by brute force over every pair, because
 * this project measures rather than reasons.
 */
export function fit(s: Shape, room: Room): Fit {
  // The number of gaps, not the number of dots. A sheet of roots only has no
  // gap across, and a chain has no gap down.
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

/** Where one dot sits, in the coordinates of the drawn content. */
export function at(dot: Dot, f: Fit): { x: number; y: number } {
  // The first leaf slot is 0.5, so the subtraction puts the topmost dot exactly
  // one pad below the top edge. Every other dot is below it.
  return {
    x: f.pad + dot.gen * f.colGap,
    y: f.pad + (dot.row - 0.5) * f.rowGap,
  };
}

/**
 * The three dot sizes, from the room the fit gives them.
 *
 * `design/miller-columns.html` draws 2.2 dim, 3 lit and 3.6 for the selection
 * in a 260x160 box. The ratios are kept and the base follows the gap, because
 * the same 2.2px dot that reads in the closed panel disappears in an open map
 * where the dots are 24px apart. The clamp stops a dense sheet from drawing
 * dots nobody can see, and a sparse one from drawing blobs.
 */
export function radii(gap: number): { dim: number; lit: number; sel: number } {
  const dim = clamp(1.5, gap * 0.11, 5);
  return { dim, lit: dim * 1.364, sel: dim * 1.636 };
}

/**
 * The two edge widths, from the same room.
 *
 * The drawn file uses 0.8 for an edge off the path and 1.2 for one on it. Those
 * are the values a 260x160 box needs, and a hairline of 0.8 disappears in an
 * open map where the dots are 56px apart. The floor keeps the drawn numbers in
 * the closed panel, which is the box the design measured.
 */
export function strokes(gap: number): { dim: number; lit: number } {
  const dim = clamp(0.8, gap * 0.035, 2.4);
  return { dim, lit: dim * 1.5 };
}

/**
 * The frame an arrow key moves to in the open map, or null where the move has
 * nowhere to go.
 *
 * **The up and down axis is not the one `neighbour` walks, and that is
 * deliberate.** A column of the browser lists `kids[anchor]`, so siblings are
 * what is drawn there and siblings are what Up and Down move between. A column
 * of the map is a whole generation, so cousins are drawn there too. A rule that
 * refused to move to a dot the visitor can see would make the control lie about
 * itself.
 *
 * Left and right stay the edges of the tree — the parent and the first child —
 * which is what the lines in the map draw. Every dot is still reachable: Left
 * walks to generation 0, Up and Down reach every root, and Right and Up and
 * Down together reach every frame of the next generation.
 *
 * There is no wrap, which is the rule `neighbour` sets and the reason is the
 * same: a map where Down on the last dot lands on the first tells the visitor
 * nothing about where they are.
 *
 * `End` is not bound here. It belongs to `last made`, the control announces it
 * with `aria-keyshortcuts`, and a key that means two things in two places is
 * not a shortcut.
 */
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

/**
 * The text alternative of the map, which names the lit path.
 *
 * It is the accessible name of the closed panel and of the open map, so the
 * visitor who cannot see the drawing hears the same two facts a sighted visitor
 * reads off it: how big the sheet is, and where they are in it.
 *
 * The numbers are the frame numbers of the sheet, root first. `columns()` in
 * src/lib/miller.ts already produces that path, so the caller passes it and
 * nothing here walks the tree a second time.
 */
export function mapLabel(frames: number, path: readonly string[]): string {
  const size = frames === 1 ? 'Map of 1 frame.' : `Map of all ${frames} frames.`;
  if (path.length === 0) return size;
  if (path.length === 1) return `${size} The lit path is ${path[0]}.`;
  return `${size} The lit path is ${path.join(', ')}.`;
}

/** The name of one dot. The sheet says "where you are" in the head of the
 *  selected column, so the map says it too rather than inventing a word. */
export function dotLabel(number: string, selected: boolean): string {
  return selected ? `Frame ${number}, where you are` : `Frame ${number}`;
}

/** The counts the open map draws for everybody who can see them. */
export function mapCount(frames: number, lit: number): string {
  return `${frames} · ${lit} lit`;
}

/** A box in window coordinates, as `getBoundingClientRect` gives it. */
export interface Rect {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LiftRoom {
  /**
   * The panel where it rests, with no lift at all.
   *
   * It must be worked out from the window and the size of the panel, and never
   * read back off the panel while it is lifted. See the note below.
   */
  panel: Rect;
  /** The controls the panel must not cover. */
  controls: readonly Rect[];
  /** The highest the top of the panel may go. Above this line is the band the
   *  columns do not own, and the panel never goes there. */
  ceiling: number;
  /** The room the panel keeps over a control it clears. */
  gap: number;
}

/**
 * How far the closed panel lifts, issue #7.
 *
 * The panel rests in the bottom-right corner, and the composer of the selected
 * column reaches down the page. Below about 1256px of window width the two meet,
 * and measurement showed the panel taking the press of the Generate button.
 * Panos decided the panel lifts: it keeps its corner and its size, and it slides
 * up far enough to clear the control. It then covers a tile instead, and tiles
 * are large and there are many.
 *
 * **WHY THIS CANNOT OSCILLATE.** A rule that asked what is under the panel would
 * read a layout the panel is part of: it lifts, nothing collides, it drops, and
 * it collides again. Two things stop that here.
 *
 * 1. Every input is independent of the answer. The resting rect comes from the
 *    window and the size of the panel, never from where the panel is now. The
 *    control rects come from the composer, which is in the flow and cannot see a
 *    fixed panel at all.
 * 2. The set of controls to clear is chosen on the x axis only, which the lift
 *    never changes, and the panel then rises above the topmost of them. So the
 *    answer does not depend on which of them it happens to touch today.
 *
 * Together those make one evaluation final. `tests/minimap.test.ts` proves it by
 * feeding the lifted panel back in as the resting one and getting zero.
 *
 * Where the ceiling stops the lift, the panel rises as far as it can and no
 * further. It never leaves the window and it never enters the band above the
 * columns. A panel that hid itself instead would take the map away from the
 * visitor exactly when the sheet is at its most cramped.
 */
export function liftOf(room: LiftRoom): number {
  const { panel, controls, ceiling, gap } = room;

  // The x axis only. A lift moves nothing sideways, so this set is fixed and
  // the answer below cannot depend on where the panel already sits.
  const across = controls.filter((c) => c.left < panel.right && panel.left < c.right);
  if (across.length === 0) return 0;

  const touches = across.some((c) => c.top < panel.bottom && panel.top < c.bottom);
  if (!touches) return 0;

  const highest = across.reduce((top, c) => Math.min(top, c.top), Infinity);
  const want = panel.bottom - highest + gap;
  const can = Math.max(0, panel.top - ceiling);
  return clamp(0, want, can);
}
