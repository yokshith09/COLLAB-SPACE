const MAX_KEYS = 10_000;
const attempts = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

function pruneMap(now: number, windowMs: number) {
  const cutoff = now - windowMs;
  for (const [key, timestamps] of attempts.entries()) {
    const latest = timestamps[timestamps.length - 1];
    if (latest === undefined || latest <= cutoff) {
      attempts.delete(key);
    }
  }

  while (attempts.size >= MAX_KEYS) {
    const oldestKey = attempts.keys().next().value;
    if (oldestKey === undefined) break;
    attempts.delete(oldestKey);
  }
}

export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = attempts.get(key) ?? [];
  const recent = existing.filter((timestamp) => timestamp > cutoff);

  if (recent.length >= maxAttempts) {
    attempts.set(key, recent);
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  if (!attempts.has(key) && attempts.size >= MAX_KEYS) {
    pruneMap(now, windowMs);
  }

  recent.push(now);
  attempts.set(key, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}
