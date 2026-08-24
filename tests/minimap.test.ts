import { describe, expect, it } from 'vitest';
import { DEMO_NODES } from '@/lib/demo-tree';
import { columns, tree, type Parents } from '@/lib/miller';
import {
  MIN_TARGET,
  at,
  dotLabel,
  fit,
  mapCount,
  mapLabel,
  mapShows,
  radii,
  shape,
  liftOf,
  step,
  strokes,
  type Fit,
  type Shape,
} from '@/lib/minimap';

/**
 * The 30-frame tree of `design/miller-columns.html`, the same fixture
 * `tests/miller.test.ts` uses. The drawn frame selects 024.
 */
const DRAWN: Parents = {
  '001': null, '002': null, '003': '001', '004': '001', '005': '001', '006': '002',
  '007': '003', '008': '003', '009': '003', '010': '004', '011': '004', '012': '006',
  '013': '006', '014': '007', '015': '007', '016': '008', '017': '010', '018': '010',
  '019': '010', '020': '012', '021': '012', '022': '014', '023': '014', '024': '017',
  '025': '017', '026': '020', '027': '022', '028': '022', '029': '024', '030': '027',
};

/** The demo tree, read out of the module the browser draws, so a change to the
 *  seven frames cannot leave this test measuring something else. */
const DEMO: Parents = Object.fromEntries(DEMO_NODES.map((n) => [n.id, n.parent_id]));

/** The room the open map asks for. The numbers are the ones
 *  `src/components/minimap.tsx` works out on a 1440x932 window: the whole
 *  window less the two insets, the head row, the note and the borders. */
const OPEN = {
  maxWidth: 1394,
  maxHeight: 822,
  minWidth: 180,
  minHeight: 120,
  pad: 16,
  minGap: MIN_TARGET,
  maxGap: 44,
};

/** The smallest distance between any two dot centres, measured over every
 *  pair. Chebyshev and not Euclidean, because a target is a square box: two
 *  24px boxes do not overlap as soon as one axis separates them by 24. */
function closestPair(s: Shape, f: Fit): number {
  const points = s.dots.map((d) => at(d, f));
  let least = Infinity;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const gap = Math.max(
        Math.abs(points[i].x - points[j].x),
        Math.abs(points[i].y - points[j].y),
      );
      if (gap < least) least = gap;
    }
  }
  return least;
}

describe('mapShows', () => {
  it('draws nothing for an empty sheet or a sheet of one', () => {
    expect(mapShows(0)).toBe(false);
    expect(mapShows(1)).toBe(false);
  });

  it('draws from two frames up, which is the first sheet a dot can move in', () => {
    expect(mapShows(2)).toBe(true);
    expect(mapShows(7)).toBe(true);
    expect(mapShows(30)).toBe(true);
  });
});

describe('shape', () => {
  it('gives one dot for every frame of the sheet', () => {
    expect(shape(tree(DEMO)).dots).toHaveLength(DEMO_NODES.length);
    expect(shape(tree(DEMO)).dots).toHaveLength(7);
    expect(shape(tree(DRAWN)).dots).toHaveLength(30);
  });

  it('gives one edge for every frame that has a real parent', () => {
    // Two roots of seven, and two roots of thirty.
    expect(shape(tree(DEMO)).edges).toHaveLength(5);
    expect(shape(tree(DRAWN)).edges).toHaveLength(28);
  });

  it('never draws an edge from the synthetic root', () => {
    const s = shape(tree(DRAWN));
    for (const edge of s.edges) expect(edge.from).not.toBe('@root');
  });

  it('reads the depth and the leaf count of the demo tree', () => {
    const s = shape(tree(DEMO));
    // 001 → 002, and 003 → 004 → 006 → 007 with 005 beside 004.
    expect(s.gens).toBe(3);
    expect(s.rows).toBe(3);
  });

  it('reads the depth and the leaf count of the drawn tree', () => {
    const s = shape(tree(DRAWN));
    expect(s.gens).toBe(6);
    expect(s.rows).toBe(15);
  });

  it('sorts a generation by the drawn row and not by creation order', () => {
    const s = shape(tree(DRAWN));
    const rowOf = new Map(s.dots.map((d) => [d.id, d.row]));
    for (const gen of s.byGen) {
      const rows = gen.map((id) => rowOf.get(id) ?? 0);
      expect([...rows].sort((a, b) => a - b)).toEqual(rows);
    }
    // 006 is a child of 002, the second root, so it is drawn below the three
    // children of 001 although it was made after them.
    expect(s.byGen[1]).toEqual(['003', '004', '005', '006']);
  });

  it('puts every frame in the generation it belongs to', () => {
    const t = tree(DRAWN);
    const s = shape(t);
    let counted = 0;
    s.byGen.forEach((gen, index) => {
      counted += gen.length;
      for (const id of gen) expect(t.gen[id]).toBe(index);
    });
    expect(counted).toBe(30);
  });
});

describe('fit', () => {
  it('never puts two dot centres closer than 24px, on the demo tree', () => {
    const s = shape(tree(DEMO));
    const f = fit(s, OPEN);
    expect(closestPair(s, f)).toBeGreaterThanOrEqual(MIN_TARGET);
  });

  it('never puts two dot centres closer than 24px, on the drawn tree', () => {
    const s = shape(tree(DRAWN));
    const f = fit(s, OPEN);
    expect(closestPair(s, f)).toBeGreaterThanOrEqual(MIN_TARGET);
  });

  it('holds the 24px rule on a phone, where the box is much smaller', () => {
    const phone = { ...OPEN, maxWidth: 342, maxHeight: 560 };
    for (const parents of [DEMO, DRAWN]) {
      const s = shape(tree(parents));
      expect(closestPair(s, fit(s, phone))).toBeGreaterThanOrEqual(MIN_TARGET);
    }
  });

  it('holds the 24px rule on a sheet too dense for the box, and scrolls', () => {
    // Forty roots and nothing else. Thirty-nine rows of 24px need 936px of
    // drawing plus the padding, and a 932px laptop window does not have it.
    const wide: Parents = {};
    for (let i = 0; i < 40; i++) wide[`n${i}`] = null;
    const s = shape(tree(wide));
    const f = fit(s, OPEN);
    expect(f.scrolls).toBe(true);
    expect(f.boxHeight).toBe(OPEN.maxHeight);
    expect(f.height).toBeGreaterThan(f.boxHeight);
    expect(closestPair(s, f)).toBeGreaterThanOrEqual(MIN_TARGET);
  });

  it('grows the gaps to take the room it is given, up to the cap', () => {
    const s = shape(tree(DEMO));
    const f = fit(s, OPEN);
    // Three generations across and two slots down, in a window that holds far
    // more, so both gaps run into the cap rather than the viewport.
    expect(f.colGap).toBe(44);
    expect(f.rowGap).toBe(44);
    expect(f.width).toBe(2 * 16 + 3 * 44);
    expect(f.height).toBe(2 * 16 + 2 * 44);
    expect(f.scrolls).toBe(false);
  });

  it('takes no gap at all from an axis that has no second dot', () => {
    const chain: Parents = { a: null, b: 'a', c: 'b' };
    const f = fit(shape(tree(chain)), OPEN);
    expect(f.rowGap).toBe(0);
    expect(f.height).toBe(2 * 16);
    // The box still gets its floor, so a chain does not draw as a hairline.
    expect(f.boxHeight).toBe(OPEN.minHeight);
  });

  it('lets the closed panel pack the dots tighter than a target', () => {
    // The closed panel is one control, so 24px between dots would make it as
    // large as the open map and there would be no point in opening anything.
    const closed = {
      maxWidth: 168, maxHeight: 104, minWidth: 168, minHeight: 104,
      pad: 8, minGap: 0, maxGap: 20,
    };
    const s = shape(tree(DRAWN));
    const f = fit(s, closed);
    expect(f.boxWidth).toBe(168);
    expect(f.boxHeight).toBe(104);
    expect(f.scrolls).toBe(false);
    expect(closestPair(s, f)).toBeLessThan(MIN_TARGET);
  });
});

describe('at', () => {
  it('puts the first generation one pad in, and the topmost dot one pad down', () => {
    const s = shape(tree(DEMO));
    const f = fit(s, OPEN);
    const points = s.dots.map((d) => at(d, f));
    expect(Math.min(...points.map((p) => p.x))).toBe(f.pad);
    expect(Math.min(...points.map((p) => p.y))).toBe(f.pad);
  });

  it('keeps every dot inside the drawn content', () => {
    for (const parents of [DEMO, DRAWN]) {
      const s = shape(tree(parents));
      const f = fit(s, OPEN);
      for (const dot of s.dots) {
        const { x, y } = at(dot, f);
        expect(x).toBeGreaterThanOrEqual(f.pad);
        expect(x).toBeLessThanOrEqual(f.width - f.pad);
        expect(y).toBeGreaterThanOrEqual(f.pad);
        expect(y).toBeLessThanOrEqual(f.height - f.pad);
      }
    }
  });

  it('keeps the pad clear of half a target and the focus ring', () => {
    // 12 for half a 24px dot and 4 for a 2px ring at 2px offset.
    expect(OPEN.pad).toBeGreaterThanOrEqual(16);
  });
});

describe('radii', () => {
  it('keeps the ratios of design/miller-columns.html', () => {
    const r = radii(20);
    expect(r.lit / r.dim).toBeCloseTo(3 / 2.2, 2);
    expect(r.sel / r.dim).toBeCloseTo(3.6 / 2.2, 2);
  });

  it('draws a dot nobody can miss in the open map', () => {
    expect(radii(MIN_TARGET).dim).toBeCloseTo(2.64, 2);
    expect(radii(44).dim).toBeCloseTo(4.84, 2);
  });

  it('never draws a dot smaller than 1.5px, however dense the sheet', () => {
    expect(radii(0).dim).toBe(1.5);
    expect(radii(3).dim).toBe(1.5);
  });
});

describe('strokes', () => {
  it('keeps the two widths of design/miller-columns.html in the closed panel', () => {
    // 0.8 off the path and 1.2 on it, which are the numbers the 260x160 box
    // was drawn with.
    const w = strokes(18);
    expect(w.dim).toBe(0.8);
    expect(w.lit).toBeCloseTo(1.2, 5);
  });

  it('thickens the lines as the open map grows, so a hairline does not vanish', () => {
    expect(strokes(44).dim).toBeCloseTo(1.54, 2);
    expect(strokes(44).lit).toBeCloseTo(2.31, 2);
  });

  it('always draws the lit path thicker than the rest', () => {
    for (const gap of [0, 12, 24, 56, 200]) {
      expect(strokes(gap).lit).toBeGreaterThan(strokes(gap).dim);
    }
  });
});

describe('step', () => {
  const t = tree(DRAWN);
  const s = shape(t);

  it('moves left to the parent', () => {
    expect(step(s, t, '024', 'left')).toBe('017');
  });

  it('refuses left in generation 0, because a root has no frame above it', () => {
    expect(step(s, t, '001', 'left')).toBeNull();
  });

  it('moves right to the first child', () => {
    expect(step(s, t, '017', 'right')).toBe('024');
  });

  it('refuses right where there are no children', () => {
    expect(step(s, t, '029', 'right')).toBeNull();
  });

  it('moves up and down through the whole generation, cousins included', () => {
    // 005 is a child of 001 and 006 is a child of 002. The column browser calls
    // them cousins and refuses the move. The map draws them one above the
    // other, so the map makes it.
    expect(step(s, t, '005', 'down')).toBe('006');
    expect(step(s, t, '006', 'up')).toBe('005');
  });

  it('does not wrap at either end of a generation', () => {
    const gen1 = s.byGen[1];
    expect(step(s, t, gen1[0], 'up')).toBeNull();
    expect(step(s, t, gen1[gen1.length - 1], 'down')).toBeNull();
  });

  it('refuses every move from the synthetic root', () => {
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      expect(step(s, t, '@root', dir)).toBeNull();
    }
  });

  it('refuses every move from an id that names no frame', () => {
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      expect(step(s, t, 'n_nothing', dir)).toBeNull();
    }
  });

  it('reaches every frame of the sheet from every other one', () => {
    // The proof that four arrows and no wrap still drive the whole map. A walk
    // from any dot reaches all thirty.
    for (const from of s.dots) {
      const seen = new Set([from.id]);
      const queue = [from.id];
      while (queue.length) {
        const id = queue.shift() as string;
        for (const dir of ['up', 'down', 'left', 'right'] as const) {
          const next = step(s, t, id, dir);
          if (next === null || seen.has(next)) continue;
          seen.add(next);
          queue.push(next);
        }
      }
      expect(seen.size).toBe(30);
    }
  });

  it('walks the demo tree the same way', () => {
    const dt = tree(DEMO);
    const ds = shape(dt);
    const start = DEMO_NODES[5].id; // 006, which the demo opens on
    expect(step(ds, dt, start, 'left')).toBe(DEMO_NODES[3].id); // 004
    expect(step(ds, dt, start, 'right')).toBe(DEMO_NODES[6].id); // 007
  });
});

describe('mapLabel', () => {
  it('names the size of the sheet and the lit path', () => {
    expect(mapLabel(30, ['001', '004', '010', '017', '024']))
      .toBe('Map of all 30 frames. The lit path is 001, 004, 010, 017, 024.');
  });

  it('reads the path of the demo tree that the browser opens on', () => {
    const t = tree(DEMO);
    const numbers = new Map(DEMO_NODES.map((n, i) => [n.id, String(i + 1).padStart(3, '0')]));
    const path = columns(t, DEMO_NODES[5].id).path.map((id) => numbers.get(id) ?? '000');
    expect(mapLabel(7, path)).toBe('Map of all 7 frames. The lit path is 003, 004, 006.');
  });

  it('says one frame in the singular', () => {
    expect(mapLabel(1, ['001'])).toBe('Map of 1 frame. The lit path is 001.');
  });

  it('says nothing about a path it has not been given', () => {
    expect(mapLabel(4, [])).toBe('Map of all 4 frames.');
  });
});

describe('dotLabel', () => {
  it('names the frame', () => {
    expect(dotLabel('012', false)).toBe('Frame 012');
  });

  it('says where the visitor is, in the words the column head uses', () => {
    expect(dotLabel('012', true)).toBe('Frame 012, where you are');
  });
});

describe('mapCount', () => {
  it('draws the two numbers of design/miller-columns.html', () => {
    expect(mapCount(30, 5)).toBe('30 · 5 lit');
    expect(mapCount(7, 3)).toBe('7 · 3 lit');
  });
});

/**
 * The lift, issue #7. The numbers are a 1200x800 window, which is the width
 * where the measurement found the panel taking the press of Generate.
 */
describe('liftOf', () => {
  /** The panel at rest: 170 wide and 106 tall, 22px in from both edges. */
  const PANEL = { left: 1008, right: 1178, top: 672, bottom: 778 };
  /** The composer of the selected column at 1200x800, measured in Chrome. */
  const GENERATE = { left: 1015, right: 1114, top: 652, bottom: 694 };
  const FIELD = { left: 556, right: 991, top: 649, bottom: 696 };
  const ACTIONS = { left: 570, right: 745, top: 710, bottom: 734 };
  const ROOM = { ceiling: 58, gap: 8 };

  const at = (panel: typeof PANEL, controls: (typeof PANEL)[]) =>
    liftOf({ panel, controls, ...ROOM });

  it('does not move where no control is under it', () => {
    // 1440 and 1920: the selected column ends left of the panel.
    expect(at({ left: 1248, right: 1418, top: 672, bottom: 778 }, [GENERATE, FIELD])).toBe(0);
  });

  it('does not move for a control that shares no x with it', () => {
    expect(at(PANEL, [FIELD])).toBe(0);
  });

  it('does not move for a control beside it that shares no y', () => {
    expect(at(PANEL, [{ ...GENERATE, top: 300, bottom: 342 }])).toBe(0);
  });

  it('clears the control it touches, with the gap', () => {
    // 778 − 652 + 8. The panel ends 8px above the top of Generate.
    expect(at(PANEL, [GENERATE])).toBe(134);
  });

  it('rises above the topmost control it shares x with, not only the one it touches', () => {
    // The actions row is under the panel as well and starts lower. The answer
    // must not depend on which of them the resting panel happens to reach.
    expect(at(PANEL, [GENERATE, ACTIONS])).toBe(134);
    expect(at(PANEL, [ACTIONS, GENERATE])).toBe(134);
  });

  it('reads the same answer whatever order the controls arrive in', () => {
    const one = at(PANEL, [GENERATE, ACTIONS, FIELD]);
    const two = at(PANEL, [FIELD, ACTIONS, GENERATE]);
    expect(one).toBe(two);
  });

  it('settles in one step, which is what stops it oscillating', () => {
    const up = at(PANEL, [GENERATE, ACTIONS]);
    expect(up).toBeGreaterThan(0);
    // The lifted panel, fed back in as though it were the resting one. A rule
    // that read the layout under itself would answer a second lift here, and
    // then a drop, and then a lift.
    const moved = { ...PANEL, top: PANEL.top - up, bottom: PANEL.bottom - up };
    expect(at(moved, [GENERATE, ACTIONS])).toBe(0);
  });

  it('stops at the ceiling and settles there too', () => {
    // A control so tall that clearing it would put the panel in the band above
    // the columns.
    const tall = { ...GENERATE, top: 100, bottom: 760 };
    const up = at(PANEL, [tall]);
    expect(up).toBe(PANEL.top - ROOM.ceiling);
    const moved = { ...PANEL, top: PANEL.top - up, bottom: PANEL.bottom - up };
    // At the ceiling there is no room left, so the rule asks for no more.
    expect(at(moved, [tall])).toBe(0);
  });

  it('never lifts the panel out of the window', () => {
    const tall = { ...GENERATE, top: -400, bottom: 760 };
    const up = at(PANEL, [tall]);
    expect(PANEL.top - up).toBeGreaterThanOrEqual(ROOM.ceiling);
  });

  it('never answers a negative number, so the panel cannot sink', () => {
    // A control that ends above the panel shares y with nothing.
    expect(at(PANEL, [{ ...GENERATE, top: 400, bottom: 500 }])).toBe(0);
    for (const top of [600, 650, 700, 750, 777]) {
      expect(at(PANEL, [{ ...GENERATE, top, bottom: top + 42 }])).toBeGreaterThanOrEqual(0);
    }
  });

  it('has nothing to do on an empty composer', () => {
    expect(at(PANEL, [])).toBe(0);
  });
});
