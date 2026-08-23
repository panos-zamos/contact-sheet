import { describe, expect, it } from 'vitest';
import { frameNumber, frameView } from '@/lib/frame-view';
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

describe('frameNumber', () => {
  it('counts the sheet from 001', () => {
    expect(frameNumber(0)).toBe('001');
    expect(frameNumber(23)).toBe('024');
    expect(frameNumber(999)).toBe('1000');
  });
});
