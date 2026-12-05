-- OrderIndex.at must be BIGINT (epoch ms). Some DBs had timestamp (P2032 on upsert);
-- others (incl. init schema) already use BIGINT — only convert when needed.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'OrderIndex'
      AND column_name = 'at'
      AND data_type IN ('timestamp without time zone', 'timestamp with time zone')
  ) THEN
    ALTER TABLE "OrderIndex" ALTER COLUMN "at" DROP DEFAULT;
    ALTER TABLE "OrderIndex"
      ALTER COLUMN "at" TYPE BIGINT
      USING (EXTRACT(EPOCH FROM "at") * 1000)::BIGINT;
  END IF;
END $$;
