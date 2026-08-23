/**
 * The column browser layout, ported from `design/miller-tree.js`.
 *
 * The algorithm is not new work. Claude Design delivered it beside
 * `design/miller-columns.html`, and `design/handoff.md` section 6 says to port
 * it rather than write it again. This module is that port, with the four
 * changes `design/handoff.md` section 7 asks for:
 *
 * 1. The roots get a synthetic parent, so a column is always `kids[anchor]`
 *    and `columns()` needs no special case. See `SYNTHETIC_ROOT` below.
 * 2. The status vocabulary is dropped. `src/lib/node.ts` already holds it and
 *    `src/lib/frame-view.ts` already decides how each status draws.
 * 3. `formatElapsed` is dropped. `src/lib/elapsed.ts` holds the tested one, and
 *    the copy here had no guard for a negative reading.
 * 4. `item()` is reduced to its edit labels. Its status branches were the
 *    defect that `frameView` fixes.
 *
 * `assign()`, `mx` and `my` are the minimap projection. They are ported although
 * slice 4 draws no minimap, because slice 7 is the reason they exist.
 *
 * This module imports nothing. It runs in the browser, so it must not reach a
 * module that opens SQLite when it loads.
 */

/**
 * The parent of every root.
 *
 * The roots are the children of nothing, so as delivered no anchor produced
 * them: selecting a root listed that one root, and selecting a generation 1
 * frame left the roots column empty. That is the common case, because every
 * prompt sent without a parent makes another root.
 *
 * The node is an anchor only. It is in `parents`, `kids` and `gen`, and it is
 * in no column's `items`, so it never draws a tile. A frame id is `n_` followed
 * by base64url, so this value can never collide with one.
 */
export const SYNTHETIC_ROOT = '@root';

/** Three older generations, the selection, one newer. Five columns. */
export const COLUMN_WINDOW = { older: 3, newer: 1 } as const;

/** The widest column, which is always the selected one. */
export const SELECTED_WIDTH = 544;

/** The narrowest column. Below this a tile cannot hold a frame number. */
export const MIN_WIDTH = 68;

/**
 * The column-width rule. `d` is the distance in generations from the selected
 * generation, and the sign does not matter.
 *
 *     width(d) = max(68, 544 / 2 ** |d|)
 *
 * The 544 travels with the selection, which is what makes the browser read as
 * one control rather than five lists.
 */
export function columnWidth(d: number): number {
  return Math.max(MIN_WIDTH, SELECTED_WIDTH / 2 ** Math.abs(d));
}

/** A parent map as `GET /api/nodes` gives it: id to parent id, or null. */
export type Parents = Record<string, string | null>;

export interface Tree {
  /** The real frames, in the order they arrived. The synthetic root is not
   *  here, so a caller can number the frames from this list. */
  ids: string[];
  /** Every id to its anchor. A real root answers `SYNTHETIC_ROOT`, and
   *  `SYNTHETIC_ROOT` answers null. */
  parents: Parents;
  /** Every id to its children, in creation order. */
  kids: Record<string, string[]>;
  /** Generations from a real root. A real root is 0, so the synthetic node is
   *  -1. The subtraction happens here and not in the labels, because
   *  `mx()` projects `gen` onto the minimap and would shift every dot. */
  gen: Record<string, number>;
}

/**
 * Builds the tree in one pass. `GET /api/nodes` returns creation order, so a
 * parent is always in the map before its children.
 *
 * A parent id that names no frame is treated as no parent. The delivered code
 * threw on that. It cannot happen from the route, which reads one session, but
 * a browser that throws here draws nothing at all.
 */
export function tree(parents: Parents): Tree {
  const ids = Object.keys(parents);

  const kids: Record<string, string[]> = { [SYNTHETIC_ROOT]: [] };
  for (const id of ids) kids[id] = [];

  const linked: Parents = { [SYNTHETIC_ROOT]: null };
  for (const id of ids) {
    const named = parents[id];
    const parent = named != null && kids[named] !== undefined ? named : SYNTHETIC_ROOT;
    linked[id] = parent;
    kids[parent].push(id);
  }

  const gen: Record<string, number> = { [SYNTHETIC_ROOT]: -1 };
  const walk = (id: string): number => {
    const parent = linked[id];
    if (parent == null) return -1;
    return (gen[parent] ?? walk(parent)) + 1;
  };
  for (const id of ids) gen[id] = walk(id);

  return { ids, parents: linked, kids, gen };
}

export interface Column {
  /** Generations from the selected column. Negative is older. */
  distance: number;
  width: number;
  /** The frame whose children this column lists. Null when the slot is held. */
  parent: string | null;
  /** Empty and `parent` null means a held slot: it keeps the selected column's
   *  x when the selection is near the root. Empty with a parent means the
   *  selection has no edits yet. */
  items: string[];
  /** The generation this column lists, counted from a real root. Null on a
   *  held slot, which lists no generation at all. */
  generation: number | null;
}

export interface ColumnWindow {
  /** Root to selection, the real frames only. */
  path: string[];
  columns: Column[];
}

/**
 * The five-column window around one selection.
 *
 * Two slots are held rather than dropped, so the browser does not jump under
 * the visitor: the newer slot when the selection has no children, and an older
 * slot when the selection is near the root. Both keep the selected column at
 * the same x.
 */
export function columns(t: Tree, selectedId: string): ColumnWindow {
  // The chain carries the synthetic root at index 0. That is what makes the
  // ancestor lookup below reach the roots column with no special case.
  const chain: string[] = [];
  for (let id: string | null = selectedId; id != null; id = t.parents[id] ?? null) {
    chain.unshift(id);
  }

  const out: Column[] = [];
  for (let d = COLUMN_WINDOW.older; d >= 1; d--) {
    // The ancestor whose children that column lists. Undefined once the walk
    // runs off the front of the chain, which is the held slot.
    const anchor: string | undefined = chain[chain.length - 2 - d];
    out.push({
      distance: -d,
      width: columnWidth(d),
      parent: anchor ?? null,
      items: anchor ? t.kids[anchor] : [],
      generation: anchor === undefined ? null : t.gen[anchor] + 1,
    });
  }

  const parent = t.parents[selectedId] ?? SYNTHETIC_ROOT;
  out.push({
    distance: 0,
    width: columnWidth(0),
    parent,
    items: t.kids[parent] ?? [selectedId],
    generation: t.gen[selectedId] ?? 0,
  });

  out.push({
    distance: COLUMN_WINDOW.newer,
    width: columnWidth(COLUMN_WINDOW.newer),
    parent: selectedId,
    items: t.kids[selectedId] ?? [],
    generation: (t.gen[selectedId] ?? 0) + 1,
  });

  return { path: chain.slice(1), columns: out };
}

/** The four arrow keys, as the browser reports them less the `Arrow` prefix. */
export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * The frame an arrow key moves to, or null where the move has nowhere to go.
 *
 * The two axes are the two axes of the tree, which is what makes the column
 * browser one control rather than five lists:
 *
 *   up, down     the frame before or after this one in its own generation —
 *                its siblings, which are the items of its column
 *   left         its parent
 *   right        its first child
 *
 * Three edges, decided here and not in the component:
 *
 * 1. **No wrap.** Down on the last card of a column stays on it, and Up on the
 *    first stays on it. A column of two frames where Down and Up do the same
 *    thing tells the visitor nothing about where they are, and the browser
 *    would move under them for a key that should have done nothing.
 * 2. **Left in generation 0 does nothing.** The parent of a root is
 *    `SYNTHETIC_ROOT`, which is an anchor and not a frame. It draws no tile and
 *    it must never become the selection.
 * 3. **Right with no children does nothing.** The newer column is then the held
 *    slot, which lists no frame to move to.
 *
 * The function is pure and takes the tree, so the tile reports a direction and
 * never sees the tree. `tests/miller.test.ts` holds the edges.
 */
export function neighbour(t: Tree, id: string, dir: Direction): string | null {
  // The synthetic root is in `gen`, so the test below lets it through. It has
  // children and no tile, and `right` would answer a real frame from an anchor
  // that is not one. No card carries the id, but the function must be true on
  // its own.
  if (id === SYNTHETIC_ROOT || t.gen[id] === undefined) return null;

  if (dir === 'left') {
    const parent = t.parents[id];
    return parent == null || parent === SYNTHETIC_ROOT ? null : parent;
  }

  if (dir === 'right') return t.kids[id]?.[0] ?? null;

  const siblings = t.kids[t.parents[id] ?? SYNTHETIC_ROOT] ?? [];
  const at = siblings.indexOf(id);
  if (at < 0) return null;
  const next = dir === 'up' ? at - 1 : at + 1;
  return siblings[next] ?? null;
}

export interface Packed {
  cy: Record<string, number>;
  leaves: number;
  height: number;
}

/**
 * Subtree packing: every leaf takes one slot, and every parent centres on its
 * first and last child. Each subtree therefore owns a contiguous band and
 * cousins never collide.
 *
 * Slice 4 draws no minimap. This is kept because `my()` reads the `cy` it
 * produces, and slice 7 is the reason both exist.
 */
export function assign(t: Tree, roots: string[] = t.kids[SYNTHETIC_ROOT], pitch = 84): Packed {
  const cy: Record<string, number> = {};
  let slot = 0;
  const place = (id: string): void => {
    const k = t.kids[id] ?? [];
    if (!k.length) {
      cy[id] = slot * pitch + pitch / 2;
      slot++;
      return;
    }
    k.forEach(place);
    cy[id] = (cy[k[0]] + cy[k[k.length - 1]]) / 2;
  };
  roots.forEach(place);
  return { cy, leaves: slot, height: slot * pitch };
}

/** Minimap x, from the generation. A real root sits in the first column. */
export function mx(t: Tree, id: string, w = 260, pad = 18): number {
  return pad + t.gen[id] * ((w - 2 * pad) / 6);
}

/** Minimap y, from the packing above. */
export function my(packed: Packed, id: string, h = 160, pad = 12): number {
  return pad + (packed.cy[id] / packed.height) * (h - 2 * pad);
}

/** Frames that name this one as their parent. */
export function editCount(t: Tree, id: string): number {
  return (t.kids[id] ?? []).length;
}

/** The edit count as the meta line reads it, at 136px and above. */
export function editLabel(count: number): string {
  if (count === 0) return 'no edits';
  return count === 1 ? '1 edit ›' : `${count} edits ›`;
}

/** The same count at 68px, where the words do not fit. */
export function editLabelShort(count: number): string {
  return count ? `${count}›` : '–';
}
