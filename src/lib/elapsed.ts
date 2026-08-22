/**
 * The elapsed time on a frame is counted in the browser, for one reason: on
 * `flux-2-pro` the model reports no progress at all (mvp.md section 4.1), so
 * this number is the only honest moving thing the card can show. A server
 * event arrives only when the server polls, which would make the number jump
 * in half second steps and stand still between them.
 *
 * The clock still belongs to the server. A browser clock can be minutes off,
 * so `Date.now() - node.created_at` is not safe to count from. Every status
 * event carries `elapsedMs`, which the browser turns into a local start time
 * and counts from there.
 */
import { useEffect, useState } from 'react';

const TICK_MS = 100;

/** Turns the server's elapsed reading into a start time in browser time. */
export function startedAtFromServer(elapsedMs: number, now = Date.now()): number {
  return now - elapsedMs;
}

/** "4.7s" below a minute, "1:23" above it. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * Counts from `startedAt` while `running`, and holds still when it stops.
 * The state is the current time, not the difference, so a frame that changes
 * its anchor needs no reset and the reading stays right either way.
 */
export function useElapsed(startedAt: number | null, running: boolean): number {
  // Zero until a timer says otherwise, so the server and the browser agree on
  // the first paint. A clock reading taken during render would not match, and
  // React reports that as a hydration error.
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (startedAt === null) return;
    const read = (): void => { setNow(Date.now()); };
    if (!running) {
      // One last reading, so a frame that just stopped shows its real time.
      const once = setTimeout(read, 0);
      return () => { clearTimeout(once); };
    }
    const timer = setInterval(read, TICK_MS);
    return () => { clearInterval(timer); };
  }, [startedAt, running]);

  if (startedAt === null || now === 0) return 0;
  return Math.max(0, now - startedAt);
}
