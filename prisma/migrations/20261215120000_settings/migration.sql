-- Shop settings that are changed in the database instead of env variables (server/music.js).
CREATE TABLE IF NOT EXISTS "Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- Keep the table out of Supabase's public Data API (same as "Coupon"): RLS on, no policies.
ALTER TABLE "Setting" ENABLE ROW LEVEL SECURITY;

-- The song that plays when the Christmas tree lights up: a file in public/audio.
INSERT INTO "Setting" ("key", "value")
VALUES ('christmas.song', '/audio/we-wish-you-a-merry-christmas.mp3')
ON CONFLICT ("key") DO NOTHING;
