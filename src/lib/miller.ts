/** The column browser layout, ported from `design/miller-tree.js`. It runs in
 *  the browser, so it must not reach a module that opens SQLite. */

/** The parent of every root, so a column is always `kids[anchor]`. An anchor
 *  only: it draws no tile. It cannot collide with a frame id, because
 *  `src/lib/ids.ts` mints one as `n_` followed by base64url. */
export const SYNTHETIC_ROOT = '@root';

export const COLUMN_WINDOW = { older: 3, newer: 1 } as const;

export const SELECTED_WIDTH = 544;

export const MIN_WIDTH = 68;

/** width(d) = max(68, 544 / 2 ** |d|), where `d` is the distance in
 *  generations from the selection and the sign does not matter. */
export function columnWidth(d: number): number {
  return Math.max(MIN_WIDTH, SELECTED_WIDTH / 2 ** Math.abs(d));
}

export type Parents = Record<string, string | null>;

export interface Tree {
  ids: string[];
  parents: Parents;
  kids: Record<string, string[]>;
  /** A real root is 0, so the synthetic node is -1. The offset is applied here
   *  and not in the labels, because `mx()` projects `gen` onto the map. */
  gen: Record<string, number>;
}

/** One pass: `GET /api/nodes` returns creation order, so a parent is in the map
 *  before its children. A parent id that names no frame is treated as no
 *  parent and never thrown on — a browser that throws here draws nothing. */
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
  distance: number;
  width: number;
  parent: string | null;
  items: string[];
  generation: number | null;
}

export interface ColumnWindow {
  path: string[];
  columns: Column[];
}

/** Two slots are held rather than dropped, so the browser does not jump. */
export function columns(t: Tree, selectedId: string): ColumnWindow {
  // Index 0 is what lets the lookup below reach the roots column.
  const chain: string[] = [];
  for (let id: string | null = selectedId; id != null; id = t.parents[id] ?? null) {
    chain.unshift(id);
  }

  const out: Column[] = [];
  for (let d = COLUMN_WINDOW.older; d >= 1; d--) {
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

/** As the browser reports them, less the `Arrow` prefix. */
export type Direction = 'up' | 'down' | 'left' | 'right';

/** Up and down walk the siblings, left is the parent, right is the first
 *  child. No wrap. Left in generation 0 answers null, because the parent of a
 *  root is `SYNTHETIC_ROOT` and that must never become the selection. */
export function neighbour(t: Tree, id: string, dir: Direction): string | null {
  // `gen` holds the synthetic root, and `right` would answer a real frame from
  // an anchor that draws no tile.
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

/** Every leaf takes one slot and every parent centres on its first and last
 *  child, so each subtree owns a contiguous band and cousins never collide. */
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

export function mx(t: Tree, id: string, w = 260, pad = 18): number {
  return pad + t.gen[id] * ((w - 2 * pad) / 6);
}

export function my(packed: Packed, id: string, h = 160, pad = 12): number {
  return pad + (packed.cy[id] / packed.height) * (h - 2 * pad);
}

export function editCount(t: Tree, id: string): number {
  return (t.kids[id] ?? []).length;
}

export function editLabel(count: number): string {
  if (count === 0) return 'no edits';
  return count === 1 ? '1 edit ›' : `${count} edits ›`;
}

/** At 68px, where the words do not fit. */
export function editLabelShort(count: number): string {
  return count ? `${count}›` : '–';
}
