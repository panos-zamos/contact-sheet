import { describe, expect, it } from 'vitest';
import { frameNumber, frameView, heldState, requestParent } from '@/lib/frame-view';
import { TERMINAL, type NodeStatus } from '@/lib/node';

const EVERY_STATUS: NodeStatus[] = [
  'Task not found', 'Pending', 'Reasoning', 'Generating',
  'Request Moderated', 'Content Moderated', 'Ready', 'Error', 'Stored',
];

describe('frameView', () => {
  it('draws the Pending presentation for every status outside TERMINAL', () => {
    const open = EVERY_STATUS.filter((s) => !TERMINAL.has(s));
    // Pending, Reasoning, Generating and Ready. Ready is the one that matters:
    // the model has finished and the bytes are not on disk yet.
    expect(open).toEqual(['Pending', 'Reasoning', 'Generating', 'Ready']);
    for (const status of open) {
      expect(frameView(status, false)).toEqual({ kind: 'clock', label: status, running: true });
    }
  });

  it('keeps the clock off for every terminal status', () => {
    for (const status of EVERY_STATUS.filter((s) => TERMINAL.has(s))) {
      expect(frameView(status, true).running).toBe(false);
    }
  });

  it('becomes the image only when Stored has an image', () => {
    expect(frameView('Stored', true)).toEqual({ kind: 'image', label: 'Stored', running: false });
    // The worker writes the image row before it writes Stored, so this is a
    // defect and not a state. It says so rather than drawing an empty box.
    expect(frameView('Stored', false)).toEqual({
      kind: 'error', label: 'Image missing', running: false,
    });
  });

  it('never draws an image for a status that is not Stored', () => {
    for (const status of EVERY_STATUS.filter((s) => s !== 'Stored')) {
      expect(frameView(status, true).kind).not.toBe('image');
    }
  });

  it('tells the two moderation states apart, and both from an error', () => {
    const request = frameView('Request Moderated', false);
    const content = frameView('Content Moderated', false);
    const error = frameView('Error', false);
    const lost = frameView('Task not found', false);

    const kinds = [request.kind, content.kind, error.kind, lost.kind];
    expect(new Set(kinds).size).toBe(4);
  });

  it('uses the server vocabulary verbatim', () => {
    for (const status of EVERY_STATUS) {
      if (status === 'Stored') continue;
      expect(frameView(status, false).label).toBe(status);
    }
  });
});

describe('heldState', () => {
  it('gives every held status the action issue #6 draws', () => {
    const action = (status: NodeStatus): string | undefined =>
      heldState(frameView(status, false).kind)?.action;

    expect(action('Request Moderated')).toBe('Edit prompt');
    expect(action('Content Moderated')).toBe('Edit prompt');
    expect(action('Error')).toBe('Try again');
    expect(action('Task not found')).toBe('Run it again');
  });

  it('holds no frame that is an image or is still working', () => {
    expect(heldState(frameView('Stored', true).kind)).toBeNull();
    for (const status of EVERY_STATUS.filter((s) => !TERMINAL.has(s))) {
      expect(heldState(frameView(status, false).kind)).toBeNull();
    }
  });

  it('gives a Stored row that lost its image the same way out as an error', () => {
    // The worker writes the image row before it writes Stored, so this is a
    // defect. The visitor still needs a way out of it, and the words must be
    // true of both — no image was stored, whatever the status column says.
    const lost = heldState(frameView('Stored', false).kind);
    expect(lost).toEqual(heldState(frameView('Error', false).kind));
    expect(lost?.note).toBe('No image was stored for this frame.');
  });

  it('recovers the words for a moderation and repeats the run for the rest', () => {
    // A repeat of words the model held would be held again, so moderation is
    // the one pair that sends nothing.
    expect(heldState('moderated-request')?.resend).toBe(false);
    expect(heldState('moderated-content')?.resend).toBe(false);
    expect(heldState('error')?.resend).toBe(true);
    expect(heldState('not-found')?.resend).toBe(true);
  });

  it('keeps the two moderation states apart in words as well as in shape', () => {
    const request = heldState('moderated-request');
    const content = heldState('moderated-content');
    expect(request?.note).not.toBe(content?.note);
  });

  it('never blames the visitor', () => {
    // Gate 5. mvp.md writes these events for a developer — "refused",
    // "withheld", "failed" — and those words do not go on the card.
    const forbidden = /refus|reject|withheld|fail|violat|not allowed|your fault|invalid/i;
    for (const kind of ['moderated-request', 'moderated-content', 'error', 'not-found'] as const) {
      const state = heldState(kind);
      expect(state?.note).not.toMatch(forbidden);
      expect(state?.hint).not.toMatch(forbidden);
    }
  });
});

describe('requestParent', () => {
  const frame = { id: 'n_child', parent_id: 'n_parent' };
  const root = { id: 'n_root', parent_id: null };

  it('sends a request to the selection while the selection holds an image', () => {
    expect(requestParent(frame, null)).toBe('n_child');
    expect(requestParent(root, null)).toBe('n_root');
  });

  it('steps over a held frame to its parent', () => {
    // POST /api/nodes answers 409 for a parent that holds no image, and a held
    // frame never gets one. Without this every action on a held card is a dead
    // end, so the new frame arrives beside the held one and not under it.
    const held = heldState('moderated-request');
    expect(requestParent(frame, held)).toBe('n_parent');
  });

  it('makes another root from a held root', () => {
    expect(requestParent(root, heldState('error'))).toBeNull();
  });
});

describe('frameNumber', () => {
  it('counts the sheet from 001', () => {
    expect(frameNumber(0)).toBe('001');
    expect(frameNumber(23)).toBe('024');
    expect(frameNumber(999)).toBe('1000');
  });
});
