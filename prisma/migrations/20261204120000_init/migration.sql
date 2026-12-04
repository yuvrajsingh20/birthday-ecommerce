-- CreateSchema
CREATE TABLE IF NOT EXISTS "Gift" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Gift_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "OrderIndex" (
    "orderId" TEXT NOT NULL,
    "giftId" TEXT NOT NULL,
    "at" BIGINT NOT NULL,

    CONSTRAINT "OrderIndex_pkey" PRIMARY KEY ("orderId")
);

CREATE TABLE IF NOT EXISTS "PaymentIndex" (
    "paymentId" TEXT NOT NULL,
    "giftId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL DEFAULT '',
    "at" BIGINT NOT NULL,

    CONSTRAINT "PaymentIndex_pkey" PRIMARY KEY ("paymentId")
);

CREATE TABLE IF NOT EXISTS "Invoice" (
    "number" TEXT NOT NULL,
    "giftId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "issuedAt" BIGINT NOT NULL,
    "void" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("number")
);

CREATE TABLE IF NOT EXISTS "WebhookEvent" (
    "id" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "at" BIGINT NOT NULL,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LedgerEntry" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "data" JSONB NOT NULL,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_giftId_key" ON "Invoice"("giftId");
CREATE INDEX IF NOT EXISTS "Gift_status_idx" ON "Gift"("status");
CREATE INDEX IF NOT EXISTS "OrderIndex_giftId_idx" ON "OrderIndex"("giftId");
CREATE INDEX IF NOT EXISTS "PaymentIndex_giftId_idx" ON "PaymentIndex"("giftId");
CREATE INDEX IF NOT EXISTS "Invoice_giftId_idx" ON "Invoice"("giftId");
CREATE INDEX IF NOT EXISTS "LedgerEntry_month_at_idx" ON "LedgerEntry"("month", "at");
