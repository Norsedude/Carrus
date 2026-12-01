/**
 * How Carrus identifies itself to Wikimedia (Commons photos, Wikipedia).
 *
 * Wikimedia allows 10 API requests a minute from clients that give no contact
 * details and 200 a minute when the User-Agent names a contact (an email or
 * URL). Set WIKIMEDIA_CONTACT to the site's URL or a team email to get the
 * higher limit; without it everything still works, just more slowly the first
 * time a photo is looked up.
 */
export function wikimediaUserAgent(): string {
  const contact = process.env.WIKIMEDIA_CONTACT?.trim().replace(/[()\r\n]/g, "");
  return contact ? `CarrusDemo/0.1 (${contact}; non-commercial student class project)` : "CarrusDemo/0.1 (non-commercial student class project)";
}

/** Requests a minute we allow ourselves: under Wikimedia's limit for our tier. */
export function wikimediaRequestsPerMinute(): number {
  return process.env.WIKIMEDIA_CONTACT?.trim() ? 120 : 8;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let tokens = Number.NaN;
let refilledAt = 0;
let pausedUntil = 0;
let line: Promise<void> = Promise.resolve();

/**
 * Waits for this request's turn. A token bucket: a minute's worth of requests
 * may go at once (so a page full of cached lookups is not slowed), then they
 * are spaced out; after a 429 everything pauses for Retry-After.
 */
function turn(): Promise<void> {
  const mine = line.then(async () => {
    const perMinute = wikimediaRequestsPerMinute();
    if (Number.isNaN(tokens)) tokens = perMinute;
    for (;;) {
      const now = Date.now();
      tokens = Math.min(perMinute, tokens + ((now - refilledAt) / 60_000) * perMinute);
      refilledAt = now;
      const pause = pausedUntil - now;
      if (pause > 0) await wait(pause);
      else if (tokens >= 1) break;
      else await wait(((1 - tokens) / perMinute) * 60_000);
    }
    tokens -= 1;
  });
  line = mine.catch(() => {});
  return mine;
}

/**
 * GET a Wikimedia API URL as JSON, paced under the rate limit and retried
 * after Retry-After when Wikimedia still says 429 or is briefly down.
 * Successful responses are kept in Next's fetch cache for a day.
 */
export async function wikimediaJson(url: string, timeoutMs = 10_000): Promise<unknown> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await turn();
    const response = await fetch(url, {
      headers: { "User-Agent": wikimediaUserAgent(), Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 86_400 },
    });
    if (response.status === 429 || response.status === 503) {
      const retryAfter = Number(response.headers.get("retry-after"));
      pausedUntil = Date.now() + Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * 2 ** attempt, 30_000);
      continue;
    }
    if (!response.ok) throw new Error(`${new URL(url).hostname} returned ${response.status}`);
    return response.json();
  }
  throw new Error("Wikimedia is busy right now; try again in a minute");
}
