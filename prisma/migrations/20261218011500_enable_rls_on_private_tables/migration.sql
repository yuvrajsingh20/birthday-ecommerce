-- Invoices, payment ids, webhook receipts, the books, and Prisma's migration
-- history were created in public without Row-Level Security. Supabase grants
-- anon and authenticated full access to public tables, so anyone with the
-- project URL could read, edit, and delete them through the Data API.
-- The app never uses that API for these tables: Prisma connects as the table
-- owner, which bypasses RLS unless it is FORCE'd. Same approach as Coupon
-- and Setting: RLS on, no policies.
ALTER TABLE "Invoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PaymentIndex" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebhookEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LedgerEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
