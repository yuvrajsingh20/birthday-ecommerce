-- Checkout coupon codes managed in the /secret admin (server/coupons.js).
CREATE TABLE IF NOT EXISTS "Coupon" (
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amountInr" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "maxUses" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("code")
);

-- Keep the table out of Supabase's public Data API: with RLS on and no policies, the anon and
-- authenticated roles can't read or change it. Prisma connects as the table owner, which RLS
-- doesn't apply to (ENABLE, not FORCE).
ALTER TABLE "Coupon" ENABLE ROW LEVEL SECURITY;
