import { describe, expect, it } from 'vitest';
import {
  COLUMN_WINDOW,
  SYNTHETIC_ROOT,
  assign,
  columnWidth,
  columns,
  editLabel,
  editLabelShort,
  mx,
  my,
  neighbour,
  tree,
  type Parents,
} from '@/lib/miller';

/**
 * The 30-frame tree of `design/miller-columns.html`. The drawn frame selects
 * 024, so this fixture is what the design says the answer looks like.
 */
const DRAWN: Parents = {
  '001': null, '002': null, '003': '001', '004': '001', '005': '001', '006': '002',
  '007': '003', '008': '003', '009': '003', '010': '004', '011': '004', '012': '006',
  '013': '006', '014': '007', '015': '007', '016': '008', '017': '010', '018': '010',
  '019': '010', '020': '012', '021': '012', '022': '014', '023': '014', '024': '017',
  '025': '017', '026': '020', '027': '022', '028': '022', '029': '024', '030': '027',
};

/** Three roots and nothing else, which is a session of three first prompts. */
const ROOTS_ONLY: Parents = { a: null, b: null, c: null };

describe('columnWidth', () => {
  it('halves for every generation away from the selection', () => {
    expect(columnWidth(0)).toBe(544);
    expect(columnWidth(1)).toBe(272);
    expect(columnWidth(2)).toBe(136);
    expect(columnWidth(3)).toBe(68);
  });

  it('stops at 68, because below it a tile cannot hold a frame number', () => {
    expect(columnWidth(4)).toBe(68);
    expect(columnWidth(9)).toBe(68);
  });

  it('reads the distance and not the direction', () => {
    for (const d of [1, 2, 3, 4]) expect(columnWidth(-d)).toBe(columnWidth(d));
  });

  it('measures 1292 across the five columns, or 1372 with the four gaps', () => {
    const drawn = [3, 2, 1, 0, 1].map(columnWidth);
    const total = drawn.reduce((a, b) => a + b, 0);
    expect(total).toBe(1292);
    expect(total + 4 * 20).toBe(1372);
  });
});

describe('tree', () => {
  it('counts generations from a real root, not from the synthetic one', () => {
    const t = tree(DRAWN);
    expect(t.gen['001']).toBe(0);
    expect(t.gen['004']).toBe(1);
    expect(t.gen['010']).toBe(2);
    expect(t.gen['017']).toBe(3);
    expect(t.gen['024']).toBe(4);
    // The subtraction lands here and not in the column labels, because mx()
    // projects gen onto the minimap and every dot would shift a column.
    expect(t.gen[SYNTHETIC_ROOT]).toBe(-1);
  });

  it('makes the real roots the children of the synthetic one', () => {
    const t = tree(DRAWN);
    expect(t.kids[SYNTHETIC_ROOT]).toEqual(['001', '002']);
    expect(t.parents['001']).toBe(SYNTHETIC_ROOT);
    expect(t.parents[SYNTHETIC_ROOT]).toBeNull();
  });

  it('keeps the synthetic root out of ids, so it never takes a frame number', () => {
    const t = tree(DRAWN);
    expect(t.ids).toHaveLength(30);
    expect(t.ids).not.toContain(SYNTHETIC_ROOT);
  });

  it('builds children in creation order, in one pass', () => {
    const t = tree(DRAWN);
    expect(t.kids['001']).toEqual(['003', '004', '005']);
    expect(t.kids['010']).toEqual(['017', '018', '019']);
    expect(t.kids['029']).toEqual([]);
  });

  it('treats a parent that names no frame as no parent', () => {
    // The route reads one session, so this cannot arrive from it. The
    // delivered code threw on it, and a browser that throws draws nothing.
    const t = tree({ a: null, b: 'gone' });
    expect(t.kids[SYNTHETIC_ROOT]).toEqual(['a', 'b']);
    expect(t.gen['b']).toBe(0);
  });
});

describe('columns — the five-column window', () => {
  it('answers the drawn frame with the drawn widths and the drawn frames', () => {
    const t = tree(DRAWN);
    const { path, columns: cols } = columns(t, '024');

    expect(cols.map((c) => c.width)).toEqual([68, 136, 272, 544, 272]);
    expect(cols.map((c) => c.distance)).toEqual([-3, -2, -1, 0, 1]);
    expect(cols.map((c) => c.parent)).toEqual(['001', '004', '010', '017', '024']);
    expect(cols.map((c) => c.items)).toEqual([
      ['003', '004', '005'],
      ['010', '011'],
      ['017', '018', '019'],
      ['024', '025'],
      ['029'],
    ]);
    // The heads of design/miller-columns.html read gen 1 to gen 5.
    expect(cols.map((c) => c.generation)).toEqual([1, 2, 3, 4, 5]);
    expect(path).toEqual(['001', '004', '010', '017', '024']);
  });

  it('is always five columns, whatever the selection', () => {
    const t = tree(DRAWN);
    for (const id of t.ids) {
      expect(columns(t, id).columns).toHaveLength(COLUMN_WINDOW.older + 1 + COLUMN_WINDOW.newer);
    }
  });

  it('puts the selection second from the right when it has children', () => {
    const t = tree(DRAWN);
    const cols = columns(t, '024').columns;
    const selected = cols.findIndex((c) => c.distance === 0);
    expect(selected).toBe(cols.length - 2);
    expect(cols[cols.length - 1].items).toEqual(['029']);
  });

  it('holds the fifth slot when the selection has no edits yet', () => {
    const t = tree(DRAWN);
    const last = columns(t, '030').columns.at(-1)!;
    // The slot keeps its width and names its parent, so the browser does not
    // jump on every click. Only the items are empty.
    expect(last.width).toBe(272);
    expect(last.parent).toBe('030');
    expect(last.items).toEqual([]);
  });

  it('holds the older slots when the selection is near the root', () => {
    const t = tree(DRAWN);
    // 003 is a generation 1 frame: one column of roots to its left, then two
    // slots with no ancestor to list.
    const cols = columns(t, '003').columns;
    expect(cols.map((c) => c.width)).toEqual([68, 136, 272, 544, 272]);
    expect(cols[0]).toMatchObject({ parent: null, items: [], generation: null });
    expect(cols[1]).toMatchObject({ parent: null, items: [], generation: null });
  });

  it('keeps the selected column at the same x however near the root it is', () => {
    const t = tree(DRAWN);
    const xOf = (id: string): number => {
      const cols = columns(t, id).columns;
      const before = cols.slice(0, cols.findIndex((c) => c.distance === 0));
      return before.reduce((a, c) => a + c.width + 20, 0);
    };
    expect(xOf('024')).toBe(xOf('003'));
    expect(xOf('024')).toBe(xOf('001'));
  });
});

describe('columns — the roots', () => {
  it('lists every root when a root is selected', () => {
    const t = tree(ROOTS_ONLY);
    const selected = columns(t, 'b').columns.find((c) => c.distance === 0)!;
    // As delivered this column held the one selected root and nothing else.
    expect(selected.items).toEqual(['a', 'b', 'c']);
    expect(selected.parent).toBe(SYNTHETIC_ROOT);
    expect(selected.generation).toBe(0);
  });

  it('lists every root in the column left of a generation 1 frame', () => {
    const t = tree(DRAWN);
    const cols = columns(t, '003').columns;
    const left = cols[cols.findIndex((c) => c.distance === 0) - 1];
    // As delivered this column came back empty.
    expect(left.items).toEqual(['001', '002']);
    expect(left.parent).toBe(SYNTHETIC_ROOT);
    expect(left.generation).toBe(0);
  });

  it('never puts the synthetic root in a column, whatever is selected', () => {
    const t = tree(DRAWN);
    for (const id of t.ids) {
      const { path, columns: cols } = columns(t, id);
      for (const col of cols) expect(col.items).not.toContain(SYNTHETIC_ROOT);
      expect(path).not.toContain(SYNTHETIC_ROOT);
    }
  });

  it('holds every older slot for a selected root and still lists the roots', () => {
    const t = tree(DRAWN);
    const cols = columns(t, '001').columns;
    expect(cols.slice(0, 3).every((c) => c.parent === null && c.items.length === 0)).toBe(true);
    expect(cols[3].items).toEqual(['001', '002']);
    expect(cols[4].items).toEqual(['003', '004', '005']);
  });
});

describe('assign — the minimap packing', () => {
  it('gives every leaf its own slot and centres every parent on its children', () => {
    const t = tree(DRAWN);
    const packed = assign(t);
    const leaves = t.ids.filter((id) => t.kids[id].length === 0);
    expect(leaves).toHaveLength(15);
    expect(packed.leaves).toBe(15);
    expect(packed.height).toBe(15 * 84);
    const kids = t.kids['017'];
    expect(packed.cy['017']).toBe((packed.cy[kids[0]] + packed.cy[kids[kids.length - 1]]) / 2);
  });

  it('gives each subtree a band of its own, so cousins never collide', () => {
    const t = tree(DRAWN);
    const packed = assign(t);
    const band = (id: string): [number, number] => {
      const seen: number[] = [];
      const walk = (n: string): void => {
        seen.push(packed.cy[n]);
        t.kids[n].forEach(walk);
      };
      walk(id);
      return [Math.min(...seen), Math.max(...seen)];
    };
    const [, endOfThree] = band('003');
    const [startOfFour] = band('004');
    expect(endOfThree).toBeLessThan(startOfFour);
  });

  it('defaults to the real roots, which is what the design file passed by hand', () => {
    const t = tree(DRAWN);
    expect(assign(t)).toEqual(assign(t, ['001', '002']));
  });
});

describe('mx and my — the minimap projection', () => {
  it('puts a real root in the first column of the map', () => {
    const t = tree(DRAWN);
    expect(mx(t, '001')).toBe(18);
    expect(mx(t, '003')).toBeCloseTo(18 + (260 - 36) / 6, 5);
  });

  it('keeps the deepest drawn generation inside the box', () => {
    const t = tree(DRAWN);
    const deepest = t.ids.reduce((a, b) => (t.gen[a] >= t.gen[b] ? a : b));
    expect(mx(t, deepest)).toBeLessThanOrEqual(260);
  });

  it('projects the packing into the box height', () => {
    const t = tree(DRAWN);
    const packed = assign(t);
    for (const id of t.ids) {
      expect(my(packed, id)).toBeGreaterThanOrEqual(12);
      expect(my(packed, id)).toBeLessThanOrEqual(148);
    }
  });
});

describe('the edit labels', () => {
  it('says no edits, one edit and many edits', () => {
    expect(editLabel(0)).toBe('no edits');
    expect(editLabel(1)).toBe('1 edit ›');
    expect(editLabel(3)).toBe('3 edits ›');
  });

  it('drops to a count and a mark at 68px', () => {
    expect(editLabelShort(0)).toBe('–');
    expect(editLabelShort(3)).toBe('3›');
  });
});

describe('neighbour — the four arrow keys', () => {
  const t = tree(DRAWN);

  it('walks the column with up and down, which are the siblings', () => {
    // 003, 004 and 005 are the three children of 001, so they are one column.
    expect(neighbour(t, '003', 'down')).toBe('004');
    expect(neighbour(t, '004', 'down')).toBe('005');
    expect(neighbour(t, '005', 'up')).toBe('004');
    expect(neighbour(t, '004', 'up')).toBe('003');
  });

  it('walks the roots as one column, because they share the anchor', () => {
    expect(neighbour(t, '001', 'down')).toBe('002');
    expect(neighbour(t, '002', 'up')).toBe('001');
  });

  it('stops at both ends of a column and never wraps', () => {
    // A column of two frames where down and up do the same thing tells the
    // visitor nothing about where they are.
    expect(neighbour(t, '003', 'up')).toBeNull();
    expect(neighbour(t, '005', 'down')).toBeNull();
    expect(neighbour(t, '001', 'up')).toBeNull();
    expect(neighbour(t, '002', 'down')).toBeNull();
  });

  it('crosses to the parent on left and to the first child on right', () => {
    expect(neighbour(t, '024', 'left')).toBe('017');
    expect(neighbour(t, '017', 'right')).toBe('024');
    expect(neighbour(t, '001', 'right')).toBe('003');
  });

  it('never answers the synthetic root, because it draws no tile', () => {
    // Left in generation 0. The anchor of a root is an anchor and not a frame.
    expect(neighbour(t, '001', 'left')).toBeNull();
    expect(neighbour(t, '002', 'left')).toBeNull();
    expect(neighbour(t, '001', 'left')).not.toBe(SYNTHETIC_ROOT);
  });

  it('says nothing where a leaf has no edits yet', () => {
    expect(neighbour(t, '030', 'right')).toBeNull();
  });

  it('answers null for a frame that is not on this tree', () => {
    // The demo tree and the visitor's are never both on screen, so an id from
    // the other one must move nothing.
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      expect(neighbour(t, 'n_not_here', dir)).toBeNull();
      // The synthetic root is an anchor with children. `right` answered the
      // first root before the guard named it.
      expect(neighbour(t, SYNTHETIC_ROOT, dir)).toBeNull();
    }
  });

  it('goes back where it came from across left and right on a first child', () => {
    for (const id of ['003', '007', '014', '022']) {
      const up = neighbour(t, id, 'left');
      expect(up).not.toBeNull();
      expect(neighbour(t, up as string, 'right')).toBe(id);
    }
  });

  it('leaves a three-root session with one column and no way off it', () => {
    const roots = tree(ROOTS_ONLY);
    expect(neighbour(roots, 'a', 'down')).toBe('b');
    expect(neighbour(roots, 'c', 'down')).toBeNull();
    expect(neighbour(roots, 'a', 'left')).toBeNull();
    expect(neighbour(roots, 'a', 'right')).toBeNull();
  });
});
