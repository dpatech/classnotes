import { getRateLimitConfig } from "@/lib/config";

interface BucketEntry {
  count: number;
  resetAt: number;
}

declare global {
  var __ctnRateLimitBuckets: Map<string, BucketEntry> | undefined;
}

export function checkRateLimit(
  key: string,
  overrideMaxRequests?: number
): {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
} {
  const { maxRequests: baseMax, windowSeconds } = getRateLimitConfig();
  const maxRequests = overrideMaxRequests ?? baseMax;
  if (!globalThis.__ctnRateLimitBuckets) {
    globalThis.__ctnRateLimitBuckets = new Map<string, BucketEntry>();
  }

  const now = Date.now();
  const buckets = globalThis.__ctnRateLimitBuckets;
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSec: windowSeconds,
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}
