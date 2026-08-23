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

/**
 * "4.7s" below a minute, "1:23" above it. Never "0:07".
 *
 * The rounding happens before the branch, not after it. A reading of 59_950 ms
 * rounds to 60.0 seconds, so it belongs in the minute form. Comparing the raw
 * value and then rounding put it in the second form, where it drew "60.0s" —
 * a reading the format has no meaning for.
 */
export function formatElapsed(ms: number): string {
  const tenths = Math.round(Math.max(0, ms) / 100);
  if (tenths < 600) return `${(tenths / 10).toFixed(1)}s`;
  const whole = Math.floor(tenths / 10);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * How often the live region may say a new number. Slice 9.
 *
 * The drawn clock moves ten times a second, and a live region that speaks every
 * tick is unusable — a screen reader would say nothing else for as long as a
 * frame runs. The region reads a reading that is rounded down to this step, so
 * its words can change no more than once every ten seconds however fast the
 * number under it moves.
 */
export const ANNOUNCE_MS = 10_000;

/** The elapsed reading rounded down to the announcement step. Zero for the
 *  first ten seconds, which is the silence a frame deserves at the start. */
export function announceStep(ms: number): number {
  return Math.floor(Math.max(0, ms) / ANNOUNCE_MS) * ANNOUNCE_MS;
}

/**
 * The same reading in words.
 *
 * `formatElapsed` writes the drawn form — "4.7s", "1:23" — which a screen
 * reader reads out as letters and punctuation. This one is made to be heard.
 */
export function spokenElapsed(ms: number): string {
  const whole = Math.round(Math.max(0, ms) / 1000);
  const seconds = (n: number): string => (n === 1 ? '1 second' : `${n} seconds`);
  if (whole < 60) return seconds(whole);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const said = minutes === 1 ? '1 minute' : `${minutes} minutes`;
  return rest === 0 ? said : `${said} ${seconds(rest)}`;
}

/**
 * Counts from `startedAt` while `running`, and holds still when it stops.
 * The state is the current time, not the difference, so a frame that changes
 * its anchor needs no reset and the reading stays right either way.
 *
 * `tickMs` is the wake-up rate. The tile counts at 100 ms because the number is
 * on screen. The live region passes `ANNOUNCE_MS`, because a reading nobody can
 * see has no reason to wake the browser ten times a second.
 */
export function useElapsed(
  startedAt: number | null,
  running: boolean,
  tickMs: number = TICK_MS,
): number {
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
    const timer = setInterval(read, tickMs);
    return () => { clearInterval(timer); };
  }, [startedAt, running, tickMs]);

  if (startedAt === null || now === 0) return 0;
  return Math.max(0, now - startedAt);
}
