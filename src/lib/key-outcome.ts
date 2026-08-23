/**
 * What the browser shows after a POST that the server answers with a status and
 * a plain message. Two of those exist: `/api/session/key`, which slice 2 built,
 * and `/api/nodes`, which slice 3 added.
 *
 * The rules live here, away from React, for two reasons. They are the part of
 * these slices worth a test, and a module with no React import runs under the
 * node test environment the project already has. A panel renders an outcome and
 * decides nothing.
 *
 * Neither the key nor the prompt passes through this module.
 */

/** The kinds of failure the key route can report. */
export type FailureKind = 'incomplete' | 'rejected' | 'outage';

/** The kinds of failure `POST /api/nodes` can report. */
export type GenerateFailureKind = 'empty' | 'no-key' | 'parent' | 'outage';

/**
 * One failed answer, ready to draw. The kind is a type parameter because the
 * two routes fail for different reasons and must never borrow each other's
 * words — a missing key is not a rejected key.
 */
export interface Failure<K extends string> {
  kind: K;
  /** A short label above the message. It separates one failure from another at
   *  a glance, which the sentence alone does not do. */
  label: string;
  /** The server's own words. This module never invents a message — it only
   *  supplies a fallback when the body carries none. */
  message: string;
  /** What the visitor does next. This text is written here, not by the server,
   *  because it is about the interface and not about the request. */
  hint: string;
  /**
   * Whether what the visitor typed is cleared from the field.
   *
   * A rejected key is worth nothing, so it goes. Everything else stays. A key
   * that reached no vendor was never checked, and a visitor who must paste it
   * again reads an outage as their own mistake. A prompt that failed is still
   * the prompt the visitor wants.
   */
  clearField: boolean;
}

export type FailedOutcome = Failure<FailureKind>;
export type GenerateFailure = Failure<GenerateFailureKind>;

export interface AcceptedOutcome {
  kind: 'accepted';
  credits: number;
  /** Unfinished frames that were waiting for a key and now poll again. The
   *  route sends 0 when the session already held a key, because a replacement
   *  key unblocks nothing. */
  resumed: number;
  clearField: true;
}

export type KeyOutcome = AcceptedOutcome | FailedOutcome;

/** The words for one kind of failure. `fallback` is used only when the response
 *  body carries no message of its own. */
interface Copy {
  label: string;
  fallback: string;
  hint: string;
  clearField: boolean;
}

const KEY_COPY: Record<FailureKind, Copy> = {
  incomplete: {
    label: 'Nothing entered',
    fallback: 'Enter your Black Forest Labs API key.',
    hint: 'Paste the key from your Black Forest Labs dashboard.',
    clearField: false,
  },
  rejected: {
    label: 'Not accepted',
    fallback: 'That key was not accepted.',
    hint: 'The field is clear. Check the key and enter it again.',
    clearField: true,
  },
  outage: {
    label: 'No answer',
    fallback: 'Could not reach Black Forest Labs.',
    hint: 'The key was not checked. It stays in the field. Try again in a moment.',
    clearField: false,
  },
};

const GENERATE_COPY: Record<GenerateFailureKind, Copy> = {
  empty: {
    label: 'Nothing typed',
    fallback: 'A prompt is required.',
    hint: 'Describe what you want to see, then press Generate.',
    clearField: false,
  },
  'no-key': {
    label: 'No key yet',
    fallback: 'Enter your API key first.',
    hint: 'Enter your key above. The prompt stays here.',
    clearField: false,
  },
  parent: {
    label: 'Frame unusable',
    fallback: 'That frame cannot be used.',
    hint: 'Select another frame, or generate a new one.',
    clearField: false,
  },
  // Say nothing about money here. POST /api/nodes writes the row and starts
  // the worker before it answers, so a lost answer, a proxy fault or a dropped
  // connection can leave a frame that already runs and already bills. A hint
  // that promised "nothing was spent" would invite a second press of Generate,
  // which pays twice and hides the first frame until a reload.
  outage: {
    label: 'No answer',
    fallback: 'The server did not answer.',
    hint: 'The frame may have started. Reload the page and read your sheet before you send this prompt again.',
    clearField: false,
  },
};

/** Reads the plain message the routes send with a failure. */
function messageOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const { error } = body as { error?: unknown };
  return typeof error === 'string' && error.trim() !== '' ? error : null;
}

function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function failure<K extends string>(kind: K, copy: Copy, body: unknown): Failure<K> {
  return {
    kind,
    label: copy.label,
    message: messageOf(body) ?? copy.fallback,
    hint: copy.hint,
    clearField: copy.clearField,
  };
}

/**
 * Maps one answer from `POST /api/session/key` to one outcome.
 *
 * 401 and 502 both mean "no balance", and the route separates them on purpose.
 * Any status this function does not know is treated as an outage, because a key
 * that produced an unknown answer was not rejected either.
 */
export function outcomeFor(status: number, body: unknown): KeyOutcome {
  if (status >= 200 && status < 300) {
    const ok = body as { credits?: unknown; resumed?: unknown };
    return {
      kind: 'accepted',
      credits: numberOf(ok.credits) ?? 0,
      resumed: numberOf(ok.resumed) ?? 0,
      clearField: true,
    };
  }

  const kind: FailureKind = status === 400 ? 'incomplete' : status === 401 ? 'rejected' : 'outage';
  return failure(kind, KEY_COPY[kind], body);
}

/**
 * Maps one failed answer from `POST /api/nodes`.
 *
 * A 201 is not a failure and does not come here — the caller reads the node row
 * from the body and puts a frame on the sheet.
 *
 * The four parent statuses belong to an edit, which slice 5 builds. They are
 * mapped now because the route already sends them and the server's own sentence
 * says which one it is. A 401 here is a missing key, never a rejected one: the
 * route answers 401 before it calls the vendor at all.
 */
export function generateOutcomeFor(status: number, body: unknown): GenerateFailure {
  const kind: GenerateFailureKind =
    status === 400 ? 'empty'
      : status === 401 ? 'no-key'
        : status === 404 || status === 409 || status === 410 ? 'parent'
          : 'outage';
  return failure(kind, GENERATE_COPY[kind], body);
}

/**
 * The fetch itself failed, so there is no status to read. The browser could not
 * reach this app, which is a different fault from a vendor outage and carries
 * the same advice.
 */
export function unreachableOutcome(): FailedOutcome {
  return failure('outage', KEY_COPY.outage, { error: 'Could not reach the server.' });
}

/** The same fault while a frame was being started. */
export function generateUnreachable(): GenerateFailure {
  return failure('outage', GENERATE_COPY.outage, { error: 'Could not reach the server.' });
}

/** The balance, grouped for reading. A balance can carry a fraction. */
export function formatCredits(credits: number): string {
  if (!Number.isFinite(credits)) return '0';
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(credits);
}

/**
 * The balance as money. One credit is one US cent — see the note on
 * `bfl.credits` in src/lib/bfl.ts. This is an estimate from that rate, not a
 * figure the vendor returns, so the interface labels it as one.
 */
export function formatSpend(credits: number): string {
  if (!Number.isFinite(credits)) credits = 0;
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
  }).format(credits / 100);
}
