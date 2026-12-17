/**
 * Minimal fixed/sliding-window rate limiter for API routes.
 *
 * Scope honesty: this is per-process memory. On Vercel each function instance
 * keeps its own counters, so limits are approximate across instances — the
 * hard protection against runaway AI spend is the database-backed $5/day
 * ledger (supabase/server.ts), which is global. This limiter exists to blunt
 * bursts and abuse per instance; the README documents this limitation.
 */

interface Bucket {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now: number = Date.now()): RateLimitResult {
    const windowStart = now - this.windowMs;
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

    if (bucket.timestamps.length >= this.maxRequests) {
      const oldest = bucket.timestamps[0];
      this.buckets.set(key, bucket);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000)),
      };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
    return {
      allowed: true,
      remaining: this.maxRequests - bucket.timestamps.length,
      retryAfterSeconds: 0,
    };
  }

  /** Test/maintenance helper. */
  clear() {
    this.buckets.clear();
  }
}

/** Best-effort client IP from forwarded headers (Vercel sets x-forwarded-for). */
export function clientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/** Shared limiter instances (module scope = per process). */
export const intakeRateLimiter = new RateLimiter(5, 60_000); // 5/min/IP for AI intake
export const reportRateLimiter = new RateLimiter(30, 60_000); // 30/min/IP for save/calculate
export const publicReportRateLimiter = new RateLimiter(60, 60_000);
