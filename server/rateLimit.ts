/**
 * Sliding-window limit per caller. It lives in memory, so each server instance counts
 * separately: enough to stop a runaway script, not a determined attacker.
 */
export function createRateLimit(max: number, windowMs: number, now: () => number = Date.now) {
  const calls = new Map<string, number[]>();
  /** Returns 0 when the call is allowed, otherwise the seconds to wait. */
  return (caller: string): number => {
    const time = now();
    for (const [key, times] of calls) {
      if (times[times.length - 1] <= time - windowMs) calls.delete(key);
    }
    const recent = (calls.get(caller) ?? []).filter((t) => t > time - windowMs);
    if (recent.length >= max) return Math.ceil((recent[0] + windowMs - time) / 1000);
    calls.set(caller, [...recent, time]);
    return 0;
  };
}
