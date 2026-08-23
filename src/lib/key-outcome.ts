/**
 * What the browser shows after a POST to /api/session/key.
 *
 * The rules live here, away from React, for two reasons. They are the part of
 * this slice worth a test, and a module with no React import runs under the
 * node test environment the project already has. The panel renders an outcome
 * and decides nothing.
 *
 * The key itself never passes through this module.
 */

/** The kinds of failure the route can report. */
export type FailureKind = 'incomplete' | 'rejected' | 'outage';

export interface AcceptedOutcome {
  kind: 'accepted';
  credits: number;
  /** Nodes that were still running when the container last stopped and now
   *  poll again. It is 0 until slice 3 puts a frame on the sheet. */
  resumed: number;
  clearField: true;
}

export interface FailedOutcome {
  kind: FailureKind;
  /** A short label above the message. It separates a rejected key from an
   *  outage at a glance, which the sentence alone does not do. */
  label: string;
  /** The server's own words. This module never invents a message — it only
   *  supplies a fallback when the body carries none. */
  message: string;
  /** What the visitor does next. This text is written here, not by the
   *  server, because it is about the interface and not about the request. */
  hint: string;
  /**
   * Whether the typed key is cleared from the field.
   *
   * A rejected key is worth nothing, so it goes. A key that reached no vendor
   * was never checked, so it stays — a visitor who must paste it again reads
   * an outage as their own mistake.
   */
  clearField: boolean;
}

export type KeyOutcome = AcceptedOutcome | FailedOutcome;

/** Used only when the response body carries no message of its own. */
const FALLBACK: Record<FailureKind, string> = {
  incomplete: 'Enter your Black Forest Labs API key.',
  rejected: 'That key was not accepted.',
  outage: 'Could not reach Black Forest Labs.',
};

const LABEL: Record<FailureKind, string> = {
  incomplete: 'Nothing entered',
  rejected: 'Not accepted',
  outage: 'No answer',
};

const HINT: Record<FailureKind, string> = {
  incomplete: 'Paste the key from your Black Forest Labs dashboard.',
  rejected: 'The field is clear. Check the key and enter it again.',
  outage: 'The key was not checked. It stays in the field. Try again in a moment.',
};

/** Reads the plain message the route sends with 400, 401 and 502. */
function messageOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const { error } = body as { error?: unknown };
  return typeof error === 'string' && error.trim() !== '' ? error : null;
}

function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Maps one response to one outcome.
 *
 * 401 and 502 both mean "no balance", and the route separates them on purpose.
 * Any status this function does not know is treated as an outage, because a
 * key that produced an unknown answer was not rejected either.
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
  return {
    kind,
    label: LABEL[kind],
    message: messageOf(body) ?? FALLBACK[kind],
    hint: HINT[kind],
    clearField: kind === 'rejected',
  };
}

/**
 * The fetch itself failed, so there is no status to read. The browser could
 * not reach this app, which is a different fault from a vendor outage and
 * carries the same advice.
 */
export function unreachableOutcome(): FailedOutcome {
  return {
    kind: 'outage',
    label: LABEL.outage,
    message: 'Could not reach the server.',
    hint: HINT.outage,
    clearField: false,
  };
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
