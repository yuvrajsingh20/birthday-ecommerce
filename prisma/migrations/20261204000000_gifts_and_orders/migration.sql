-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Gift" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "purgedAt" TIMESTAMP(3),
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Gift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderIndex" (
    "orderId" TEXT NOT NULL,
    "giftId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderIndex_pkey" PRIMARY KEY ("orderId")
);

-- CreateIndex
CREATE INDEX "Gift_status_createdAt_idx" ON "Gift"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Gift_status_expiresAt_idx" ON "Gift"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "OrderIndex_giftId_idx" ON "OrderIndex"("giftId");


-- Supabase exposes tables in "public" through its Data API (anon / authenticated roles). These hold
-- PIN hashes and buyers' contact details and are only ever read by the server (as the table owner,
-- which bypasses RLS), so turn RLS on with no policies and drop the API roles' grants.
ALTER TABLE "Gift" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderIndex" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "Gift", "OrderIndex" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "Gift", "OrderIndex" FROM authenticated;
  END IF;
END $$;
