-- The Christmas film now has one soundtrack for the whole film: public/audio/christmas-main.mp3
-- (a Mixkit track). The film no longer reads this setting; GET /api/christmas/song still answers it
-- for pages open on the old film, which must not be sent to the removed carols (server/music.js).
INSERT INTO "Setting" ("key", "value", "updatedAt")
VALUES ('christmas.song', '/audio/christmas-main.mp3', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = CURRENT_TIMESTAMP;
