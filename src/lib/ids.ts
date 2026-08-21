import { randomBytes } from 'node:crypto';

/** Unguessable, URL safe, and short enough to read in a log. */
export function id(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString('base64url')}`;
}
