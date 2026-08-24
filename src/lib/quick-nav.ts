
/** Read on the card and never on the document: the prompt field is a sibling
 *  of the card, so `End` typed there still moves the caret. */
export const NEWEST_KEY = 'End';

/** The last row in creation order, and not the deepest frame of the tree: a
 *  new root is newer than every edit before it. */
export function newestFrame(rows: readonly { id: string }[]): string | null {
  return rows.length ? rows[rows.length - 1].id : null;
}

/** One predicate for the control and the key, so they cannot disagree. */
export function quickTarget(
  newest: string | null,
  selectedId: string | null,
): string | null {
  return newest !== null && newest !== selectedId ? newest : null;
}
