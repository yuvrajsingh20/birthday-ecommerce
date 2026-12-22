/**
 * Christmas music: one soundtrack for the whole film (CHRISTMAS_SONG), the same path on the server and
 * in the film, and the old GET /api/christmas/song (pages open on the old film) can never hold up or
 * break anything, nor send anyone to a file that no longer ships.
 * node --test tests/unit/music-setting.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanSong, songReader, SONG_KEY, CHRISTMAS_SONG } from '../../server/music.js';

const SONG = '/audio/christmas-main.mp3';
const OTHER = '/audio/theme.mp3';
const quiet = (t) => t.mock.method(console, 'warn', () => {});
const root = (p) => new URL(`../../${p}`, import.meta.url);
const read = (p) => fs.readFileSync(root(p), 'utf8');

test('the server and the film name the same Christmas song', () => {
  assert.equal(CHRISTMAS_SONG, SONG);
  const m = /export const CHRISTMAS_SONG = '([^']+)'/.exec(read('public/js/core/audio.js'));
  assert.ok(m, 'public/js/core/audio.js exports CHRISTMAS_SONG');
  assert.equal(m[1], CHRISTMAS_SONG);
});

test('only an MP3 in /audio is accepted as a song', () => {
  assert.equal(cleanSong(` ${SONG} `), SONG);
  for (const bad of [null, undefined, '', 5, {}, 'song.mp3', '/audio/../.env', '/audio/a/b.mp3', '/audio/x.wav', 'https://example.com/a.mp3', '//example.com/audio/a.mp3']) {
    assert.equal(cleanSong(bad), null, String(bad));
  }
});

test('the song is read once, kept, and read again when it is no longer fresh', async () => {
  let clock = 1000;
  let value = SONG;
  const keys = [];
  const song = songReader(async (k) => { keys.push(k); return value; }, { freshMs: 60, now: () => clock });
  assert.deepEqual(await Promise.all([song(), song(), song()]), [SONG, SONG, SONG]);
  assert.deepEqual(keys, [SONG_KEY]);
  value = OTHER;
  assert.equal(await song(), SONG);
  clock += 61;
  assert.equal(await song(), OTHER);
  value = null; // the row was deleted
  clock += 61;
  assert.equal(await song(), null);
});

test('a setting that names a file which no longer ships is not answered', async (t) => {
  const warn = quiet(t);
  let clock = 1000;
  let value = '/audio/snowman.mp3'; // what an old DATA_DIR/settings.json still says
  const shipped = new Set([SONG]);
  const song = songReader(async () => value, { exists: (p) => shipped.has(p), freshMs: 60, now: () => clock });
  assert.equal(await song(), null, 'the route then answers CHRISTMAS_SONG');
  assert.equal(warn.mock.callCount(), 1);
  value = SONG;
  clock += 61;
  assert.equal(await song(), SONG);
  const broken = songReader(async () => SONG, { exists: () => { throw new Error('fs'); } });
  assert.equal(await broken(), null);
});

test('a database error gives the last known song, or none (then CHRISTMAS_SONG)', async (t) => {
  quiet(t);
  let clock = 1000;
  let fail = true;
  let reads = 0;
  const song = songReader(async () => { reads++; if (fail) throw new Error('down'); return SONG; }, { freshMs: 60, retryMs: 10, now: () => clock });
  assert.equal(await song(), null);
  assert.equal(await song(), null);
  assert.equal(reads, 1, 'does not ask a failing database on every request');
  fail = false;
  clock += 11;
  assert.equal(await song(), SONG);
  fail = true;
  clock += 61;
  assert.equal(await song(), SONG);
});

test('a slow database does not hold up the answer', async () => {
  let finish;
  const song = songReader(() => new Promise((r) => { finish = r; }), { waitMs: 20 });
  assert.equal(await song(), null);
  finish(SONG);
  await new Promise((r) => setImmediate(r));
  assert.equal(await song(), SONG);
});

test('the newest migration that sets christmas.song sets CHRISTMAS_SONG', () => {
  const dirs = fs.readdirSync(root('prisma/migrations'), { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => d.name).sort();
  const setting = dirs.filter((d) => read(`prisma/migrations/${d}/migration.sql`).includes("'christmas.song'"));
  assert.ok(setting.length, 'some migration sets christmas.song');
  const newest = setting[setting.length - 1];
  const sql = read(`prisma/migrations/${newest}/migration.sql`);
  const paths = [...sql.matchAll(/'(\/audio\/[^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(paths, [CHRISTMAS_SONG], `${newest} sets ${paths.join(', ')}`);
  assert.equal(cleanSong(CHRISTMAS_SONG), CHRISTMAS_SONG);
});

test('every /audio/*.mp3 the code names ships, and the manifest lists only shipped files', () => {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(root(dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (/\.(m?js|html)$/.test(e.name)) files.push(p);
    }
  };
  for (const dir of ['public/js', 'public/dev', 'server', 'app']) walk(dir);
  const named = new Map();
  for (const f of files) {
    for (const m of read(f).matchAll(/['"`](\/audio\/[\w.-]+\.mp3)['"`]/g)) if (!named.has(m[1])) named.set(m[1], f);
  }
  assert.ok(named.has(CHRISTMAS_SONG), 'the code names the Christmas song');
  for (const [p, f] of named) {
    if (p === CHRISTMAS_SONG) continue; // dropped in by hand: its own test below
    assert.ok(fs.existsSync(root(`public${p}`)), `${f} names ${p}, which is not in public/audio`);
  }
  const manifest = JSON.parse(read('public/audio/manifest.json'));
  for (const [key, entry] of Object.entries(manifest)) {
    assert.ok(fs.existsSync(root(`public/audio/${entry.file}`)), `manifest.json "${key}" lists ${entry.file}, which is not in public/audio`);
  }
});

test('public/audio/christmas-main.mp3 ships (fails until the Mixkit track is dropped in)', () => {
  assert.ok(fs.existsSync(root(`public${CHRISTMAS_SONG}`)),
    `public${CHRISTMAS_SONG} is missing. This is expected until the Christmas track is added: download one track `
    + 'from https://mixkit.co/free-stock-music/tag/christmas/, save it as public/audio/christmas-main.mp3 and run '
    + '`npm run music:christmas` (README, "Music and video"). Until then the Christmas film plays without music.');
});
