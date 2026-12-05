import { NextResponse } from "next/server";

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export interface RateLimitStore {
  consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs?: number
  ): RateLimitDecision;
  clear?(): void;
}

const MAX_STORE_KEYS = 5000;
const PRUNE_INTERVAL_MS = 60_000;

export class InMemorySlidingWindowStore implements RateLimitStore {
  private buckets = new Map<string, number[]>();
  private lastPruneMs = 0;

  private prune(windowMsHint: number, nowMs: number) {
    if (
      nowMs - this.lastPruneMs < PRUNE_INTERVAL_MS &&
      this.buckets.size < MAX_STORE_KEYS
    ) {
      return;
    }
    this.lastPruneMs = nowMs;
    const cutoff = nowMs - windowMsHint;
    for (const [key, timestamps] of this.buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
    // Evict oldest keys if still above cap under extreme cardinality
    if (this.buckets.size > MAX_STORE_KEYS) {
      const excess = this.buckets.size - MAX_STORE_KEYS;
      let removed = 0;
      for (const key of this.buckets.keys()) {
        this.buckets.delete(key);
        removed++;
        if (removed >= excess) break;
      }
    }
  }

  consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs: number = Date.now()
  ): RateLimitDecision {
    this.prune(windowMs, nowMs);
    const cutoff = nowMs - windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= limit) {
      const oldestInWindow = active[0] ?? nowMs;
      const resetAtMs = oldestInWindow + windowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((resetAtMs - nowMs) / 1000)
      );
      this.buckets.set(key, active);
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAtMs,
        retryAfterSeconds,
      };
    }

    active.push(nowMs);
    this.buckets.set(key, active);
    const oldest = active[0] ?? nowMs;
    const resetAtMs = oldest + windowMs;
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - active.length),
      resetAtMs,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
    };
  }

  clear() {
    this.buckets.clear();
    this.lastPruneMs = 0;
  }
}

const globalForRateLimit = globalThis as unknown as {
  __mersalRateLimitStore?: InMemorySlidingWindowStore;
};

const defaultStore: InMemorySlidingWindowStore =
  globalForRateLimit.__mersalRateLimitStore ??
  new InMemorySlidingWindowStore();

if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.__mersalRateLimitStore = defaultStore;
}

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim() ?? "";
    const sanitized = first.replace(/[^\da-fA-F.:_-]/g, "").slice(0, 64);
    if (sanitized) return sanitized;
  }

  const realIp = request.headers.get("x-real-ip")?.trim() ?? "";
  if (realIp) {
    const sanitized = realIp.replace(/[^\da-fA-F.:_-]/g, "").slice(0, 64);
    if (sanitized) return sanitized;
  }

  return "unknown";
}

export function buildRateLimitResponse(
  decision: RateLimitDecision,
  message = "تم تجاوز الحد المسموح من المحاولات. يرجى الانتظار والمحاولة لاحقاً"
): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        "Retry-After": String(decision.retryAfterSeconds),
        "X-RateLimit-Limit": String(decision.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.ceil(decision.resetAtMs / 1000)),
      },
    }
  );
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  message?: string;
  store?: RateLimitStore;
  nowMs?: number;
}): { decision: RateLimitDecision; response: NextResponse | null } {
  const store = params.store ?? defaultStore;
  const decision = store.consume(
    params.key,
    params.limit,
    params.windowMs,
    params.nowMs
  );
  if (!decision.allowed) {
    return {
      decision,
      response: buildRateLimitResponse(decision, params.message),
    };
  }
  return { decision, response: null };
}

export function resetRateLimiterForTests() {
  defaultStore.clear();
}
