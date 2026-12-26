// Counts requests in memory. Enough for one server, and a restart only makes the limits kinder.

/** Returns a function that counts one use by `who` and gives the seconds to wait, or 0 when there is room. */
export function limiter({ most, perSeconds }: { most: number; perSeconds: number }) {
  const windows = new Map<string, { count: number; ends: number }>();
  return (who: string) => {
    if (process.env.RATE_LIMITS === 'off') return 0; // for load tests on our own machine
    const now = Date.now();
    const window = windows.get(who);
    if (!window || window.ends <= now) {
      if (windows.size > 10_000) for (const [key, old] of windows) if (old.ends <= now) windows.delete(key);
      windows.set(who, { count: 1, ends: now + perSeconds * 1000 });
      return 0;
    }
    window.count++;
    return window.count > most ? Math.ceil((window.ends - now) / 1000) : 0;
  };
}

/** Tool calls, by MCP and by the REST API together. */
export const callsPerUser = limiter({ most: 600, perSeconds: 60 });

export const tooMany = (seconds: number) =>
  Response.json(
    { error: `Too many requests. Try again in ${seconds} seconds.` },
    { status: 429, headers: { 'retry-after': String(seconds) } },
  );

/**
 * The caller's address. Azure writes `client-ip` itself; `x-forwarded-for` could be forged. The port changes per
 * connection.
 */
export const visitorOf = (request: Pick<Request, 'headers'>) =>
  (request.headers.get('client-ip') ?? 'local').replace(/:\d+$/, '');
