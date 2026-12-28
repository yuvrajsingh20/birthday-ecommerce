/**
 * The music of the four cards: what kit/music.js promises, the files in public/audio/cards and the notes in
 * scripts/card-music.mjs belong together. The files are read frame by frame, nothing is decoded or rendered.
 * node --test tests/unit/card-music.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOOPS, VIDEOS, SCORES, check } from '../../scripts/card-music.mjs';

// kit/music.js stands on core/audio.js, which wants a page around it.
globalThis.window = globalThis;
globalThis.document = { hidden: false, addEventListener() {} };
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { CARD_MUSIC, WEDDING_TRACKS } = await import('../../public/js/cards/kit/music.js');

const RATE = 44100;
const fileOf = (address) => new URL(`../../public${address}`, import.meta.url);

/** The frames of an MP3 (128 kbit/s, 44.1 kHz, stereo) and what LAME noted in front: samples to cut off at both ends. */
function readMp3(bytes) {
  const tag = bytes.toString('latin1', 0, 3) === 'ID3' ? 10 + bytes.subarray(6, 10).reduce((n, b) => n * 128 + b, 0) : 0;
  let [at, frames] = [tag, 0];
  while (at < bytes.length) {
    const head = bytes.readUInt32BE(at);
    assert.equal((head & 0xfffefc00) >>> 0, 0xfffa9000, `MPEG 1 layer 3, 128 kbit/s, 44.1 kHz at byte ${at}`);
    assert.notEqual((head >> 6) & 3, 3, 'two channels');
    at += 417 + ((head >> 9) & 1);
    frames += 1;
  }
  assert.equal(at, bytes.length, 'the last frame is whole');
  const info = tag + 36;
  assert.equal(bytes.toString('latin1', info, info + 4), 'Info', 'without this header a browser leaves a gap');
  assert.equal(bytes.readUInt32BE(info + 8), frames - 1, 'the header knows the number of frames');
  const cuts = bytes.readUIntBE(info + 141, 3);
  return { samples: (frames - 1) * 1152, before: cuts >> 12, behind: cuts & 4095 };
}

/** Every frame of an ADTS file: { head, size }. Anything between two frames, or half a frame at the end, is an error. */
function readAdts(bytes) {
  const frames = [];
  for (let at = 0; at < bytes.length;) {
    assert.ok(bytes[at] === 0xff && (bytes[at + 1] & 0xf6) === 0xf0, `a frame begins at byte ${at}`);
    const size = ((bytes[at + 3] & 3) << 11) | (bytes[at + 4] << 3) | (bytes[at + 5] >> 5);
    frames.push({ head: [bytes[at + 1], bytes[at + 2], bytes[at + 3] & 0xfc, bytes[at + 6] & 3].join(), size });
    at += size;
    assert.ok(size > 7 && at <= bytes.length, 'the frame is whole');
  }
  return frames;
}

test('every card has a loop of its own, as long as kit/music.js says, to the sample', () => {
  assert.deepEqual(Object.keys(CARD_MUSIC).sort(), Object.keys(LOOPS).sort());
  for (const [id, { url, loopSeconds }] of Object.entries(CARD_MUSIC)) {
    assert.equal(url, `/audio/cards/${id}.mp3`);
    assert.equal(loopSeconds, LOOPS[id], `${id}: the script and the kit agree`);
    assert.ok(loopSeconds >= 60 && loopSeconds <= 90, `${id}: ${loopSeconds} s`);
    for (const rate of [RATE, 48000]) assert.ok(Math.abs(loopSeconds * rate - Math.round(loopSeconds * rate)) < 1e-6, `${id}: whole samples at ${rate} Hz`);
    const bytes = fs.readFileSync(fileOf(url));
    assert.ok(bytes.length <= 1.3e6, `${id}: ${bytes.length} bytes`);
    const { samples, before, behind } = readMp3(bytes);
    assert.equal(samples - before - behind, Math.round(loopSeconds * RATE), `${id}: what is left after the cuts is the loop`);
    assert.equal((before + 529) % 1152, 0, `${id}: it begins with a frame, or Safari gets its first 10 ms wrong`);
    // A decoder that ignores the header: core/audio.js notices 20 to 100 ms too many and begins later.
    const extra = samples / RATE - loopSeconds;
    assert.ok(extra > 0.02 && extra < 0.1, `${id}: ${extra} s more than the loop`);
  }
});

test('the video has a track for each of its lengths: AAC-LC, 44.1 kHz, stereo, one format, no gaps', () => {
  assert.deepEqual(Object.keys(WEDDING_TRACKS).map(Number), [...VIDEOS]);
  for (const [seconds, url] of Object.entries(WEDDING_TRACKS)) {
    assert.equal(url, `/audio/cards/wedding-${seconds}.aac`);
    const bytes = fs.readFileSync(fileOf(url));
    assert.notEqual(bytes.toString('latin1', 0, 3), 'ID3', `${url}: no tag in front`);
    const frames = readAdts(bytes);
    // MPEG-4 without check sum; AAC-LC, 44.1 kHz; two channels; one block a frame
    assert.deepEqual([...new Set(frames.map(({ head }) => head))], [[0xf1, 0x50, 0x80, 0].join()], `${url}: one format through the whole file`);
    const long = frames.length * 1024 / RATE;
    assert.ok(Math.abs(long - seconds) <= 0.06, `${url}: ${long} s`);
    const kbits = bytes.length * 8 / long / 1000;
    assert.ok(kbits >= 96 && kbits <= 128, `${url}: ${kbits} kbit/s`);
  }
});

test('nothing lies in public/audio/cards that nobody plays', () => {
  const played = [...Object.values(CARD_MUSIC).map(({ url }) => url), ...Object.values(WEDDING_TRACKS)].map((url) => url.split('/').pop());
  assert.deepEqual(fs.readdirSync(fileOf('/audio/cards')).sort(), played.sort());
});

test('the notes: full bars, and on every strong beat a note of the chord', () => {
  assert.deepEqual(Object.keys(SCORES).sort(), [...Object.keys(LOOPS), ...VIDEOS.map((seconds) => `wedding-${seconds}`)].sort());
  for (const [name, score] of Object.entries(SCORES)) assert.deepEqual(check(score), [], name);
});

test('a wrong note is noticed', () => {
  const { lines, ...score } = SCORES.apology;
  const wrong = lines.ask.map((note) => (note.at === 8 ? { ...note, step: 'b2\'' } : note));
  assert.match(check({ ...score, lines: { ask: wrong } }).join(), /beat 8: b2' over F69/);
  assert.match(check({ ...SCORES.series, beats: 111 }).join(), /112 beats, not 111/);
});

test('the wedding keeps to its five notes, the grace notes too', () => {
  for (const [name, { lines }] of Object.entries(SCORES).filter(([key]) => key.startsWith('wedding'))) {
    const steps = Object.values(lines).flat().flatMap(({ step, grace }) => [step, ...grace]);
    assert.deepEqual([...new Set(steps.map((step) => step.replace(/[',]/g, '')))].sort(), ['1', '2', '3', '5', '7'], name);
  }
});
