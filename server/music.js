/**
 * The song that plays when the Christmas tree lights up. It is chosen in the database, not in env:
 * setting 'christmas.song' (Setting table on Postgres, DATA_DIR/settings.json on disk) holds the
 * path of an MP3 in public/audio. The film asks for it with GET /api/christmas/song.
 *
 * null means "use the film's built-in carol" (public/js/core/audio.js). That is also the answer when
 * the setting is missing, is not such a path, or the database is slow or down: a song must never hold
 * up a gift or break it.
 */
export const SONG_KEY = 'christmas.song';
const SONG_RE = /^\/audio\/[A-Za-z0-9][A-Za-z0-9._-]*\.mp3$/;

/** '/audio/<file>.mp3', or null. Other addresses are refused: the CSP would block them anyway. */
export function cleanSong(value) {
  const v = typeof value === 'string' ? value.trim() : '';
  return SONG_RE.test(v) ? v : null;
}

/**
 * A function that answers with the current song. `read(key)` gets a setting. The answer is kept for
 * freshMs; after a failed read the last known song is used and the next try waits retryMs.
 */
export function songReader(read, { freshMs = 60_000, retryMs = 10_000, waitMs = 1500, now = Date.now } = {}) {
  let song = null;
  let until = 0;
  let pending = null;

  const refresh = async () => {
    try {
      const value = await read(SONG_KEY);
      song = cleanSong(value);
      if (value && !song) console.warn(`[music] setting ${SONG_KEY} is not an /audio/<file>.mp3 path: using the built-in carol`);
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
