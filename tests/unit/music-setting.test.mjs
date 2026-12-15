/**
 * The Christmas song comes from the database and can never hold up or break /api/config.
 * node --test tests/unit/music-setting.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanSong, songReader, SONG_KEY } from '../../server/music.js';

const SONG = '/audio/snowman.mp3';
const quiet = (t) => t.mock.method(console, 'warn', () => {});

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
  value = '/audio/jingle-bells.mp3';
  assert.equal(await song(), SONG);
  clock += 61;
  assert.equal(await song(), '/audio/jingle-bells.mp3');
  value = null; // the row was deleted
  clock += 61;
  assert.equal(await song(), null);
});

test('a database error gives the last known song, or the built-in one', async (t) => {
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

test('the song set by the migration is a file we ship', () => {
  const sql = fs.readFileSync(new URL('../../prisma/migrations/20261215120000_settings/migration.sql', import.meta.url), 'utf8');
  const [, path] = /'christmas\.song', '([^']+)'/.exec(sql);
  assert.equal(cleanSong(path), path);
  assert.ok(fs.existsSync(new URL(`../../public${path}`, import.meta.url)));
});

test('the Snowman migration points at the shipped carol', () => {
  const sql = fs.readFileSync(new URL('../../prisma/migrations/20261216004500_christmas_snowman/migration.sql', import.meta.url), 'utf8');
  assert.match(sql, /\/audio\/snowman\.mp3/);
  assert.ok(fs.existsSync(new URL('../../public/audio/snowman.mp3', import.meta.url)));
});
