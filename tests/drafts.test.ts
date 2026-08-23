import { describe, expect, it } from 'vitest';
import { DEMO_NODES } from '@/lib/demo-tree';
import {
  NEW_SHEET, NO_DRAFTS, carryDraft, draftKey, draftOf, writeDraft,
} from '@/lib/drafts';
import { id } from '@/lib/ids';

/** Two frames of the drawn tree, and the words issue #16 followed about. */
const A = 'n_WhJsl_8dYhApWxhh';
const B = 'n_I8bsxrEuAwin2n7S';

describe('draftKey', () => {
  it('names the selected frame', () => {
    expect(draftKey(A)).toBe(A);
  });

  it('names the empty sheet when there is no selection', () => {
    expect(draftKey(null)).toBe(NEW_SHEET);
  });
});

describe('the key of the empty sheet', () => {
  it('is a name no frame can carry', () => {
    // src/lib/ids.ts mints a node id as `n_` and base64url, whose alphabet is
    // letters, digits, `-` and `_`. The `@` is outside it, so the two name
    // spaces cannot meet. A thousand ids is a reading and not a proof, and the
    // alphabet test beside it is the proof.
    for (let i = 0; i < 1000; i++) {
      const minted = id('n');
      expect(minted).not.toBe(NEW_SHEET);
      expect(minted).toMatch(/^n_[A-Za-z0-9_-]+$/);
    }
  });

  it('is carried by no demo frame either', () => {
    expect(DEMO_NODES.map((n) => n.id)).not.toContain(NEW_SHEET);
  });
});

describe('one draft for each frame', () => {
  it('keeps the words of one frame out of the field of another', () => {
    // Issue #16 in one case. Type on A, look at B.
    const typed = writeDraft(NO_DRAFTS, A, 'make it blue');
    expect(draftOf(typed, A)).toBe('make it blue');
    expect(draftOf(typed, B)).toBe('');
  });

  it('still holds the words when the visitor comes back', () => {
    // The case slice 5 exists for. The composer remounts on every change of
    // selection, so the map is what carries the typing across it.
    let drafts = writeDraft(NO_DRAFTS, A, 'make it blue');
    drafts = writeDraft(drafts, B, 'with aircraft');
    expect(draftOf(drafts, A)).toBe('make it blue');
    expect(draftOf(drafts, B)).toBe('with aircraft');
  });

  it('clears the one draft it is asked for and no other', () => {
    // Generate and Start a new frame clear the draft they were sent from.
    let drafts = writeDraft(NO_DRAFTS, A, 'make it blue');
    drafts = writeDraft(drafts, B, 'with aircraft');
    drafts = writeDraft(drafts, A, '');
    expect(draftOf(drafts, A)).toBe('');
    expect(draftOf(drafts, B)).toBe('with aircraft');
  });

  it('leaves every draft alone when nothing is written', () => {
    // `Vary this` reads no field, so it calls nothing here. This is the shape
    // of that: a map that nobody wrote to is the map it was.
    const drafts = writeDraft(NO_DRAFTS, A, 'make it blue');
    expect(drafts.get(A)).toBe('make it blue');
    expect(drafts.size).toBe(1);
  });

  it('gives a frame that was never typed in an empty field', () => {
    // The child of a Generate is a new id, so it can hold no draft. That is
    // what makes the field under a new frame empty with no rule to clear it.
    const drafts = writeDraft(NO_DRAFTS, A, 'make it blue');
    expect(draftOf(drafts, id('n'))).toBe('');
  });
});

describe('writeDraft', () => {
  it('removes the entry rather than holding an empty string', () => {
    const drafts = writeDraft(writeDraft(NO_DRAFTS, A, 'x'), A, '');
    expect(drafts.has(A)).toBe(false);
    expect(drafts.size).toBe(0);
  });

  it('answers the same map when nothing moved', () => {
    // A keystroke that changes no value must draw nothing.
    const drafts = writeDraft(NO_DRAFTS, A, 'x');
    expect(writeDraft(drafts, A, 'x')).toBe(drafts);
    expect(writeDraft(drafts, B, '')).toBe(drafts);
  });

  it('answers a new map when a value moved', () => {
    const drafts = writeDraft(NO_DRAFTS, A, 'x');
    expect(writeDraft(drafts, A, 'y')).not.toBe(drafts);
  });

  it('changes no map in place', () => {
    const first = writeDraft(NO_DRAFTS, A, 'x');
    writeDraft(first, A, 'y');
    writeDraft(first, B, 'z');
    expect(first.get(A)).toBe('x');
    expect(first.size).toBe(1);
  });
});

describe('the draft of the empty sheet', () => {
  it('is untouched by every write and clear aimed at a frame', () => {
    // A prompt typed before the first frame exists. Nothing that happens to a
    // frame afterwards may take it.
    let drafts = writeDraft(NO_DRAFTS, NEW_SHEET, 'a red enamel coffee pot');
    drafts = writeDraft(drafts, A, 'make it blue');
    drafts = writeDraft(drafts, A, '');
    drafts = writeDraft(drafts, B, 'with aircraft');
    expect(draftOf(drafts, NEW_SHEET)).toBe('a red enamel coffee pot');
  });

  it('is cleared by the Generate it was sent from', () => {
    const drafts = writeDraft(writeDraft(NO_DRAFTS, NEW_SHEET, 'a pot'), NEW_SHEET, '');
    expect(draftOf(drafts, NEW_SHEET)).toBe('');
  });
});

describe('carryDraft', () => {
  it('moves the words of the demo frame onto the empty sheet', () => {
    // Slice 8 decision 4. What the visitor types in demo mode is still in the
    // field after the key is accepted.
    const drafts = writeDraft(NO_DRAFTS, DEMO_NODES[0].id, 'make it blue');
    const carried = carryDraft(drafts, DEMO_NODES[0].id, NEW_SHEET);
    expect(draftOf(carried, NEW_SHEET)).toBe('make it blue');
  });

  it('drops every other draft', () => {
    // A key is a one-way door, so every demo frame that was typed in is gone.
    let drafts = writeDraft(NO_DRAFTS, DEMO_NODES[0].id, 'make it blue');
    drafts = writeDraft(drafts, DEMO_NODES[1].id, 'with aircraft');
    const carried = carryDraft(drafts, DEMO_NODES[0].id, NEW_SHEET);
    expect(carried.size).toBe(1);
    expect(draftOf(carried, DEMO_NODES[1].id)).toBe('');
  });

  it('answers an empty map when the field was empty', () => {
    const drafts = writeDraft(NO_DRAFTS, DEMO_NODES[1].id, 'with aircraft');
    expect(carryDraft(drafts, DEMO_NODES[0].id, NEW_SHEET).size).toBe(0);
  });

  it('keeps the draft when the key is already the one it moves to', () => {
    // A visitor with a key and no frames sees the empty sheet, so the carry
    // reads and writes the same key. It must not lose the words.
    const drafts = writeDraft(NO_DRAFTS, NEW_SHEET, 'a pot');
    expect(draftOf(carryDraft(drafts, NEW_SHEET, NEW_SHEET), NEW_SHEET)).toBe('a pot');
  });
});
