/**
 * A small MP4 writer for the invitation's video: one track of pictures (H.264), one of sound (AAC), all in memory and
 * without the DOM. The index (moov) stands before the data (mdat), so a file plays while it is still loading, and the
 * two tracks lie next to each other in pieces of half a second.
 *
 *   muxMp4({ video, sound, made }) gives the file as a row of Uint8Arrays, ready for new Blob(parts)
 *     video  { width, height, seconds, avcC, samples: [{ data, at, key }], colour }
 *              avcC      what the encoder says about its stream (decoderConfig.description)
 *              samples   in the order they came out of the encoder. data: length-prefixed ('avc'), at: when it is shown,
 *                        in seconds from 0 on, key: it can be shown without the ones before it
 *              colour    [primaries, transfer, matrix] in the numbers of H.273, for pictures in the limited range (16 to
 *                        235). Without it the file says nothing about colours, and only the stream itself does
 *     sound  { rate, channels, config, frames: [Uint8Array] } from aac.js, or null. It ends with the pictures at the latest
 *     made   a Date, by which galleries sort. Default: now
 */
import { FRAME_SAMPLES } from './aac.js';

const PICTURE_SCALE = 90000; // ticks a second: a thirtieth of one is a whole number
/**
 * An AAC encoder puts a frame of silence in front of the sound: an edit list leaves it out. Apple's players believe the
 * list only if the file also says that each frame needs the one before it ("roll", -1); otherwise they cut away two.
 */
const LEAD = FRAME_SAMPLES;
const MOVIE_SCALE = 1000;
const PIECES_A_SECOND = 2;
/** MP4 counts its seconds from 1904. */
const SINCE_1904 = 2082844800;

/* ---------------------------------------------------------------- bytes and boxes */
const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u8 = (...n) => Uint8Array.from(n);
const u16 = (...n) => Uint8Array.from(n.flatMap((x) => [x >>> 8 & 255, x & 255]));
const u32 = (...n) => Uint8Array.from(n.flatMap((x) => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]));
const nothing = (n) => new Uint8Array(n);
const lengthOf = (parts) => parts.reduce((n, part) => n + part.length, 0);

function join(parts) {
  const out = new Uint8Array(lengthOf(parts));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
const box = (type, ...parts) => join([u32(lengthOf(parts) + 8), text(type), ...parts]);
/** A box that begins with a version (nearly always 0) and flags, in one number. */
const full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000); // as it is: not turned, not scaled

/* ---------------------------------------------------------------- the two tracks */
/** Neighbours with the same value, together: [[how many, value], …]. */
function runs(values) {
  const out = [];
  for (const value of values) {
    const last = out[out.length - 1];
    if (last && last[1] === value) last[0] += 1; else out.push([1, value]);
  }
  return out;
}

/** The samples that begin in the same half second lie together. begins(i): when sample i does, in seconds. */
function piecesOf(samples, begins) {
  const out = [];
  let now = -1;
  samples.forEach((data, i) => {
    const half = Math.floor(begins(i) * PIECES_A_SECOND);
    if (half !== now) { now = half; out.push([]); }
    out[out.length - 1].push(data);
  });
  return out;
}

function pictureTrack({ width, height, seconds, avcC, samples, colour }) {
  const length = Math.round(seconds * PICTURE_SCALE);
  const ticks = samples.map(({ at }) => Math.round(at * PICTURE_SCALE));
  const shown = [];
  ticks.forEach((at, i) => shown.push(i && at === ticks[i - 1] ? shown[i - 1] + 1 : at)); // a recorder may give two at once
  // An encoder may give a picture before another one that is shown earlier. Then each sample says how much later than
  // its turn it is shown, and an edit list takes away the wait this puts in front of the first one.
  const turns = [...shown].sort((a, b) => a - b);
  const lasting = runs(turns.map((turn, i) => (i + 1 < turns.length ? turns[i + 1] : length) - turn));
  const wait = Math.max(0, ...turns.map((turn, i) => turn - shown[i]));
  const later = runs(turns.map((turn, i) => shown[i] + wait - turn));
  const keys = samples.flatMap(({ key }, i) => (key ? [i + 1] : []));
  const entry = box('avc1',
    nothing(6), u16(1), nothing(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), nothing(32), u16(24, 0xffff),
    box('avcC', avcC),
    ...(colour ? [box('colr', text('nclx'), u16(...colour), u8(0))] : []),
    box('pasp', u32(1, 1)));
  return {
    scale: PICTURE_SCALE,
    length,
    shown: length,
    skip: wait,
    size: [width, height],
    volume: 0,
    group: 0,
    handler: ['vide', 'Pictures'],
    media: full('vmhd', 1, nothing(8)),
    entry,
    tables: [
      full('stts', 0, u32(lasting.length, ...lasting.flat())),
      ...(wait ? [full('ctts', 0, u32(later.length, ...later.flat()))] : []),
      full('stss', 0, u32(keys.length, ...keys)),
    ],
    pieces: piecesOf(samples.map(({ data }) => data), (i) => turns[i] / PICTURE_SCALE),
  };
}

function soundTrack({ rate, channels, config, frames: all }, seconds) {
  const frames = all.slice(0, Math.ceil((seconds * rate + LEAD) / FRAME_SAMPLES));
  const length = frames.length * FRAME_SAMPLES;
  const bitrate = Math.round((lengthOf(frames) * 8 * rate) / length);
  const part = (tag, ...parts) => join([u8(tag, lengthOf(parts)), ...parts]);
  const esds = full('esds', 0, part(3, u16(1), u8(0),
    part(4, u8(0x40, 0x15, 0, 0, 0), u32(bitrate, bitrate), part(5, config)), // 0x40: AAC, 0x15: a stream of sound
    part(6, u8(2))));
  return {
    scale: rate,
    length,
    shown: Math.min(length - LEAD, seconds * rate),
    skip: LEAD,
    size: [0, 0],
    volume: 0x100,
    group: 1,
    handler: ['soun', 'Sound'],
    media: full('smhd', 0, nothing(4)),
    entry: box('mp4a', nothing(6), u16(1), nothing(8), u16(channels, 16), nothing(4), u16(rate, 0), esds),
    tables: [
      full('stts', 0, u32(1, frames.length, FRAME_SAMPLES)),
      full('sgpd', 0x1000000, text('roll'), u32(2, 1), u16(-1)),
      full('sbgp', 0, text('roll'), u32(1, frames.length, 1)),
    ],
    pieces: piecesOf(frames, (i) => (i * FRAME_SAMPLES) / rate),
  };
}

/* ---------------------------------------------------------------- the index */
const inMovie = (track) => Math.round((track.shown / track.scale) * MOVIE_SCALE);

function trackBox(track, id, starts, times) {
  const sizes = track.pieces.flat().map((data) => data.length);
  // Only where the number of samples in a piece changes: [the first such piece, how many, which entry]
  let piece = 1;
  const counts = runs(track.pieces.map((samples) => samples.length)).map(([n, samples]) => {
    piece += n;
    return [piece - n, samples, 1];
  });
  return box('trak',
    full('tkhd', 3, times, u32(id, 0, inMovie(track)), nothing(8), u16(0, track.group, track.volume, 0), MATRIX, u16(track.size[0], 0, track.size[1], 0)),
    ...(track.skip ? [box('edts', full('elst', 0, u32(1, inMovie(track), track.skip, 0x10000)))] : []),
    box('mdia',
      full('mdhd', 0, times, u32(track.scale, track.length), u16(0x55c4, 0)), // 'und': no language
      full('hdlr', 0, nothing(4), text(track.handler[0]), nothing(12), text(`${track.handler[1]}\0`)),
      box('minf',
        track.media,
        box('dinf', full('dref', 0, u32(1), full('url ', 1))), // the data is in this file
        box('stbl',
          full('stsd', 0, u32(1), track.entry),
          ...track.tables,
          full('stsc', 0, u32(counts.length, ...counts.flat())),
          full('stsz', 0, u32(0, sizes.length, ...sizes)),
          full('stco', 0, u32(starts.length, ...starts))))));
}

export function muxMp4({ video, sound = null, made = new Date() }) {
  const tracks = [pictureTrack(video), ...(sound ? [soundTrack(sound, video.seconds)] : [])];
  const data = [];
  const starts = tracks.map(() => []); // of every piece, from the first byte of the data
  let size = 0;
  for (let k = 0; tracks.some(({ pieces }) => pieces[k]); k += 1) {
    tracks.forEach(({ pieces }, i) => {
      if (!pieces[k]) return;
      starts[i].push(size);
      data.push(...pieces[k]);
      size += lengthOf(pieces[k]);
    });
  }
  const now = Math.floor(made.getTime() / 1000) + SINCE_1904;
  const times = u32(now, now);
  const type = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41'));
  const index = (from) => box('moov',
    full('mvhd', 0, times, u32(MOVIE_SCALE, Math.max(...tracks.map(inMovie)), 0x10000), u16(0x100), nothing(10), MATRIX, nothing(24), u32(tracks.length + 1)),
    ...tracks.map((track, i) => trackBox(track, i + 1, starts[i].map((at) => at + from), times)));
  const from = type.length + index(0).length + 8; // the index is as long with the right numbers in it
  return [type, index(from), u32(size + 8), text('mdat'), ...data];
}
