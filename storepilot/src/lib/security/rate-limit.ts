import "server-only";
import crypto from "node:crypto";

/**
 * Shared production-ready rate limiter (F9).
 * Uses Upstash Redis REST pipeline (INCR + PEXPIRE) when UPSTASH_REDIS_REST_URL
 * and UPSTASH_REDIS_REST_TOKEN are configured — safe across serverless instances.
 * Falls back to a per-process memory bucket in local dev when Redis is unset.
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  backend: "upstash" | "memory";
}

const memoryBuckets = new Map<string, { count: number; resetAtMs: number }>();

export function isSharedRateLimiterConfigured(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export function hashRateLimitKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

export function checkInMemoryRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now(),
): RateLimitResult {
  const current = memoryBuckets.get(key);
  if (!current || current.resetAtMs <= nowMs) {
    const next = { count: 1, resetAtMs: nowMs + windowMs };
    memoryBuckets.set(key, next);
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetAtMs: next.resetAtMs,
      backend: "memory",
    };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAtMs: current.resetAtMs,
      backend: "memory",
    };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - current.count),
    resetAtMs: current.resetAtMs,
    backend: "memory",
  };
}

export async function checkRateLimit(
  namespace: string,
  identifier: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const key = `sp:rl:${namespace}:${hashRateLimitKey(identifier)}`;
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!restUrl || !restToken) {
    return checkInMemoryRateLimit(key, limit, windowMs);
  }

  const nowMs = Date.now();
  try {
    const endpoint = `${restUrl.replace(/\/$/, "")}/pipeline`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["PEXPIRE", key, String(windowMs), "NX"],
        ["PTTL", key],
      ]),
      cache: "no-store",
    });

    if (!res.ok) {
      return checkInMemoryRateLimit(key, limit, windowMs, nowMs);
    }

    const payload = (await res.json()) as Array<{ result?: number }>;
    const count = Number(payload[0]?.result ?? 1);
    const pttl = Number(payload[2]?.result ?? windowMs);
    const resetAtMs = nowMs + (pttl > 0 ? pttl : windowMs);

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAtMs,
      backend: "upstash",
    };
  } catch {
    // Graceful fallback keeps auth available if Redis experiences a transient blip.
    return checkInMemoryRateLimit(key, limit, windowMs, nowMs);
  }
}
