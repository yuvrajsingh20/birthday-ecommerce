/**
 * The title and artist of a YouTube video, so a buyer who pastes a link sees which song it is. YouTube's
 * oEmbed address tells them without a key. A recap works without them, so when YouTube can't tell (a
 * private or deleted video, a slow or odd answer) both are '' and nothing fails.
 */
import { config } from './config.js';

const OEMBED = 'https://www.youtube.com/oembed';
const TIMEOUT_MS = 3000;
const MAX_BYTES = 32 * 1024; // a real answer is about 1 KB
const KEEP_MS = 24 * 3600 * 1000;
const KEEP_FAILED_MS = 60 * 1000;
const MAX_ENTRIES = 500;

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** One line of text without control characters, short enough for a gift's song fields (validate.js counts the same way). */
function clean(value, suffix = '') {
  let s = typeof value === 'string' ? value.normalize('NFC').replace(/[\p{Cc}\s]+/gu, ' ').trim() : '';
  if (suffix && s.endsWith(suffix)) s = s.slice(0, -suffix.length);
  return [...letters.segment(s)].slice(0, config.limits.songMax).map((g) => g.segment).join('').trim();
}

/** The body as text. Reading stops with an error once it is larger than any real answer. */
async function readCapped(res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('answer too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function ask(fetchImpl, watchUrl, timeoutMs) {
  try {
    const res = await fetchImpl(`${OEMBED}?url=${encodeURIComponent(watchUrl)}&format=json`, { redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    const body = await readCapped(res);
    const data = res.ok ? JSON.parse(body) : {};
    const title = clean(data.title);
    // YouTube's own channel for an artist is called "<artist> - Topic".
    if (title) return { title, artist: clean(data.author_name, ' - Topic') };
  } catch { /* YouTube can't tell */ }
  return { title: '', artist: '' };
}

/**
 * A function (watchUrl) => Promise<{ title, artist }> that never rejects and remembers its answers: a day,
 * or a minute when YouTube couldn't tell. Only give it what youtubeWatchUrl() returned. `fetchImpl` is
 * passed in so that tests never touch the network.
 */
export function songLookup(fetchImpl, { now = Date.now, timeoutMs = TIMEOUT_MS } = {}) {
  const cache = new Map(); // watch URL -> { until, answer }
  return function songMeta(watchUrl) {
    const hit = cache.get(watchUrl);
    if (hit && now() < hit.until) return hit.answer;
    // Kept from the start, so that two requests at once ask YouTube once.
    const entry = { until: now() + KEEP_FAILED_MS };
    entry.answer = ask(fetchImpl, watchUrl, timeoutMs).then((meta) => {
      if (meta.title) entry.until = now() + KEEP_MS;
      return meta;
    });
    cache.delete(watchUrl); // a renewed answer counts as the newest
    cache.set(watchUrl, entry);
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
    return entry.answer;
  };
}
