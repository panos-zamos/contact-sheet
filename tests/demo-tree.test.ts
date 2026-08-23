/**
 * The prepared tree of demo mode.
 *
 * Demo mode is the first thing most visitors see, and every one of its frames
 * is a committed file that no route and no database row protects. So the
 * failure to guard against is a rename: an id changed here and a file left
 * behind under `public/demo/` is a wall of broken images on the landing page,
 * and nothing in the type system catches it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_CREDITS, DEMO_NODES, DEMO_START } from '@/lib/demo-tree';
import { DEMO_IMAGE_PREFIX, frameView, imageHref } from '@/lib/frame-view';
import { columns, tree } from '@/lib/miller';

const PUBLIC_DEMO = path.join(process.cwd(), 'public', 'demo');

/** The tree as the browser builds it, from the same two calls. */
function demoTree() {
  return tree(Object.fromEntries(DEMO_NODES.map((n) => [n.id, n.parent_id])));
}

describe('the demo fixture', () => {
  it('holds seven frames, every one Stored with an image', () => {
    expect(DEMO_NODES).toHaveLength(7);
    for (const node of DEMO_NODES) {
      expect(node.status).toBe('Stored');
      expect(node.image_id).toBeTruthy();
      expect(frameView(node.status, !!node.image_id).kind).toBe('image');
    }
  });

  it('has a file under public/demo for every image id', () => {
    for (const node of DEMO_NODES) {
      const href = imageHref(node.image_id as string);
      expect(href.startsWith('/demo/')).toBe(true);
      const file = path.join(PUBLIC_DEMO, path.basename(href));
      expect(fs.existsSync(file), `${file} is missing`).toBe(true);
      // A file that exists and is empty draws the same broken tile.
      expect(fs.statSync(file).size).toBeGreaterThan(1000);
    }
  });

  it('leaves no orphan file in public/demo', () => {
    const named = new Set(DEMO_NODES.map((n) => path.basename(imageHref(n.image_id as string))));
    const onDisk = fs.readdirSync(PUBLIC_DEMO).filter((f) => f.endsWith('.jpg'));
    expect(onDisk.sort()).toEqual([...named].sort());
  });

  it('names no session that exists, and no id a real image could take', () => {
    for (const node of DEMO_NODES) {
      // A session id is a cookie value. One in a public bundle is a
      // credential in a public bundle.
      expect(node.session_id).toBe('s_demo');
      // src/lib/ids.ts only ever mints i_ for a stored image.
      expect(node.image_id?.startsWith(DEMO_IMAGE_PREFIX)).toBe(true);
      expect(node.image_id?.startsWith('i_')).toBe(false);
    }
  });

  it('keeps the prompts verbatim, typo and all', () => {
    // "smaller then the moon" is what a person typed. A demo that corrects it
    // is a demo of something else.
    //
    // Found by id and never by position. A reordered array would move the
    // frame under an index and leave this case passing against the wrong one.
    const node = DEMO_NODES.find((n) => n.id === 'n_vAYd_OGZrNkWYBqH');
    expect(node?.prompt).toBe('make the plane smaller then the moon');
  });

  it('carries the real cost of the seven frames', () => {
    expect(DEMO_CREDITS).toBeCloseTo(28.5, 5);
    // A root generation and an edit are billed differently, and both numbers
    // are the vendor's. input_mp is the proof the parent image reached the
    // model, so it is zero on a root and one on an edit.
    for (const node of DEMO_NODES) {
      expect(node.cost_credits).toBe(node.parent_id ? 4.5 : 3);
      expect(node.input_mp).toBe(node.parent_id ? 1 : 0);
    }
  });
});

describe('the shape of the demo tree', () => {
  it('has two roots and one branch point', () => {
    const t = demoTree();
    expect(t.kids['@root']).toHaveLength(2);
    const branch = DEMO_NODES.filter((n) => (t.kids[n.id] ?? []).length > 1);
    expect(branch).toHaveLength(1);
    expect(branch[0].prompt).toBe('group of people looking at the big moon from a hill');
  });

  it('holds two frames made from the same words at different seeds', () => {
    const t = demoTree();
    const [first, second] = t.kids['n_WhJsl_8dYhApWxhh'].map(
      (id) => DEMO_NODES.find((n) => n.id === id)!,
    );
    expect(first.prompt).toBe(second.prompt);
    expect(first.seed).not.toBe(second.seed);
    // Both are still there. That is the claim the product makes.
    expect(first.image_id).not.toBe(second.image_id);
  });

  it('runs three generations deep', () => {
    const t = demoTree();
    expect(Math.max(...DEMO_NODES.map((n) => t.gen[n.id]))).toBe(3);
  });

  it('opens on a window that shows the branch, four columns of five filled', () => {
    const t = demoTree();
    const view = columns(t, DEMO_START);
    const at = (d: number) => view.columns.find((c) => c.distance === d)!;

    // The one held slot. It is a spacer and it lists nothing.
    expect(at(-3).parent).toBeNull();
    // The two roots.
    expect(at(-2).items).toHaveLength(2);
    expect(at(-2).width).toBe(136);
    // The branch point. Both answers to "with flying aircraft over" are here,
    // which is the claim the landing page has to make on the first paint.
    expect(at(-1).items).toHaveLength(2);
    expect(at(-1).width).toBe(272);
    expect(at(-1).items.map((id) => DEMO_NODES.find((n) => n.id === id)!.prompt))
      .toEqual(['with flying aircraft over', 'with flying aircraft over']);
    // The selection, and its own edit beside it.
    expect(at(0).items).toEqual([DEMO_START]);
    expect(at(0).width).toBe(544);
    expect(at(1).items).toHaveLength(1);
  });
});

describe('imageHref', () => {
  it('sends a demo image to the committed file and a real one to the route', () => {
    expect(imageHref('d_pot')).toBe('/demo/d_pot.jpg');
    expect(imageHref('i_hn3Vn_v0gEK-IZue')).toBe('/i/i_hn3Vn_v0gEK-IZue');
  });
});
