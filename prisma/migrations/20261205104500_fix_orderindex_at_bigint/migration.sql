-- OrderIndex.at must be BIGINT (epoch ms). Production had timestamp, which made
-- prisma.orderIndex.upsert fail with P2032 and broke POST /api/gifts checkout.
ALTER TABLE "OrderIndex" ALTER COLUMN "at" DROP DEFAULT;
ALTER TABLE "OrderIndex"
  ALTER COLUMN "at" TYPE BIGINT
  USING (EXTRACT(EPOCH FROM "at") * 1000)::BIGINT;
