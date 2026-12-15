-- Christmas tree-lighting song: Snowman (public/audio/snowman.mp3).
UPDATE "Setting"
SET "value" = '/audio/snowman.mp3', "updatedAt" = CURRENT_TIMESTAMP
WHERE "key" = 'christmas.song';
