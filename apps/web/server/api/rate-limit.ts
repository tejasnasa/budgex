import { AppError } from "@/server/errors"

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()
const MAX_TRACKED_KEYS = 10_000

export function rateLimit(
  key: string,
  options: { limit: number; windowMs: number }
): void {
  const now = Date.now()
  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    if (buckets.size >= MAX_TRACKED_KEYS) {
      for (const [bucketKey, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(bucketKey)
      }
      if (buckets.size >= MAX_TRACKED_KEYS) buckets.clear()
    }
    buckets.set(key, { count: 1, resetAt: now + options.windowMs })
    return
  }
  existing.count += 1
  if (existing.count > options.limit) {
    throw new AppError(
      "RATE_LIMITED",
      429,
      "Too many requests. Wait a moment and try again."
    )
  }
}

export function resetRateLimits(): void {
  buckets.clear()
}
