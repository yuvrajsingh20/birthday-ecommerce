/**
 * The files of the wedding invitation (public/js/cards/wedding/files), without a browser: the MP4 writer, read back by a
 * small reader of the test's own; the reader for the music (.aac); the pictures out of a recorded MP4; the colours of the
 * video; the name of a file and the way it gets to the buyer.
 * node --test tests/unit/wedding-video.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readAdts } from '../../public/js/cards/wedding/files/aac.js';
import { readFragments } from '../../public/js/cards/wedding/files/fragments.js';
import { muxMp4 } from '../../public/js/cards/wedding/files/mp4.js';
import { fileName, canSave, canShare, saveFile, shareFile } from '../../public/js/cards/wedding/files/save.js';
import { toYuv } from '../../public/js/cards/wedding/files/yuv.js';

const join = (...parts) => Uint8Array.from(parts.flatMap((part) => [...part]));
const text = (s) => new Uint8Array(Buffer.from(s, 'latin1'));
/** Bytes that tell which sample they are of. */
const some = (n, seed) => Uint8Array.from({ length: n }, (_, i) => (seed * 31 + i * 7) & 255);

/* ------------------------------------------------------------------ a small MP4 reader */
const LISTS = new Set(['moov', 'trak', 'edts', 'mdia', 'minf', 'dinf', 'stbl']);

/** Every box between two places. It fails if one is longer than what it lies in, or if anything is left over. */
function boxes(bytes, from = 0, to = bytes.length) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  let at = from;
  while (at < to) {
    const size = view.getUint32(at);
    const type = Buffer.from(bytes.subarray(at + 4, at + 8)).toString('latin1');
    assert.ok(size >= 8 && at + size <= to, `${type} is ${size} bytes long at ${at}, and there are ${to - at}`);
    out.push({ type, at, size, body: at + 8, end: at + size, inside: LISTS.has(type) ? boxes(bytes, at + 8, at + size) : [] });
    at += size;
  }
  return out;
}
const find = (list, way) => way.split('/').reduce((box, type) => (box.inside || box).find((b) => b.type === type) || { inside: [] }, list);

/** One track as a player sees it: its times, and every sample with its bytes. */
function readTrack(bytes, trak) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const get = (way) => find(trak, way);
  const u32 = (box, i) => view.getUint32(box.body + i * 4);
  const list = (way, wide) => {
    const box = get(`mdia/minf/stbl/${way}`);
    if (!box.body) return null;
    return Array.from({ length: u32(box, 1) }, (_, i) => Array.from({ length: wide }, (__, k) => u32(box, 2 + i * wide + k)));
  };
  const spread = (runs) => runs.flatMap(([n, value]) => Array(n).fill(value));
  const mdhd = get('mdia/mdhd');
  const [scale, length] = [u32(mdhd, 3), u32(mdhd, 4)];
  const elst = get('edts/elst');
  const skip = elst.body ? u32(elst, 3) : 0;
  const stsz = get('mdia/minf/stbl/stsz');
  const sizes = Array.from({ length: u32(stsz, 2) }, (_, i) => u32(stsz, 3 + i));
  const lasting = spread(list('stts', 2));
  const later = spread(list('ctts', 2) || [[sizes.length, 0]]);
  const keys = list('stss', 1);
  const starts = list('stco', 1).flat();
  const rule = list('stsc', 3); // [first piece, samples in each, 1]
  const samples = [];
  let time = 0;
  starts.forEach((start, piece) => {
    let at = start;
    const [, count] = rule.findLast(([first]) => first <= piece + 1);
    for (let k = 0; k < count; k += 1) {
      const i = samples.length;
      samples.push({ at, size: sizes[i], piece, data: bytes.slice(at, at + sizes[i]), time: time / scale, shown: (time + later[i] - skip) / scale, key: !keys || keys.some(([n]) => n === i + 1) });
      at += sizes[i];
      time += lasting[i];
    }
  });
  assert.deepEqual([samples.length, lasting.length, later.length], [sizes.length, sizes.length, sizes.length], 'the tables are about the same samples');
  const hdlr = get('mdia/hdlr');
  return {
    kind: Buffer.from(bytes.subarray(hdlr.body + 8, hdlr.body + 12)).toString(),
    scale, length, sum: time, skip, samples, pieces: starts.length,
    plays: (elst.body ? u32(elst, 2) : u32(get('tkhd'), 5)) / 1000,
    tkhd: u32(get('tkhd'), 5) / 1000,
    stsd: bytes.subarray(get('mdia/minf/stbl/stsd').body + 8, get('mdia/minf/stbl/stsd').end),
    tables: get('mdia/minf/stbl').inside.map(({ type }) => type),
  };
}

function read(parts) {
  const bytes = join(...parts);
  const top = boxes(bytes);
  const moov = find(top, 'moov');
  return { bytes, top, tracks: moov.inside.filter(({ type }) => type === 'trak').map((trak) => readTrack(bytes, trak)), seconds: new DataView(bytes.buffer).getUint32(find(moov, 'mvhd').body + 16) / 1000 };
}

/* ------------------------------------------------------------------ made-up samples */
const AVCC = Uint8Array.of(1, 100, 0, 31, 255, 225, 0, 4, 103, 100, 0, 31, 1, 0, 3, 104, 238, 60);
const pictures = (seconds, fps = 30) => Array.from({ length: seconds * fps }, (_, i) => ({ data: some(i % 60 ? 40 + (i * 13) % 90 : 700, i), at: i / fps, key: i % 60 === 0 }));
const sound = (n) => ({ rate: 44100, channels: 2, config: Uint8Array.of(0x12, 0x10), frames: Array.from({ length: n }, (_, i) => some(100 + (i * 11) % 60, i + 9000)) });
const film = (seconds, more = {}) => ({ width: 720, height: 1280, seconds, avcC: AVCC, samples: pictures(seconds), colour: [1, 13, 1], ...more });

/* ------------------------------------------------------------------ the MP4 */
test('the index comes before the data, and every box is as long as what is in it', () => {
  const { bytes, top } = read(muxMp4({ video: film(5), sound: sound(230) }));
  assert.deepEqual(top.map(({ type }) => type), ['ftyp', 'moov', 'mdat']);
  assert.equal(top.at(-1).end, bytes.length);
  assert.deepEqual(find(top, 'moov').inside.map(({ type }) => type), ['mvhd', 'trak', 'trak']);
});

test('every sample is found again, byte for byte, and no byte of the data belongs to nobody', () => {
  const video = film(5);
  const music = sound(217);
  const { top, tracks: [picture, tone] } = read(muxMp4({ video, sound: music }));
  assert.deepEqual([picture.kind, tone.kind], ['vide', 'soun']);
  assert.deepEqual(picture.samples.map(({ data }) => data), video.samples.map(({ data }) => data));
  assert.deepEqual(tone.samples.map(({ data }) => data), music.frames);
  let at = top[2].body;
  for (const sample of [...picture.samples, ...tone.samples].sort((a, b) => a.at - b.at)) {
    assert.equal(sample.at, at);
    at += sample.size;
  }
  assert.equal(at, top[2].end);
});

test('times, key frames and lengths', () => {
  const { seconds, tracks: [picture, tone] } = read(muxMp4({ video: film(6), sound: sound(260) }));
  picture.samples.forEach(({ shown }, i) => assert.ok(Math.abs(shown - i / 30) < 1e-9, `picture ${i} is shown at ${shown}`));
  assert.deepEqual(picture.samples.flatMap(({ key }, i) => (key ? [i] : [])), [0, 60, 120]);
  assert.deepEqual([picture.scale, picture.length, picture.sum, picture.skip], [90000, 540000, 540000, 0]);
  assert.deepEqual([tone.scale, tone.length, tone.sum, tone.skip], [44100, 260 * 1024, 260 * 1024, 1024], 'the encoder\'s silence in front is left out');
  assert.ok(!picture.tables.includes('ctts') && tone.tables.includes('sgpd') && tone.tables.includes('sbgp'));
  assert.deepEqual([seconds, picture.plays, picture.tkhd, tone.plays, tone.tkhd], [6, 6, 6, 6, 6]);
});

test('sound that is too long ends with the pictures, and sound that is too short ends earlier', () => {
  const long = read(muxMp4({ video: film(4), sound: sound(400) }));
  assert.equal(long.tracks[1].samples.length, Math.ceil((4 * 44100 + 1024) / 1024));
  assert.deepEqual([long.seconds, long.tracks[1].plays], [4, 4]);
  const short = read(muxMp4({ video: film(4), sound: sound(87) }));
  assert.equal(short.seconds, 4);
  assert.ok(Math.abs(short.tracks[1].plays - (86 * 1024) / 44100) < 0.001);
});

test('pictures and sound lie next to each other, half a second at a time', () => {
  const { tracks: [picture, tone] } = read(muxMp4({ video: film(8), sound: sound(346) }));
  assert.deepEqual([picture.pieces, tone.pieces], [16, 17]);
  const order = [...picture.samples.map((s) => ({ ...s, kind: 'p' })), ...tone.samples.map((s) => ({ ...s, kind: 's' }))].sort((a, b) => a.at - b.at);
  const now = { p: 0, s: 0 };
  for (const { kind, time } of order) {
    now[kind] = time;
    assert.ok(Math.abs(now.p - now.s) < 0.55, `pictures are at ${now.p} s where the sound is at ${now.s} s`);
  }
});

test('pictures that come out of order are shown in order', () => {
  const shown = pictures(2);
  const samples = [shown[0]]; // then 3, 1, 2, 6, 4, 5 …, as an encoder with B-frames gives them
  for (let i = 1; i < 60; i += 3) samples.push(...[i + 2, i, i + 1].filter((n) => n < 60).map((n) => shown[n]));
  const { seconds, tracks: [picture] } = read(muxMp4({ video: film(2, { samples }) }));
  assert.ok(picture.tables.includes('ctts') && picture.skip > 0);
  picture.samples.forEach((sample, i) => {
    assert.ok(Math.abs(sample.shown - samples[i].at) < 1e-9);
    assert.deepEqual(sample.data, samples[i].data);
  });
  assert.deepEqual([seconds, picture.plays], [2, 2]);
});

test('two pictures at the same time, as a recorder may give them, follow each other', () => {
  const samples = pictures(1);
  samples[5].at = samples[4].at;
  const { tracks: [picture] } = read(muxMp4({ video: film(1, { samples }) }));
  assert.ok(!picture.tables.includes('ctts') && picture.skip === 0);
  picture.samples.forEach(({ shown }, i, all) => assert.ok(i === 0 || shown > all[i - 1].shown, `picture ${i}`));
  assert.equal(picture.sum, 90000);
});

test('what the file says about its streams', () => {
  const has = (track, bytes) => Buffer.from(track.stsd).includes(Buffer.from(bytes));
  const { tracks: [picture, tone] } = read(muxMp4({ video: film(2), sound: sound(90) }));
  assert.ok(has(picture, join(text('avcC'), AVCC)), 'the encoder\'s own words');
  assert.ok(has(picture, join(text('colrnclx'), [0, 1, 0, 13, 0, 1, 0])), 'BT.709, limited range');
  assert.ok(has(picture, [720 >> 8, 720 & 255, 1280 >> 8, 1280 & 255]));
  assert.ok(has(tone, [5, 2, 0x12, 0x10]), 'the AudioSpecificConfig');
  const plain = read(muxMp4({ video: film(2, { colour: undefined }) }));
  assert.ok(plain.tracks.length === 1 && !has(plain.tracks[0], text('colr')), 'no sound, nothing about colours');
});

/* ------------------------------------------------------------------ the music */
const music = (seconds) => new Uint8Array(fs.readFileSync(new URL(`../../public/audio/cards/wedding-${seconds}.aac`, import.meta.url)));
/** A frame of AAC-LC, 44.1 kHz, stereo, with its header. */
function adts(data, checksum = false) {
  const size = data.length + (checksum ? 9 : 7);
  return join([0xff, checksum ? 0xf0 : 0xf1, 0x50, 0x80 | size >> 11, size >> 3 & 255, (size & 7) << 5 | 31, 0xfc, ...(checksum ? [1, 2] : [])], data);
}

test('there is a track for every length of the video, and nothing in it is lost', () => {
  for (const seconds of [32, 40, 48, 56]) {
    const bytes = music(seconds);
    const { rate, channels, config, frames } = readAdts(bytes);
    assert.deepEqual([rate, channels, [...config]], [44100, 2, [0x12, 0x10]]);
    assert.ok(Math.abs((frames.length * 1024) / rate - seconds) < 0.1, `${frames.length} frames for ${seconds} s`);
    assert.ok(frames.reduce((n, frame) => n + frame.length + 7, 0) > bytes.length * 0.999);
  }
});

test('a damaged track gives what is left of it', () => {
  const bytes = music(32);
  const { frames } = readAdts(bytes);
  const whole = frames.map((frame) => Buffer.from(frame).toString('latin1'));
  const read = (damaged) => readAdts(damaged).frames.map((frame) => Buffer.from(frame).toString('latin1'));
  const middle = frames[600].byteOffset;
  assert.deepEqual(read(bytes.subarray(0, middle + 40)), whole.slice(0, 600), 'cut off in the middle of a frame');
  const hole = bytes.slice();
  hole.fill(0, middle, middle + 1000);
  const lost = join(bytes.subarray(0, middle + 9), bytes.subarray(middle + 700));
  for (const damaged of [hole, lost]) {
    const left = read(damaged);
    assert.ok(left.length < whole.length && left.length > whole.length - 12, `${left.length} of ${whole.length}`);
    assert.deepEqual([left.slice(0, 600), left.slice(-700)], [whole.slice(0, 600), whole.slice(-700)]);
  }
  assert.deepEqual(read(join(text('ID3\x04'), [0xff, 0xf1, 0x50, 0x80, 1, 0x3f, 0xfc], some(99, 5), bytes)), whole, 'something else in front');
});

test('a checksum in the header is not sound, and a page or an empty file is no music', () => {
  const data = [some(200, 1), some(150, 2), some(10, 3)];
  assert.deepEqual(readAdts(join(...data.map((d) => adts(d, true)))).frames, data);
  assert.deepEqual(readAdts(join(...data.map((d) => adts(d)))).frames, data);
  const stranger = adts(some(60, 4));
  stranger[2] = 0x4c; // 48 kHz all of a sudden
  assert.deepEqual(readAdts(join(adts(data[0]), stranger, adts(data[1]))).frames, data.slice(0, 2));
  for (const other of [text('<!doctype html><title>Log in</title>'), new Uint8Array(0), some(5000, 8), new Uint8Array(4000).fill(255)]) assert.equal(readAdts(other), null);
});

/* ------------------------------------------------------------------ a recorded film */
const u32 = (...n) => Uint8Array.from(n.flatMap((x) => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]));
const box = (type, ...parts) => { const body = join(...parts); return join(u32(body.length + 8), text(type), body); };

/** A fragment as browsers record them: ten pictures from `time` on, the first one a key frame, and some sound. */
function fragment(time, data) {
  const tone = some(77, 3);
  const at = (from) => box('moof', box('mfhd', u32(0, 1)),
    box('traf', box('tfhd', u32(0x20000, 2)), box('trun', u32(0x201, 1, from, tone.length))),
    box('traf', box('tfhd', u32(0x20028, 1, 3000, 0x10000)), box('tfdt', u32(0, time)), box('trun', u32(0x205, data.length, from + tone.length, 0, ...data.map((d) => d.length)))));
  return join(at(at(0).length + 8), box('mdat', tone, ...data));
}

test('the pictures of a recorded film are taken out of its fragments', () => {
  const start = join(...muxMp4({ video: film(1), sound: sound(44) }).slice(0, 2)); // ftyp and moov: only the tracks count
  const data = Array.from({ length: 30 }, (_, i) => some(50 + i, i));
  const { avcC, samples } = readFragments(join(start, ...[0, 1, 2].map((k) => fragment(9000 + k * 30000, data.slice(k * 10, k * 10 + 10)))));
  assert.deepEqual([...avcC], [...AVCC]);
  assert.deepEqual(samples.map((sample) => new Uint8Array(sample.data)), data);
  samples.forEach(({ at, key }, i) => assert.ok(Math.abs(at - i / 30) < 1e-9 && key === (i % 10 === 0), `picture ${i}: ${at} ${key}`));
  for (const other of [start, join(...muxMp4({ video: film(1) })), some(4000, 1), new Uint8Array(0)]) assert.equal(readFragments(other), null);
});

/* ------------------------------------------------------------------ colours */
test('colours become BT.709 in the limited range, whatever the order of their bytes', () => {
  const known = [[[255, 255, 255], [235, 128, 128]], [[0, 0, 0], [16, 128, 128]], [[255, 0, 0], [63, 102, 240]], [[0, 255, 0], [173, 42, 26]], [[0, 0, 255], [32, 240, 118]], [[138, 26, 52], [60, 128, 176]]];
  for (const blueFirst of [false, true]) {
    // one block of 2 x 2 pixels for each colour, side by side
    const row = known.flatMap(([rgb]) => { const [a, b, c] = blueFirst ? [...rgb].reverse() : rgb; return [a, b, c, 255, a, b, c, 255]; });
    const out = new Uint8Array(known.length * 6);
    toYuv(Uint8Array.from([...row, ...row]), known.length * 2, 2, out, blueFirst);
    const light = known.flatMap(([, [y]]) => [y, y]);
    assert.deepEqual([...out], [...light, ...light, ...known.map(([, [, u]]) => u), ...known.map(([, [, , v]]) => v)]);
  }
});

/* ------------------------------------------------------------------ the name, and the way to the buyer */
test('a file is called after the two of them, in letters every phone and app can read', () => {
  const names = [
    [['Aarav', 'Meera'], 'aarav-and-meera.mp4'],
    [['  José María', 'D\'Souza '], 'jose-maria-and-dsouza.mp4'],
    [['Anne-Marie', 'Zoë 🌸'], 'anne-marie-and-zoe.mp4'],
    [['../../etc', 'A/B\\C'], 'etc-and-a-b-c.mp4'],
    [['A'.repeat(30), '2 good'], `${'a'.repeat(30)}-and-2-good.mp4`],
    ...[['आरव', 'मीरा'], ['Aarav', 'मीरा'], ['Łucja', 'Sam'], ['😍', 'Sam'], ['', '']].map((pair) => [pair, 'our-invitation.mp4']),
  ];
  for (const [pair, name] of names) assert.equal(fileName(pair, 'mp4'), name);
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36';
/** Saves a file in a browser that calls itself `userAgent`; `sheet` is how its share sheet ends, null if there is none. */
async function save(t, userAgent, sheet) {
  const done = [];
  t.mock.method(globalThis, 'setTimeout', () => 0);
  const share = async ({ files: [file], text: words }) => { done.push(`sheet ${file.name} ${words || ''}`.trim()); if (sheet !== 'taken') throw new DOMException('', sheet); };
  const put = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, value });
  put('navigator', { userAgent, platform: '', maxTouchPoints: 5, ...(sheet && { share, canShare: ({ files }) => files.length > 0 }) });
  put('document', { body: { append() {} }, createElement: () => ({ setAttribute(key, value) { this[key] = value; }, click() { done.push(`download ${this.download}`); }, remove() {} }) });
  const blob = new Blob(['x'], { type: 'video/mp4' });
  const out = [canSave(), await saveFile(blob, 'a.mp4'), ...done.splice(0)];
  return [...out, canShare(blob, 'a.mp4') ? await shareFile(blob, 'a.mp4', 'Hi') : 'no sheet', ...done];
}

test('an iPhone saves through its share sheet, and the browser inside an app says when it can\'t save at all', async (t) => {
  assert.deepEqual(await save(t, ANDROID, 'taken'), [true, 'saved', 'download a.mp4', 'shared', 'sheet a.mp4 Hi']);
  assert.deepEqual(await save(t, `${ANDROID} Instagram 350.0`, null), [false, 'blocked', 'no sheet']);
  assert.deepEqual(await save(t, `${IPHONE} Version/17.5 Mobile/15E148 Safari/604.1`, 'taken'), [true, 'shared', 'sheet a.mp4', 'shared', 'sheet a.mp4']);
  assert.deepEqual(await save(t, `${IPHONE} Version/17.5 Mobile/15E148 Safari/604.1`, 'AbortError'), [true, 'cancelled', 'sheet a.mp4', 'cancelled', 'sheet a.mp4']);
  assert.deepEqual(await save(t, `${IPHONE} Version/17.5 Mobile/15E148 Safari/604.1`, 'NotAllowedError'), [true, 'saved', 'sheet a.mp4', 'download a.mp4', 'failed', 'sheet a.mp4']);
  assert.deepEqual(await save(t, `${IPHONE} Mobile/15E148 Instagram 340.0`, 'taken'), [true, 'shared', 'sheet a.mp4', 'shared', 'sheet a.mp4']);
  assert.deepEqual(await save(t, `${IPHONE} Mobile/15E148`, null), [false, 'blocked', 'no sheet']);
});
