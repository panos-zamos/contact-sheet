/**
 * The quick move to the newest frame, issue #21.
 *
 * The column browser draws five generations around one selection, so a deep
 * tree keeps the newest frame more than one move away: a visitor who picks a
 * frame in generation 0 gets back to the newest one by a long row of right
 * presses. Issue #7 was cut because the browser already answers "where am I".
 * This is the answer to "take me back", and it is one control and one key.
 *
 * The rule is here and not in the component, for the same reason `neighbour`
 * is in `src/lib/miller.ts`: the browser reports a press and the module says
 * where it lands. This module imports nothing.
 */

/**
 * The key that makes the move.
 *
 * `End` is the conventional one, and it is read on the card and never on the
 * document. The prompt field is a sibling of the card, so `End` typed in a
 * field still moves the caret to the end of the line. See the handler in
 * `src/components/frame-tile.tsx`.
 */
export const NEWEST_KEY = 'End';

/**
 * The newest frame of a sheet, or null while the sheet is empty.
 *
 * It is the last row in creation order, which is the order `GET /api/nodes`
 * returns and the order the sheet is numbered in. It is not the deepest frame
 * of the tree: a new root is newer than every edit before it.
 */
export function newestFrame(rows: readonly { id: string }[]): string | null {
  return rows.length ? rows[rows.length - 1].id : null;
}

/**
 * The frame the quick move selects, or null when it must not move at all.
 *
 * One predicate serves the control and the key: the browser holds the move
 * shut exactly when this answers null, so a visitor already on the newest
 * frame is never offered a move to it, and the two can never disagree.
 *
 * The demo tree opens on `DEMO_START` and not on its newest frame, and the
 * move still targets the newest one. The landing frame is a first-paint
 * choice — see `src/lib/demo-tree.ts` — and the control says "newest".
 */
export function quickTarget(
  newest: string | null,
  selectedId: string | null,
): string | null {
  return newest !== null && newest !== selectedId ? newest : null;
}
