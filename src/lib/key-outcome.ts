/** What the browser shows after a POST the server answers with a status and a
 *  plain message. Neither the key nor the prompt passes through here. */

export type FailureKind = 'incomplete' | 'rejected' | 'outage';

export type GenerateFailureKind = 'empty' | 'no-key' | 'parent' | 'outage';

/** A type parameter, so the two routes cannot borrow each other's words. */
export interface Failure<K extends string> {
  kind: K;
  label: string;
  message: string;
  hint: string;
  /** A rejected key goes. Everything else stays: a key that reached no vendor
   *  was never checked. */
  clearField: boolean;
}

export type FailedOutcome = Failure<FailureKind>;
export type GenerateFailure = Failure<GenerateFailureKind>;

export interface AcceptedOutcome {
  kind: 'accepted';
  credits: number;
  resumed: number;
  clearField: true;
}

export type KeyOutcome = AcceptedOutcome | FailedOutcome;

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
  // Say nothing about money. The route writes the row and starts the worker
  // before it answers, so a lost answer can leave a frame that already bills,
  // and "nothing was spent" would invite a second press.
  outage: {
    label: 'No answer',
    fallback: 'The server did not answer.',
    hint: 'The frame may have started. Reload the page and read your sheet before you send this prompt again.',
    clearField: false,
  },
};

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

/** An unknown status is an outage: that key was not rejected either. */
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

/** A 401 here is a missing key and never a rejected one. */
export function generateOutcomeFor(status: number, body: unknown): GenerateFailure {
  const kind: GenerateFailureKind =
    status === 400 ? 'empty'
      : status === 401 ? 'no-key'
        : status === 404 || status === 409 || status === 410 ? 'parent'
          : 'outage';
  return failure(kind, GENERATE_COPY[kind], body);
}

export function unreachableOutcome(): FailedOutcome {
  return failure('outage', KEY_COPY.outage, { error: 'Could not reach the server.' });
}

export function generateUnreachable(): GenerateFailure {
  return failure('outage', GENERATE_COPY.outage, { error: 'Could not reach the server.' });
}

export function formatCredits(credits: number): string {
  if (!Number.isFinite(credits)) return '0';
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(credits);
}

export function formatSpend(credits: number): string {
  if (!Number.isFinite(credits)) credits = 0;
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
  }).format(credits / 100);
}
