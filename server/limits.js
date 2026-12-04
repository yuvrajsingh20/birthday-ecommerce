/**
 * Fixed-window limiter shared by every server instance (Postgres), with the same interface as the
 * in-memory RateLimiter in security.js but async. On a serverless host each instance has its own
 * memory, so per-gift PIN limits kept there could be multiplied by spreading guesses across
 * instances. Falls back to the in-memory limiter if the table is missing or the query fails
 * (e.g. the migration has not run yet), so unlocking never breaks because of the limiter itself.
 */
import { db } from './db.js';

export class DbLimiter {
  constructor(fallback) {
    this.fallback = fallback;
    this.warned = false;
  }

  async run(fn, fallback) {
    try {
      return await fn(await db());
    } catch (err) {
      if (!this.warned) {
        this.warned = true;
        console.error('[limits] shared rate limit unavailable, using per-instance memory:', err.code || err.message);
      }
      return fallback();
    }
  }

  hit(key, limit, windowMs) {
    return this.run(async (prisma) => {
      const rows = await prisma.$queryRaw`
        INSERT INTO "RateLimit" ("key", "count", "resetAt")
        VALUES (${key}, 1, now() + make_interval(secs => ${windowMs / 1000}::float8))
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE WHEN "RateLimit"."resetAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
          "resetAt" = CASE WHEN "RateLimit"."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
        RETURNING "count", GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("resetAt" - now()))))::int AS "retryAfter"`;
      const count = Number(rows[0].count);
      return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfter: Number(rows[0].retryAfter) };
    }, () => this.fallback.hit(key, limit, windowMs));
  }

  /** Give back one hit (a try that was counted up front and turned out to be fine). */
  refund(key) {
    return this.run((prisma) => prisma.$executeRaw`UPDATE "RateLimit" SET "count" = "count" - 1 WHERE "key" = ${key} AND "count" > 0`,
      () => this.fallback.refund(key));
  }

  reset(key) {
    return this.run((prisma) => prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "key" = ${key}`, () => this.fallback.reset(key));
  }
}
