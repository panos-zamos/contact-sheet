import { describe, expect, it } from 'vitest';
import { DEMO_NODES, DEMO_START } from '@/lib/demo-tree';
import { newestFrame, quickTarget } from '@/lib/quick-nav';

/** A sheet as the route returns it: creation order, ids only. */
const SHEET = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('newestFrame', () => {
  it('answers the last row of the sheet', () => {
    expect(newestFrame(SHEET)).toBe('c');
  });

  it('answers null on an empty sheet', () => {
    expect(newestFrame([])).toBe(null);
  });

  it('reads creation order and never the tree, so a new root is the newest', () => {
    // 'b' is an edit three generations deep and 'root2' is a first prompt sent
    // after it. The newest frame is the one that arrived last.
    const rows = [{ id: 'root1' }, { id: 'a' }, { id: 'b' }, { id: 'root2' }];
    expect(newestFrame(rows)).toBe('root2');
  });

  it('answers the last of the demo tree, which is not the frame it opens on', () => {
    expect(newestFrame(DEMO_NODES)).toBe('n_vAYd_OGZrNkWYBqH');
    expect(newestFrame(DEMO_NODES)).not.toBe(DEMO_START);
  });
});

describe('quickTarget', () => {
  it('answers the newest frame from any other selection', () => {
    expect(quickTarget('c', 'a')).toBe('c');
  });

  it('answers null on the newest frame, so the control is held shut there', () => {
    expect(quickTarget('c', 'c')).toBe(null);
  });

  it('answers null on an empty sheet, whatever is selected', () => {
    expect(quickTarget(null, null)).toBe(null);
    expect(quickTarget(null, 'a')).toBe(null);
  });

  it('answers the newest frame while nothing is selected', () => {
    expect(quickTarget('c', null)).toBe('c');
  });
});
