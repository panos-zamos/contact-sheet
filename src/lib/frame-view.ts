/**
 * How one frame draws. The tile itself is drawn in
 * `design/miller-columns.html`; this module decides which of the drawn states
 * a row is in, and it is the part worth a test.
 *
 * Two rules come from `design/handoff.md` section 7 fix 2 and from issue #3.
 * Every status outside `TERMINAL` draws the Pending presentation — the dashed
 * placeholder and the running clock — because `Reasoning`, `Generating` and
 * `Ready` are all "still working". A tile becomes an image only when the bytes
 * are on disk, which is what `Stored` with an `image_id` means.
 *
 * The word on the tile stays the server's own status string, never a synonym.
 * The presentation is shared; the vocabulary is not.
 */
import { TERMINAL, type NodeStatus } from './node';

export type FrameKind =
  | 'image'
  | 'clock'
  | 'moderated-request'
  | 'moderated-content'
  | 'error'
  | 'not-found';

export interface FrameView {
  kind: FrameKind;
  /** The word on the tile and in the meta line. */
  label: string;
  /** Whether the elapsed clock counts. It stops the moment work stops. */
  running: boolean;
}

/**
 * `hasImage` is separate from the status because the two can disagree. The
 * worker writes the image row before it writes `Stored`, so a `Stored` row with
 * no image is a defect and not a state. It draws as a fault with words of its
 * own, which is more use than an empty box.
 */
export function frameView(status: NodeStatus, hasImage: boolean): FrameView {
  if (!TERMINAL.has(status)) return { kind: 'clock', label: status, running: true };

  switch (status) {
    case 'Stored':
      return hasImage
        ? { kind: 'image', label: 'Stored', running: false }
        : { kind: 'error', label: 'Image missing', running: false };
    case 'Request Moderated':
      return { kind: 'moderated-request', label: status, running: false };
    case 'Content Moderated':
      return { kind: 'moderated-content', label: status, running: false };
    case 'Task not found':
      return { kind: 'not-found', label: status, running: false };
    default:
      return { kind: 'error', label: status, running: false };
  }
}

/**
 * The number on the frame. It counts the sheet, not the database, so the first
 * frame a visitor makes is 001. `GET /api/nodes` returns creation order, which
 * makes the index the number.
 */
export function frameNumber(index: number): string {
  return String(index + 1).padStart(3, '0');
}
