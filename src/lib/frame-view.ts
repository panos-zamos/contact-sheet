/**
 * Which of the drawn states a row is in. Every status outside `TERMINAL` draws
 * the Pending presentation, because `Reasoning`, `Generating` and `Ready` are
 * all still working. A tile becomes an image only when the bytes are on disk,
 * which is `Stored` with an `image_id`.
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
  label: string;
  running: boolean;
}

/** The two can disagree: the worker writes the image row before `Stored`, so a
 *  `Stored` row with no image is a defect and draws as a fault. */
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

/** The two moderation states are ordinary events and not errors, so the note
 *  says what happened and nothing about fault. mvp.md writes the same events
 *  for a developer, and those words never go on a card. */
export interface HeldState {
  action: 'Edit prompt' | 'Try again' | 'Run it again';
  resend: boolean;
  note: string;
  hint: string;
}

const EDIT_HINT =
  'Your words come back to the field. Change them, and Generate makes a new frame beside this one.';
const AGAIN_HINT = 'The same words go to the model again, as a new frame beside this one.';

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

/** `POST /api/nodes` answers 409 for a parent with no image, and a held frame
 *  never gets one, so the request goes to that frame's parent instead. */
export function requestParent(
  node: { id: string; parent_id: string | null },
  held: HeldState | null,
): string | null {
  return held ? node.parent_id : node.id;
}

export function frameNumber(index: number): string {
  return String(index + 1).padStart(3, '0');
}

/** `src/lib/ids.ts` mints `i_` and nothing else, so the sets cannot meet. */
export const DEMO_IMAGE_PREFIX = 'd_';

/** A stored image is `/i/{imageId}`, which answers 404 to anybody but the
 *  owner. A demo image is a committed file under `public/`, served with no
 *  session, because the first path is right and must stay closed. */
export function imageHref(imageId: string): string {
  return imageId.startsWith(DEMO_IMAGE_PREFIX) ? `/demo/${imageId}.jpg` : `/i/${imageId}`;
}
