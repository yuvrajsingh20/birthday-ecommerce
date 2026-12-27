/**
 * The title and artist behind a pasted YouTube link (server/song-meta.js): what YouTube is asked, how its
 * answer is cleaned, how long it is kept, and that no answer at all is never an error. A fake fetch plays
 * YouTube, so nothing leaves the machine.
 * node --test tests/unit/song-meta.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songLookup } from '../../server/song-meta.js';
import { config } from '../../server/config.js';
import { youtubeWatchUrl } from '../../server/youtube.js';

const WATCH = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
const NOTHING = { title: '', artist: '' };
const MAX = config.limits.songMax;
const MINUTE = 60_000;
const DAY = 24 * 3600 * 1000;
const video = (n) => `https://www.youtube.com/watch?v=${String(n).padStart(11, '0')}`;
const answer = (data, status = 200) => new Response(typeof data === 'string' ? data : JSON.stringify(data), { status });
/** What the lookup makes of one answer from YouTube. */
const read = (data, status) => songLookup(async () => answer(data, status))(WATCH);

test('YouTube is asked about the watch URL, with a time limit and without following redirects', async () => {
  const asked = [];
  const meta = songLookup(async (url, init) => { asked.push([new URL(url), init]); return answer({ title: 'Big Buck Bunny', author_name: 'Blender', html: '<iframe></iframe>' }); });
  assert.deepEqual(await meta(youtubeWatchUrl('https://youtu.be/aqz-KE-bpKQ?si=abc')), { title: 'Big Buck Bunny', artist: 'Blender' });
  const [[url, init]] = asked;
  assert.equal(`${url.origin}${url.pathname}`, 'https://www.youtube.com/oembed');
  assert.deepEqual(Object.fromEntries(url.searchParams), { url: WATCH, format: 'json' });
  assert.equal(init.redirect, 'error');
  assert.ok(init.signal instanceof AbortSignal);
});

test('the answer is one line of plain text that fits a gift, without the "- Topic" of an artist\'s own channel', async () => {
  assert.deepEqual(await read({ title: ' Blue\u0000\u0007 \n\t(Official\u0085Video) ', author_name: 'yung kai - Topic' }), { title: 'Blue (Official Video)', artist: 'yung kai' });
  assert.deepEqual(await read({ title: '<b>Blue</b>', author_name: 'Topic' }), { title: '<b>Blue</b>', artist: 'Topic' }, 'text, not HTML: the page shows it with textContent');

  // Characters are counted as people see them, like the server's own limit (server/validate.js).
  const family = '👨‍👩‍👧‍👦';
  const long = await read({ title: family.repeat(MAX + 5), author_name: `${'é'.repeat(MAX + 5)} - Topic` });
  assert.equal(long.title, family.repeat(MAX), 'no emoji is cut in half');
  assert.equal(long.artist, 'é'.repeat(MAX));
  assert.equal((await read({ title: `${'a'.repeat(MAX - 1)} b`, author_name: '' })).title, 'a'.repeat(MAX - 1), 'no space is left at the cut');
});

test('when YouTube can\'t tell, both are empty and nothing throws', async () => {
  assert.deepEqual(await read('Unauthorized', 401), NOTHING, 'a private video');
  assert.deepEqual(await read('Not Found', 404), NOTHING, 'a deleted video');
  assert.deepEqual(await read({ title: 'An error page with a title' }, 500), NOTHING);
  for (const odd of ['<html>', '', 'null', '[]', '"text"', {}, { title: 5, author_name: 'x' }, { title: '\u0000', author_name: 'x' }]) assert.deepEqual(await read(odd), NOTHING, JSON.stringify(odd));
  assert.deepEqual(await read({ title: 'Blue', author_name: { a: 1 } }), { title: 'Blue', artist: '' });
  assert.deepEqual(await songLookup(async () => { throw new TypeError('fetch failed'); })(WATCH), NOTHING, 'offline, or a redirect');
  assert.deepEqual(await songLookup(async () => new Response(null, { status: 204 }))(WATCH), NOTHING);
});

test('a slow answer is given up, also when only its body is slow', async () => {
  const aborted = (signal) => new Promise((resolve, reject) => {
    const awake = setInterval(() => {}, 1000); // the time limit alone doesn't keep the test running
    signal.addEventListener('abort', () => { clearInterval(awake); reject(signal.reason); });
  });
  assert.deepEqual(await songLookup((url, { signal }) => aborted(signal), { timeoutMs: 20 })(WATCH), NOTHING);
  const slowBody = (signal) => new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode('{"title":"Blue"')), pull: () => aborted(signal) }, { highWaterMark: 0 });
  assert.deepEqual(await songLookup(async (url, { signal }) => new Response(slowBody(signal)), { timeoutMs: 20 })(WATCH), NOTHING);
});

test('a huge answer is not read to its end', async () => {
  let sent = 0;
  let stopped = false;
  const endless = () => new ReadableStream({ pull(c) { sent += 1024; c.enqueue(new Uint8Array(1024).fill(32)); }, cancel() { stopped = true; } });
  assert.deepEqual(await songLookup(async () => new Response(endless()))(WATCH), NOTHING);
  assert.ok(stopped, 'the download is stopped');
  assert.ok(sent <= 64 * 1024, `${sent} bytes were read`);
});

test('an answer is kept for a day, no answer for a minute', async () => {
  let clock = 1000;
  let asked = 0;
  let status = 503;
  const meta = songLookup(async () => { asked++; return answer({ title: 'Blue', author_name: 'yung kai' }, status); }, { now: () => clock });
  assert.deepEqual(await meta(WATCH), NOTHING);
  status = 200;
  clock += MINUTE - 1;
  assert.deepEqual(await meta(WATCH), NOTHING, 'YouTube is left alone for a minute');
  assert.equal(asked, 1);
  clock += 1;
  assert.deepEqual(await meta(WATCH), { title: 'Blue', artist: 'yung kai' });
  clock += DAY - 1;
  assert.deepEqual(await meta(WATCH), { title: 'Blue', artist: 'yung kai' });
  assert.equal(asked, 2);
  clock += 1;
  await meta(WATCH);
  assert.equal(asked, 3, 'asked again after a day');
});

test('two requests at once ask YouTube once, and only the last 500 videos are remembered', async () => {
  const asked = [];
  const meta = songLookup(async (url) => { asked.push(new URL(url).searchParams.get('url')); return answer({ title: 'Blue' }); });
  await Promise.all([meta(video(1)), meta(video(1)), meta(video(1))]);
  assert.deepEqual(asked, [video(1)]);
  for (let n = 2; n <= 500; n++) await meta(video(n));
  await meta(video(1));
  assert.equal(asked.length, 500, 'all 500 are remembered');
  await meta(video(501));
  await meta(video(2));
  assert.equal(asked.length, 501, 'the others stay');
  await meta(video(1));
  assert.equal(asked.length, 502, 'the oldest made room for the newest');
});
