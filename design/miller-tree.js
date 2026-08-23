// Miller columns — layout algorithm, ported straight out of the artboard's renderVals().
// Ports to TypeScript almost unchanged. No DOM in here.

// Server vocabulary. Exactly the strings in NodeStatus (src/lib/db.ts).
export const STATUS = {
  pending: 'Pending',
  stored: 'Stored',
  requestModerated: 'Request Moderated',
  contentModerated: 'Content Moderated',
  error: 'Error',
  notFound: 'Task not found'
};

// The column-width rule. d = distance in generations from the selected generation.
//   width(d) = max(68, 544 / 2 ** |d|)
// The window is five columns: three older generations, the selection at 544,
// and one newer generation. The 544 travels with the selection.
export const COLUMN_WINDOW = { older: 3, newer: 1 };
export const columnWidth = d => Math.max(68, 544 / Math.pow(2, Math.abs(d)));

// Elapsed reading — formatElapsed in src/lib/elapsed.ts. Never "0:07".
export const formatElapsed = ms => {
  const s = ms / 1000;
  if (s < 60) return s.toFixed(1) + 's';
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
};

// Parent map -> children, generation numbers. The API returns nodes in creation
// order, so this builds in one pass.
export function tree(parents) {
  const ids = Object.keys(parents);
  const kids = {};
  ids.forEach(id => { kids[id] = []; });
  ids.forEach(id => { if (parents[id]) kids[parents[id]].push(id); });
  const gen = {};
  const walk = id => parents[id] == null ? 0 : (gen[parents[id]] ?? walk(parents[id])) + 1;
  ids.forEach(id => { gen[id] = walk(id); });
  return { ids, parents, kids, gen };
}

// Subtree packing: every leaf takes one slot, every parent centres on its
// first and last child, so each subtree owns a contiguous band and cousins
// never collide. Kept even though the tree view was dropped — the minimap's
// my() reads the cy it produces.
export function assign(t, roots, pitch = 84) {
  const cy = {};
  let slot = 0;
  const place = id => {
    const k = t.kids[id];
    if (!k.length) { cy[id] = slot * pitch + pitch / 2; slot++; return; }
    k.forEach(place);
    cy[id] = (cy[k[0]] + cy[k[k.length - 1]]) / 2;
  };
  roots.forEach(place);
  return { cy, leaves: slot, height: slot * pitch };
}

// One tile's view model.
export function item(t, id, opts) {
  const o = opts || {};
  const status = (o.statusOf && o.statusOf(id)) || STATUS.stored;
  const kc = t.kids[id].length;
  return {
    id,
    status,
    onPath: (o.path || []).includes(id),
    selected: id === o.selected,
    hasImage: status === STATUS.stored,
    elapsed: status === STATUS.pending ? formatElapsed(o.elapsedMs ?? 7000) : null,
    childCount: kc,
    childLabel: kc ? kc + (kc > 1 ? ' edits ›' : ' edit ›') : 'no edits',
    childLabelShort: kc ? kc + '›' : '–'
  };
}

// The five-column window around a selection: three older generations, the
// selection, one newer. Holds the newer slot even when it is empty, so the
// browser does not jump on every click, and holds the selected column's x
// when the selection is near the root.
export function columns(t, selectedId) {
  const path = [];
  for (let id = selectedId; id != null; id = t.parents[id]) path.unshift(id);
  const out = [];
  for (let d = COLUMN_WINDOW.older; d >= 1; d--) {
    const anchor = path[path.length - 2 - d];       // the ancestor whose children that column lists
    out.push({
      distance: -d,
      width: columnWidth(d),
      parent: anchor ?? null,
      items: anchor ? t.kids[anchor] : []            // empty = held slot
    });
  }
  const parent = t.parents[selectedId];
  out.push({ distance: 0, width: columnWidth(0), parent, items: parent ? t.kids[parent] : [selectedId] });
  out.push({ distance: 1, width: columnWidth(1), parent: selectedId, items: t.kids[selectedId] });
  return { path, columns: out };
}

// Minimap projection: x from the generation, y from the packing above.
export const mx = (t, id, w = 260, pad = 18) => pad + t.gen[id] * ((w - 2 * pad) / 6);
export const my = (packed, id, h = 160, pad = 12) => pad + (packed.cy[id] / packed.height) * (h - 2 * pad);
