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
 * A frame that stopped and holds no image, and the one action that moves the
 * visitor on from it. Issue #6 gives the four states and the three action
 * words, and the words here are the drawn ones.
 *
 * The tone is `mvp.md` section 4.1 and gate 5. The two moderation states are
 * ordinary events and not errors, so the note says what happened and nothing
 * about who is at fault. `mvp.md` writes the same events for a developer —
 * "refused", "withheld" — and those words do not go on the card.
 */
export interface HeldState {
  /** The label on the button. */
  action: 'Edit prompt' | 'Try again' | 'Run it again';
  /**
   * True when the action sends the same request again. False when it returns
   * the visitor's own words to the field, which is the moderation recovery:
   * the same words would be held again.
   */
  resend: boolean;
  /** What happened, said as information. */
  note: string;
  /** What the action does, so that a new card is no surprise. */
  hint: string;
}

/** The two moderation states recover the words. The other two repeat the run. */
const EDIT_HINT =
  'Your words come back to the field. Change them, and Generate makes a new frame beside this one.';
const AGAIN_HINT = 'The same words go to the model again, as a new frame beside this one.';

/**
 * The held state of a frame, or null while the frame is an image or is still
 * working.
 *
 * It reads the kind and not the status, so the `Stored` row that holds no
 * image gets the `Error` recovery as well. That row is a defect and the visitor
 * still needs a way out of it, so the words are true for both — no image was
 * stored, whatever the status column says.
 */
export function heldState(kind: FrameKind): HeldState | null {
  switch (kind) {
    case 'moderated-request':
      return {
        action: 'Edit prompt',
        resend: false,
        note: 'The model held these words and made no image.',
        hint: EDIT_HINT,
      };
    case 'moderated-content':
      return {
        action: 'Edit prompt',
        resend: false,
        note: 'The model made an image from these words and then held it.',
        hint: EDIT_HINT,
      };
    case 'error':
      return {
        action: 'Try again',
        resend: true,
        note: 'No image was stored for this frame.',
        hint: AGAIN_HINT,
      };
    case 'not-found':
      return {
        action: 'Run it again',
        resend: true,
        note: 'The model no longer holds this task. A task stays for a short time only.',
        hint: AGAIN_HINT,
      };
    default:
      return null;
  }
}

/**
 * The frame a new request hangs from.
 *
 * `POST /api/nodes` answers 409 for a parent that holds no image, and a held
 * frame never gets one. So a request made while a held frame is selected goes
 * to that frame's parent instead, and the new frame arrives beside the held one
 * rather than under it. That is the request the visitor meant: the same edit of
 * the same image, in different words. A held root has no parent, and the
 * request becomes another root.
 */
export function requestParent(
  node: { id: string; parent_id: string | null },
  held: HeldState | null,
): string | null {
  return held ? node.parent_id : node.id;
}

/**
 * The number on the frame. It counts the sheet, not the database, so the first
 * frame a visitor makes is 001. `GET /api/nodes` returns creation order, which
 * makes the index the number.
 */
export function frameNumber(index: number): string {
  return String(index + 1).padStart(3, '0');
}

/** What every demo image id starts with. `src/lib/ids.ts` makes `i_` for a
 *  stored image and nothing else, so the two sets cannot meet. */
export const DEMO_IMAGE_PREFIX = 'd_';

/**
 * Where the picture of a frame comes from.
 *
 * A stored image is `/i/{imageId}`, which reads the database and answers 404
 * to anybody but the owner. A demo image is a committed file under `public/`,
 * which the site serves at its own path with no session and no row. Demo mode
 * needs that second path because the first one is right and must stay closed
 * — see `docs/architecture.md` section 10.
 */
export function imageHref(imageId: string): string {
  return imageId.startsWith(DEMO_IMAGE_PREFIX) ? `/demo/${imageId}.jpg` : `/i/${imageId}`;
}
