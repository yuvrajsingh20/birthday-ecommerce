/**
 * Christmas music. The film has one soundtrack, CHRISTMAS_SONG (public/audio/christmas-main.mp3, a
 * Mixkit track: README "Music"), for the whole film, and the same path is CHRISTMAS_SONG in
 * public/js/core/audio.js. The film no longer asks the server which song to play.
 *
 * GET /api/christmas/song is still answered, for pages open on the old film (which asked it for the
 * song to play when the tree lights up). It answers with the setting 'christmas.song' (Setting table
 * on Postgres, DATA_DIR/settings.json on disk), which the migration 20261222120000_christmas_main_song
 * points at CHRISTMAS_SONG, and with CHRISTMAS_SONG itself whenever the setting is missing, is not an
 * /audio/<file>.mp3 path, names a file that does not ship (the carols removed in December 2026: an old
 * DATA_DIR/settings.json may still name /audio/snowman.mp3), or the database is slow or down. A song
 * must never hold up a gift or break it.
 */
export const SONG_KEY = 'christmas.song';
export const CHRISTMAS_SONG = '/audio/christmas-main.mp3';
const SONG_RE = /^\/audio\/[A-Za-z0-9][A-Za-z0-9._-]*\.mp3$/;

/** '/audio/<file>.mp3', or null. Other addresses are refused: the CSP would block them anyway. */
export function cleanSong(value) {
  const v = typeof value === 'string' ? value.trim() : '';
  return SONG_RE.test(v) ? v : null;
}

/**
 * A function that answers with the song in the setting, or null (then the caller answers
 * CHRISTMAS_SONG). `read(key)` gets a setting; `exists(path)` says whether that file ships (the route
 * looks in public/). The answer is kept for freshMs; after a failed read the last known song is used
 * and the next try waits retryMs.
 */
export function songReader(read, { exists = () => true, freshMs = 60_000, retryMs = 10_000, waitMs = 1500, now = Date.now } = {}) {
  let song = null;
  let until = 0;
  let pending = null;

  const refresh = async () => {
    try {
      const value = await read(SONG_KEY);
      let next = cleanSong(value);
      if (value && !next) console.warn(`[music] setting ${SONG_KEY} is not an /audio/<file>.mp3 path: answering ${CHRISTMAS_SONG}`);
      if (next && !safeExists(exists, next)) {
        console.warn(`[music] setting ${SONG_KEY} names ${next}, which is not in public/audio: answering ${CHRISTMAS_SONG}`);
        next = null;
      }
      song = next;
      until = now() + freshMs;
    } catch (err) {
      console.warn('[music] could not read the song setting:', (err && (err.code || err.message)) || err);
      until = now() + retryMs;
    } finally {
      pending = null;
    }
  };

  return async function currentSong() {
    if (now() < until) return song;
    if (!pending) pending = refresh();
    let timer;
    await Promise.race([pending, new Promise((r) => { timer = setTimeout(r, waitMs); })]);
    clearTimeout(timer);
    return song;
  };
}

function safeExists(exists, file) {
  try { return Boolean(exists(file)); } catch { return false; }
}
