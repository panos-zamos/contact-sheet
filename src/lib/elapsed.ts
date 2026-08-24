/**
 * Counted in the browser, because `flux-2-pro` reports no progress at all.
 *
 * The clock still belongs to the server: a browser clock can be minutes off, so
 * `Date.now() - node.created_at` is not safe to count from. Every status event
 * carries `elapsedMs`, which becomes a local start time.
 */
import { useEffect, useState } from 'react';

const TICK_MS = 100;

export function startedAtFromServer(elapsedMs: number, now = Date.now()): number {
  return now - elapsedMs;
}

/** "4.7s" below a minute, "1:23" above it. The rounding happens BEFORE the
 *  branch: 59_950 ms rounds to 60.0 s and belongs in the minute form. */
export function formatElapsed(ms: number): string {
  const tenths = Math.round(Math.max(0, ms) / 100);
  if (tenths < 600) return `${(tenths / 10).toFixed(1)}s`;
  const whole = Math.floor(tenths / 10);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The drawn clock moves ten times a second, and a region that spoke every
 *  tick would say nothing else while a frame runs. */
export const ANNOUNCE_MS = 10_000;

export function announceStep(ms: number): number {
  return Math.floor(Math.max(0, ms) / ANNOUNCE_MS) * ANNOUNCE_MS;
}

export function spokenElapsed(ms: number): string {
  const whole = Math.round(Math.max(0, ms) / 1000);
  const seconds = (n: number): string => (n === 1 ? '1 second' : `${n} seconds`);
  if (whole < 60) return seconds(whole);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const said = minutes === 1 ? '1 minute' : `${minutes} minutes`;
  return rest === 0 ? said : `${said} ${seconds(rest)}`;
}

export function useElapsed(
  startedAt: number | null,
  running: boolean,
  tickMs: number = TICK_MS,
): number {
  // Zero until a timer says otherwise: a clock read during render would not
  // match the server, and React reports that as a hydration error.
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (startedAt === null) return;
    const read = (): void => { setNow(Date.now()); };
    if (!running) {
      // One reading through a timer, so a stopped frame shows its real time.
      const once = setTimeout(read, 0);
      return () => { clearTimeout(once); };
    }
    const timer = setInterval(read, tickMs);
    return () => { clearInterval(timer); };
  }, [startedAt, running, tickMs]);

  if (startedAt === null || now === 0) return 0;
  return Math.max(0, now - startedAt);
}
