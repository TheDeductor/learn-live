export const RATE_LIMIT_MAX = 20;
export const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_BUCKETS = 2_000;

const hits = new Map<string, number[]>();

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "local";
}

function pruneStale(now: number) {
  if (hits.size < MAX_BUCKETS) return;
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  for (const [key, times] of hits.entries()) {
    const kept = times.filter((t) => t > cutoff);
    if (kept.length === 0) hits.delete(key);
    else hits.set(key, kept);
  }
}

export function checkRateLimit(
  req: Request,
  bucket: string,
  opts: { max?: number; windowMs?: number } = {},
): Response | null {
  const now = Date.now();
  const max = opts.max ?? RATE_LIMIT_MAX;
  const windowMs = opts.windowMs ?? RATE_LIMIT_WINDOW_MS;
  const cutoff = now - windowMs;

  pruneStale(now);

  const key = `${bucket}:${clientIp(req)}`;
  const recent = (hits.get(key) ?? []).filter((t) => t > cutoff);

  if (recent.length >= max) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    hits.set(key, recent);
    return Response.json(
      {
        error: {
          code: "RATE_LIMIT",
          message: "Too many requests. Please wait a minute and try again.",
        },
      },
      { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
    );
  }

  recent.push(now);
  hits.set(key, recent);
  return null;
}

export function checkSameOrigin(req: Request): Response | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Cross-origin requests are not allowed." } },
      { status: 403 },
    );
  }

  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = req.headers.get("host")?.trim();
  let expectedHost = (forwardedHost || hostHeader || "").toLowerCase();
  if (!expectedHost) {
    try {
      expectedHost = new URL(req.url).host.toLowerCase();
    } catch {
      expectedHost = "";
    }
  }

  if (!expectedHost || originHost !== expectedHost) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Cross-origin requests are not allowed." } },
      { status: 403 },
    );
  }

  return null;
}

export function guardRequest(
  req: Request,
  bucket: string,
  opts: { checkOrigin?: boolean; max?: number } = {},
): Response | null {
  if (opts.checkOrigin) {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;
  }
  return checkRateLimit(req, bucket, { max: opts.max });
}

/** Test helper to isolate per-IP rate limits across unit tests. */
export function resetRateLimits(): void {
  hits.clear();
}

