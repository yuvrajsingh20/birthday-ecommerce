#!/usr/bin/env node
/**
 * The music of the four cards. Every note was written here and every instrument is arithmetic: partials that fade at
 * their own speeds, a wooden body, a hand that stops a string, a room. No recording, no sample, nobody else's tune.
 *
 *   public/audio/cards/apology.mp3   "Small Answer"   felt piano, low strings later on     D flat, 66 bpm
 *   public/audio/cards/series.mp3    "Row Seven"      vibraphone, double bass, brushes     F, swing, 92 bpm
 *   public/audio/cards/period.mp3    "Kettle's On"    ukulele, whistle, glockenspiel       C, 104 bpm
 *   public/audio/cards/wedding.mp3   "Marigold Road"  santoor, flute, hand drums, drone    on C: S R G P N, 84 bpm
 *   public/audio/cards/wedding-32.aac, -40, -48, -56  the same music for the video, each with an ending of its own
 *
 * Usage:  node scripts/card-music.mjs [--only <name>] [--out <dir>] [--check]       (about half a minute for each file)
 *         --only    apology, series, period, wedding, video (its four tracks) or 32, 40, 48, 56 (one of them)
 *         --check   only looks the notes over (bars, scale, strong beats) and writes nothing
 * Needs ffmpeg with libmp3lame on PATH (or FFMPEG). The same seed gives the same music every time.
 * It is one file because all eight pieces share the instruments: numbers, notation, tape, instruments, scores, players, files.
 *
 * It exports what the unit test reads: LOOPS (exact seconds), VIDEOS, SCORES and check(score).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'cards');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

/** Exact loop lengths, the same as in public/js/cards/kit/music.js. Whole samples at 44.1 and at 48 kHz (n / 300 s). */
export const LOOPS = Object.freeze({ apology: 72.72, series: 73.04, period: 73.84, wedding: 80 });
export const VIDEOS = Object.freeze([32, 40, 48, 56]);
/** As loud as public/audio/theme-acoustic.mp3. */
const LUFS = -19.4;

/* ------------------------------------------------------------------ numbers and chance */
const TAU = 2 * Math.PI;
const dB = (d) => 10 ** (d / 20);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const cents = (c) => 2 ** (c / 1200);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Chance with a seed: every render is identical. */
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Around zero, seldom as far as `spread`. */
const about = (rnd, spread) => ((rnd() + rnd() + rnd()) / 1.5 - 1) * spread;

/* ------------------------------------------------------------------ writing music down */
const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SIGN = { '#': 1, b: -1 };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const CHORDS = {
  '': [0, 4, 7], 6: [0, 4, 7, 9], 69: [0, 2, 4, 7, 9], add9: [0, 2, 4, 7], maj7: [0, 4, 7, 11], maj9: [0, 2, 4, 7, 11],
  m: [0, 3, 7], m6: [0, 3, 7, 9], m7: [0, 3, 7, 10], m9: [0, 2, 3, 7, 10], 7: [0, 4, 7, 10], '7b9': [0, 1, 4, 7, 10], 9: [0, 2, 4, 7, 10],
  '7sus4': [0, 5, 7, 10], '9sus': [0, 2, 5, 7, 10], dim7: [0, 3, 6, 9],
};

/** 'F#3' is a note, "b3'" a step of the scale above `key` (' an octave up, , an octave down). Gives a MIDI number. */
function pitch(word, key = 60) {
  const note = /^([A-G])([#b]?)(\d)$/.exec(word);
  if (note) return 12 * (Number(note[3]) + 1) + LETTERS[note[1]] + (SIGN[note[2]] || 0);
  const step = /^([#b]?)([1-7])([',]*)$/.exec(word);
  if (!step) throw new Error(`"${word}" is neither a note nor a step`);
  const octaves = step[3].split("'").length - step[3].split(',').length;
  return key + MAJOR[step[2] - 1] + (SIGN[step[1]] || 0) + 12 * octaves;
}

/** 'F#dim7', 'C/E' → its pitch classes, the bass included. */
function tones(name) {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(name);
  if (!m || !CHORDS[m[3]]) throw new Error(`no such chord: ${name}`);
  const root = LETTERS[m[1]] + (SIGN[m[2]] || 0);
  const all = CHORDS[m[3]].map((t) => (root + t + 12) % 12);
  return m[4] ? [...all, (LETTERS[m[4]] + (SIGN[m[5]] || 0) + 12) % 12] : all;
}

/**
 * A line of music: "5:.5 3':1.5 -:2 | …" is step or note, then its length in beats; - rests, | ends a bar (bars are
 * counted). In front: ~ slides over from the note before, (2+1) are grace notes. Behind: . short, * rolled.
 */
function line(text, bar = 4) {
  const notes = [];
  let at = 0;
  text.split('|').forEach((part, i) => {
    const from = at;
    for (const word of part.trim().split(/\s+/)) {
      const m = /^(~?)(?:\(([^)]*)\))?(-|[A-G#b1-7][^.*:]*)([.*]?):([\d.]+)$/.exec(word);
      if (!m) throw new Error(`"${word}" in bar ${i + 1}`);
      const [, slide, grace, step, mark, length] = m;
      if (step !== '-') notes.push({ at, beats: Number(length), step, slide: slide === '~', grace: grace ? grace.split('+') : [], mark });
      at += Number(length);
    }
    if (Math.abs(at - from - bar) > 1e-9) throw new Error(`bar ${i + 1} has ${at - from} beats, not ${bar}`);
  });
  return notes;
}

/** "F6:2 F#dim7:2 | …" → [{ at, beats, name }] */
const changes = (text, bar) => line(text, bar).map(({ at, beats, step }) => ({ at, beats, name: step }));

/** What is wrong with a score, in words: notes that don't fit the chord on a strong beat, or leave the scale for nothing. */
export function check(score) {
  const wrong = [];
  const { beats, strong, key, scale, chords, lines, hands = {} } = score;
  const end = chords.at(-1).at + chords.at(-1).beats;
  if (Math.abs(end - beats) > 1e-9) wrong.push(`the chords last ${end} beats, not ${beats}`);
  const chordAt = (beat) => chords.find((c) => beat >= c.at - 1e-9 && beat < c.at + c.beats - 1e-9);
  const pc = (word) => pitch(word, key) % 12;
  for (const [name, notes] of Object.entries(lines)) {
    if (notes.length && notes.at(-1).at + notes.at(-1).beats > beats + 1e-9) wrong.push(`${name} is longer than ${beats} beats`);
    notes.forEach((note, i) => {
      for (let beat = Math.ceil(note.at / strong - 1e-9) * strong; beat < note.at + note.beats - 1e-9; beat += strong) {
        const chord = chordAt(beat);
        if (!tones(chord.name).includes(pc(note.step))) wrong.push(`${name}, beat ${beat}: ${note.step} over ${chord.name}`);
      }
      const next = notes[i + 1];
      const leads = next && Math.abs(pitch(next.step, key) - pitch(note.step, key)) === 1;
      const known = scale.includes((pc(note.step) - key % 12 + 12) % 12) || tones(chordAt(note.at).name).includes(pc(note.step));
      if (!known && !leads) wrong.push(`${name}, beat ${note.at}: ${note.step} is outside the scale and leads nowhere`);
    });
  }
  for (const [name, notes] of Object.entries(hands)) {
    for (const note of notes) if (!tones(name).includes(pc(note))) wrong.push(`${note} is not in ${name}`);
  }
  return wrong;
}

/** Beats → seconds. `swing` is where the second eighth of a beat falls, `lean` how much longer a beat lasts than others. */
function clock({ beats, seconds, swing = 0.5, lean = () => 0 }) {
  const marks = [0];
  for (let b = 0; b < beats; b += 1) marks.push(marks[b] + 1 + lean(b));
  const unit = seconds / marks[beats];
  return (beat) => {
    const b = clamp(Math.floor(beat + 1e-9), 0, beats - 1);
    const part = beat - b;
    const swung = part < 0 || part > 1 ? part : part < 0.5 ? part * 2 * swing : swing + (part - 0.5) * 2 * (1 - swing);
    return (marks[b] + swung * (marks[b + 1] - marks[b])) * unit;
  };
}

/* ------------------------------------------------------------------ sound on tape */
/** A stretch of stereo sound. A loop is a ring: what still sounds at its end goes on at its beginning. */
class Tape {
  constructor(length, loop) {
    this.length = length;
    this.loop = loop;
    this.L = new Float32Array(length);
    this.R = new Float32Array(length);
  }

  /** Puts a sound down at `seconds`, pan -1 … 1. By level only: a phone adds both sides up, and a delay would cancel tones. */
  add(sound, seconds, level = 1, pan = 0) {
    const angle = (clamp(pan, -1, 1) + 1) * Math.PI / 4;
    const at = Math.round(seconds * SR);
    this.lay(this.L, sound, at, level * Math.cos(angle) * Math.SQRT2);
    this.lay(this.R, sound, at, level * Math.sin(angle) * Math.SQRT2);
  }

  lay(side, sound, at, gain) {
    const { length, loop } = this;
    let to = loop ? ((at % length) + length) % length : at;
    for (let i = 0; i < sound.length; i += 1, to += 1) {
      if (to >= length) {
        if (!loop) return;
        to = 0;
      }
      if (to >= 0) side[to] += sound[i] * gain;
    }
  }

  mix(other, gain = 1) {
    for (let i = 0; i < this.length; i += 1) {
      this.L[i] += other.L[i] * gain;
      this.R[i] += other.R[i] * gain;
    }
  }
}

const twiddles = new Map();
/** In place; the length is a power of two. fft(im, re) is the way back (times the length). */
function fft(re, im) {
  const n = re.length;
  let t = twiddles.get(n);
  if (!t) {
    t = { cos: new Float64Array(n / 2), sin: new Float64Array(n / 2), swap: new Uint32Array(n) };
    for (let i = 0; i < n / 2; i += 1) { t.cos[i] = Math.cos(TAU * i / n); t.sin[i] = -Math.sin(TAU * i / n); }
    for (let i = 1; i < n; i += 1) t.swap[i] = (t.swap[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
    twiddles.set(n, t);
  }
  const { cos, sin, swap } = t;
  for (let i = 0; i < n; i += 1) {
    const j = swap[i];
    if (j > i) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let half = 1, step = n / 2; half < n; half *= 2, step /= 2) {
    for (let i = 0; i < n; i += 2 * half) {
      for (let a = i, k = 0; a < i + half; a += 1, k += step) {
        const b = a + half;
        const x = re[b] * cos[k] - im[b] * sin[k];
        const y = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - x; im[b] = im[a] - y;
        re[a] += x; im[a] += y;
      }
    }
  }
}

/** Plays a tape through a body or a room: `answer` is what comes back, left and right, from one single click. */
function through(tape, answer) {
  const long = answer[0].length;
  let size = 1 << 14;
  while (size < 2 * long) size *= 2;
  const step = size - long + 1;
  const h = answer.map((side) => {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    re.set(side);
    fft(re, im);
    return { re, im };
  });
  const out = new Tape(tape.length, tape.loop);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let from = 0; from < tape.length; from += step) {
    re.fill(0); im.fill(0);
    const to = Math.min(tape.length, from + step);
    for (let i = from; i < to; i += 1) { re[i - from] = tape.L[i]; im[i - from] = tape.R[i]; }
    fft(re, im);
    // Left and right travel as one complex signal: take them apart, multiply, put them together again.
    for (let k = 0; k <= size / 2; k += 1) {
      const q = (size - k) % size;
      const lr = (re[k] + re[q]) / 2; const li = (im[k] - im[q]) / 2;
      const rr = (im[k] + im[q]) / 2; const ri = (re[q] - re[k]) / 2;
      const ar = lr * h[0].re[k] - li * h[0].im[k]; const ai = lr * h[0].im[k] + li * h[0].re[k];
      const br = rr * h[1].re[k] - ri * h[1].im[k]; const bi = rr * h[1].im[k] + ri * h[1].re[k];
      re[k] = ar - bi; im[k] = ai + br;
      re[q] = ar + bi; im[q] = br - ai;
    }
    fft(im, re);
    for (let i = 0; i < size; i += 1) { re[i] /= size; im[i] /= size; }
    out.lay(out.L, re, from, 1);
    out.lay(out.R, im, from, 1);
  }
  return out;
}

/** The usual second-order filters: 'low', 'high', 'band', 'bell', 'shelf' (high shelf). Gives [b0, b1, b2, a1, a2]. */
function filter(kind, f, q = 0.707, gain = 0) {
  const w = TAU * f / SR;
  const c = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const A = 10 ** (gain / 40);
  const r = 2 * Math.sqrt(A) * alpha;
  const [b0, b1, b2, a0, a1, a2] = {
    low: [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha],
    high: [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha],
    band: [alpha, 0, -alpha, 1 + alpha, -2 * c, 1 - alpha],
    bell: [1 + alpha * A, -2 * c, 1 - alpha * A, 1 + alpha / A, -2 * c, 1 - alpha / A],
    shelf: [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r],
  }[kind];
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Runs filters over a signal, in place. On a loop they are already warm when it begins. */
function run(x, filters, loop = false) {
  for (const [b0, b1, b2, a1, a2] of filters) {
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = loop ? -Math.min(SR, x.length) : 0; i < x.length; i += 1) {
      const v = x[i < 0 ? i + x.length : i];
      const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y;
      if (i >= 0) x[i] = y;
    }
  }
  return x;
}
const treat = (tape, filters) => { run(tape.L, filters, tape.loop); run(tape.R, filters, tape.loop); return tape; };

/**
 * What a wooden body answers to a click, after the click itself. `main` are its strong tones [hz, dB, ms]; `crowd` more,
 * weaker ones lie between `from` and `to`. Left and right hear them differently: that makes one string wide.
 */
function wood(rnd, main, { from = 300, to = 5000, crowd = 130, height = -6, q = 26 } = {}) {
  const sides = [new Float64Array(0.3 * SR), new Float64Array(0.3 * SR)];
  const all = main.map(([f, d, ms]) => [f, d, ms / 1000]);
  for (let i = 0; i < crowd; i += 1) {
    const f = from * (to / from) ** ((i + rnd()) / crowd);
    all.push([f, height + about(rnd, 5), q / (Math.PI * f)]);
  }
  for (const [f, d, tau] of all) {
    const turn = rnd() * TAU;
    for (const side of sides) {
      const gain = dB(d + about(rnd, 3)) * 2 / (tau * SR);
      const phase = turn + about(rnd, 1.2);
      const n = Math.min(side.length, Math.ceil(tau * 9 * SR));
      for (let i = 0; i < n; i += 1) side[i] += gain * Math.exp(-i / (tau * SR)) * Math.sin(phase + TAU * f * i / SR);
    }
  }
  for (const side of sides) side[0] += 1;
  return sides;
}

/** The bodies of the instruments: their strong tones, and where the crowd lies. */
const BODIES = {
  piano: [[[98, 1, 60], [147, 0, 45], [216, 1, 36], [310, -1, 28], [452, -2, 20]], { from: 330, to: 4200, crowd: 150, height: -7 }],
  cello: [[[104, 2, 30], [188, 3, 24], [236, 0, 20], [410, 0, 14], [690, -1, 9]], { from: 280, to: 3600, crowd: 90, height: -5, q: 18 }],
  bass: [[[62, -1, 70], [104, 2, 55], [168, 1, 40], [232, 0, 30], [390, 0, 20], [640, -1, 12]], { from: 300, to: 2600, crowd: 70, height: -7, q: 20 }],
  ukulele: [[[268, 4, 22], [418, 4, 17], [560, 0, 12], [705, 1, 10], [930, -1, 8]], { from: 760, to: 6000, crowd: 90, height: -5, q: 24 }],
  guitar: [[[101, 3, 45], [203, 4, 32], [262, 0, 24], [388, 0, 18]], { from: 420, to: 4000, crowd: 90, height: -6 }],
  santoor: [[[172, 0, 40], [288, 2, 30], [415, 1, 22], [570, 0, 16], [760, 0, 12]], { from: 500, to: 7500, crowd: 130, height: -6 }],
  drums: [[[95, 0, 30], [190, 0, 20], [340, 0, 12]], { from: 400, to: 3500, crowd: 40, height: -9, q: 14 }],
};
const body = (rnd, name) => wood(rnd, ...BODIES[name]);

/**
 * A room, as what comes back from one click: the nearest walls one by one (`walls`, ms), then a cloud that thins out,
 * high tones first. t60: seconds to -60 dB at 125, 1000 and 8000 Hz. The cloud is as loud as what goes in (300-2000 Hz).
 */
function room(rnd, { t60: [low, mid, high], walls, start = 14, near = 0.5 }) {
  const size = 1024;
  const hop = size / 4;
  const length = Math.ceil(low * 1.05 * SR);
  const sides = [new Float64Array(length), new Float64Array(length)];
  const t60 = (f) => (f < 1000 ? low * (mid / low) ** clamp(Math.log2(f / 125) / 3, 0, 1) : mid * (high / mid) ** clamp(Math.log2(f / 1000) / 3, 0, 1.4));
  for (let at = 0; at + size < length; at += hop) {
    const spectra = sides.map(() => [new Float64Array(size), new Float64Array(size)]);
    for (let k = 2; k < size / 2; k += 1) {
      const f = k * SR / size;
      const a = 10 ** (-3 * (at / SR) / t60(f)) / (1 + (f / 7000) ** 2);
      const alike = Math.exp(-f / 350); // both ears hear the low end of a room alike
      const one = rnd() * TAU;
      const two = rnd() * TAU;
      const [x, y] = [a * Math.cos(one), a * Math.sin(one)];
      spectra[0][0][k] = x; spectra[0][1][k] = y;
      const rest = Math.sqrt(1 - alike * alike);
      spectra[1][0][k] = alike * x + rest * a * Math.cos(two);
      spectra[1][1][k] = alike * y + rest * a * Math.sin(two);
    }
    sides.forEach((side, s) => {
      const [re, im] = spectra[s];
      fft(im, re);
      for (let i = 0; i < size; i += 1) side[at + i] += re[i] * (0.5 - 0.5 * Math.cos(TAU * i / size));
    });
  }
  const gone = Math.round(start * SR / 1000);
  sides.forEach((side) => {
    for (let i = 0; i < length; i += 1) side[i] *= i < gone ? 0 : smooth((i - gone) / (0.012 * SR));
    const re = new Float64Array(2 ** Math.ceil(Math.log2(length)));
    const im = new Float64Array(re.length);
    re.set(side);
    fft(re, im);
    const [from, to] = [300, 2000].map((f) => Math.round(f * re.length / SR));
    let energy = 0;
    for (let k = from; k < to; k += 1) energy += (re[k] * re[k] + im[k] * im[k]) / (to - from);
    for (let i = 0; i < length; i += 1) side[i] /= Math.sqrt(energy);
    walls.forEach((ms) => {
      const at = Math.round((ms + about(rnd, 1.5)) * SR / 1000);
      const g = near * walls[0] / ms * (rnd() < 0.5 ? -1 : 1) / Math.sqrt(walls.length);
      for (let i = 0; i < 24; i += 1) side[at + i] += g * Math.exp(-i / 5) / 5; // a wall swallows the highest tones
    });
  });
  return sides;
}

/** Integrated loudness in LUFS (ITU-R BS.1770, with its gates). */
function loudness({ L, R }) {
  const shelf = (() => {
    const K = Math.tan(Math.PI * 1681.974450955533 / SR);
    const V = 10 ** (3.999843853973347 / 20);
    const B = V ** 0.4996667741545416;
    const q = K / 0.7071752369554196;
    const a = 1 + q + K * K;
    return [(V + B * q + K * K) / a, 2 * (K * K - V) / a, (V - B * q + K * K) / a, 2 * (K * K - 1) / a, (1 - q + K * K) / a];
  })();
  const high = (() => {
    const K = Math.tan(Math.PI * 38.13547087602444 / SR);
    const q = K / 0.5003270373238773;
    const a = 1 + q + K * K;
    return [1, -2, 1, 2 * (K * K - 1) / a, (1 - q + K * K) / a];
  })();
  const hop = Math.round(0.1 * SR);
  const tenths = new Float64Array(Math.floor(L.length / hop));
  for (const side of [L, R]) {
    const x = run(Float64Array.from(side), [shelf, high]);
    for (let b = 0; b < tenths.length; b += 1) for (let i = b * hop; i < (b + 1) * hop; i += 1) tenths[b] += x[i] * x[i] / hop;
  }
  const blocks = [];
  for (let b = 0; b + 4 <= tenths.length; b += 1) blocks.push((tenths[b] + tenths[b + 1] + tenths[b + 2] + tenths[b + 3]) / 4);
  const mean = (list) => list.reduce((s, v) => s + v, 0) / (list.length || 1);
  const lufs = (v) => -0.691 + 10 * Math.log10(v || 1e-12);
  const heard = blocks.filter((v) => lufs(v) > -70);
  const gate = lufs(mean(heard)) - 10;
  return lufs(mean(heard.filter((v) => lufs(v) > gate)));
}

/** Holds the few highest peaks below `top`: a little down just before each one, and slowly up again. */
function limit(tape, top) {
  const { L, R, length, loop } = tape;
  const gain = new Float32Array(length).fill(1);
  const before = Math.round(0.004 * SR);
  const after = Math.round(0.12 * SR);
  const height = (i) => {
    let peak = 0;
    for (const x of [L, R]) {
      const [a, b, c, d] = [x[(i - 1 + length) % length], x[i], x[(i + 1) % length], x[(i + 2) % length]];
      peak = Math.max(peak, Math.abs(b), Math.abs((9 * (b + c) - a - d) / 16));
    }
    return peak;
  };
  for (let i = 0; i < length; i += 1) {
    if (Math.abs(L[i]) < top * 0.8 && Math.abs(R[i]) < top * 0.8) continue;
    const peak = height(i);
    if (peak <= top) continue;
    const cut = 1 - top / peak;
    for (let j = -before; j < after; j += 1) {
      const at = loop ? (i + j + length) % length : i + j;
      if (at < 0 || at >= length) continue;
      const g = 1 - cut * (j < 0 ? smooth(1 + j / before) : 1 - smooth(j / after));
      if (g < gain[at]) gain[at] = g;
    }
  }
  for (let i = 0; i < length; i += 1) { L[i] *= gain[i]; R[i] *= gain[i]; }
}

/* ------------------------------------------------------------------ instruments */
/** Softer than this is not worth computing (a partial begins at about 1). */
const FLOOR = 1e-4;

/**
 * Anything struck or plucked: partials [hz, level, seconds to -60 dB, rise in ms, phase], each a sine that dies away at its
 * own speed. After `stop` seconds a hand, a felt or a foot ends it, within `damp` seconds.
 */
function ring(partials, { stop = Infinity, damp = 0.2 } = {}) {
  const end = Math.round(stop * SR);
  const rows = partials.filter(([f, level]) => f < 18000 && Math.abs(level) > FLOOR).map(([f, level, t60, rise = 1, phase = 0]) => {
    const full = Math.ceil(t60 * SR * Math.log10(Math.abs(level) / FLOOR) / 3);
    return { w: TAU * f / SR, level, r: 10 ** (-3 / (t60 * SR)), rise, phase, long: Math.min(full, end + Math.ceil(Math.min(damp, t60) * SR * 1.2)) };
  });
  const out = new Float64Array(Math.max(1, ...rows.map((row) => row.long)));
  const quick = 10 ** (-3 / (damp * SR));
  for (const { w, level, r, rise, phase, long } of rows) {
    let one = 2 * r * Math.cos(w);
    let two = r * r;
    let now = level * Math.sin(phase);
    let last = level * Math.sin(phase - w) / r;
    let away = 1;
    const come = Math.exp(-1000 / (rise * SR));
    const early = Math.min(long, Math.ceil(rise * SR / 1000 * 12));
    const held = Math.min(long, end);
    for (let i = 0; i < long; i += 1) {
      if (i < early) { away *= come; out[i] += now * (1 - away); } else out[i] += now;
      if (i === held && quick < r) { one = 2 * quick * Math.cos(w); two = quick * quick; }
      const next = one * now - two * last;
      last = now; now = next;
    }
  }
  return out;
}

/** Noise through filters: fingertips, felt, wire. It swells for `rise` ms and is 60 dB down after `t60` seconds. */
function burst(rnd, t60, filters, rise = 0.3) {
  const x = new Float64Array(Math.ceil((t60 * 1.2 + rise / 250) * SR));
  for (let i = 0; i < x.length; i += 1) x[i] = rnd() * 2 - 1;
  run(x, filters);
  for (let i = 0; i < x.length; i += 1) x[i] *= (1 - Math.exp(-i * 1000 / (rise * SR))) * 10 ** (-3 * i / (t60 * SR));
  return x;
}

/** The same sound with a loudness of its own: the first `seconds` of it average `touch`. Notes stay even that way. */
function loud(sound, touch, seconds = 0.25) {
  const n = Math.min(sound.length, Math.round(seconds * SR));
  let energy = 0;
  for (let i = 0; i < n; i += 1) energy += sound[i] * sound[i];
  const gain = touch / Math.sqrt(energy / (seconds * SR) || 1);
  for (let i = 0; i < sound.length; i += 1) sound[i] *= gain;
  return sound;
}

/** Sounds on top of each other. */
function blend(...sounds) {
  const out = new Float64Array(Math.max(...sounds.map((s) => s.length)));
  for (const s of sounds) for (let i = 0; i < s.length; i += 1) out[i] += s[i];
  return out;
}

/** A note of a tuned instrument: its partials, and the little noise it starts with (`tick` of the note's loudness). */
function note(partials, touch, { stop = Infinity, damp, tick = 0, noise } = {}) {
  const tone = loud(ring(partials, { stop, damp }), touch, Math.min(0.25, stop));
  return tick ? blend(tone, loud(noise, touch * tick, 0.03)) : tone;
}

/** A felt piano: soft hammers on two or three strings a note, which do not quite agree and so fade in two stages. */
function feltPiano(rnd, m, touch, stop) {
  const f0 = hz(m) * cents((m - 64) * 0.1 + about(rnd, 0.7));
  const stiff = 3e-4 * 2 ** ((m - 60) / 9);
  const long = 9 * 2 ** (-(m - 60) / 17);
  const felt = 240 + 460 * touch;
  const spot = 0.118 + about(rnd, 0.008);
  const rows = [];
  for (let k = 1; k <= 40; k += 1) {
    const f = k * f0 * Math.sqrt(1 + stiff * k * k);
    const level = (0.7 + 0.45 * Math.abs(Math.sin(Math.PI * k * spot))) / (1 + (f / felt) ** 2) ** 1.1 * f / (f + 60) * dB(about(rnd, 2));
    const t60 = long / (1 + 0.24 * (k - 1));
    const rise = 1.4 + 420 / (f + 60);
    rows.push([f * cents(about(rnd, 0.5)), level, t60 * 0.5, rise], [f * cents(0.7 + about(rnd, 0.6)), level * 0.3, t60 * 1.5, rise * 2]);
  }
  const thud = loud(burst(rnd, 0.07, [filter('low', 420, 0.6), filter('high', 70)], 2), 1, 0.03);
  const brush = loud(burst(rnd, 0.09, [filter('band', 2700, 0.45)], 4), 0.13, 0.03);
  return note(rows, touch, { stop, damp: 0.32, tick: 0.2, noise: blend(thud, brush) });
}

/** A vibraphone: tuned bars (1 : 4 : 10) under soft mallets, and the slow fans in the tubes below them. */
function vibraphone(rnd, m, touch, stop) {
  const f0 = hz(m) * cents(about(rnd, 1));
  const long = 6.4 * 2 ** (-(m - 60) / 15);
  const turn = TAU * rnd();
  const deep = 0.16;
  return note([
    [f0, 1, long, 4], [f0 + 4.3, deep, long, 4, turn], [f0 - 4.3, deep, long, 4, -turn],
    [f0 * 2, 0.012, long * 0.5, 2], [f0 * 3, 0.03, long * 0.4, 2],
    [f0 * 3.985 * cents(about(rnd, 4)), 0.36 * (0.55 + 0.6 * touch), long * 0.5, 1],
    [f0 * 9.7 * cents(about(rnd, 20)), 0.13 * (0.4 + touch), 0.26, 0.5], [f0 * 5.6, 0.03, 0.09, 0.5],
  ], touch, { stop, damp: 0.16, tick: 0.22, noise: burst(rnd, 0.03, [filter('band', 700, 0.6)], 0.8) });
}

/** A glockenspiel: free steel bars, their overtones far apart and quickly gone. */
function glockenspiel(rnd, m, touch) {
  const f0 = hz(m) * cents(about(rnd, 1.5));
  const long = 3.4 * 2 ** (-(m - 84) / 14);
  return note([
    [f0, 1, long, 0.8], [f0 * cents(2.2 + rnd()), 0.35, long * 1.2, 0.8],
    [f0 * 2.756, 0.3 * (0.5 + touch), long * 0.3, 0.4], [f0 * 5.404, 0.13 * touch, long * 0.12, 0.3], [f0 * 8.933, 0.06 * touch, 0.09, 0.3],
  ], touch, { tick: 0.12, noise: burst(rnd, 0.02, [filter('band', 3200, 0.5)]) });
}

/** Gut or nylon under a fingertip. `at` is where it is plucked (part of the string), `tip` how bright the finger is (Hz). */
function pluck(rnd, m, touch, { at = 0.29, tip = 2600, long = 1.9, tail = 1500, stop, damp = 0.12, tick = 0.16 } = {}) {
  const f0 = hz(m) * cents(about(rnd, 1.6));
  const spot = at + about(rnd, 0.03);
  const rows = [];
  for (let k = 1; k <= 40; k += 1) {
    const f = k * f0 * Math.sqrt(1 + 4e-5 * k * k);
    if (f > 9500) break;
    const level = (Math.sin(Math.PI * k * spot) + about(rnd, 0.12)) / k ** 0.95 / (1 + (f / (tip * (0.6 + 0.8 * touch))) ** 2) ** 0.7 * dB(about(rnd, 1.5));
    const t60 = long / (1 + (f / tail) ** 1.15);
    rows.push([f * cents(about(rnd, 0.6)), level, t60 * 0.75, 0.35 + 60 / f], [f * cents(about(rnd, 1.2)), level * 0.35, t60 * 1.6, 0.6 + 60 / f]);
  }
  return note(rows, touch, { stop, damp, tick, noise: burst(rnd, 0.018, [filter('band', 2400, 0.5)], 0.2) });
}

/** A double bass, plucked: the upper partials open up a moment after the finger has left. */
function doubleBass(rnd, m, touch, stop) {
  const f0 = hz(m) * cents(about(rnd, 3));
  const long = 3.6 * 2 ** (-(m - 40) / 22);
  const spot = 0.21 + about(rnd, 0.02);
  const rows = [];
  for (let k = 1; k <= 30; k += 1) {
    const f = k * f0 * Math.sqrt(1 + 6e-5 * k * k);
    if (f > 3200) break;
    const level = (Math.abs(Math.sin(Math.PI * k * spot)) + 0.12) / k ** 0.75 / (1 + (f / (800 + 700 * touch)) ** 2) ** 0.9 * dB(about(rnd, 1.5));
    rows.push([f, level, long / (1 + 0.2 * (k - 1)), k < 3 ? 5 : 9 + 3 * k ** 0.5]);
  }
  return note(rows, touch, { stop, damp: 0.13, tick: 0.2, noise: burst(rnd, 0.03, [filter('band', 1100, 0.6)], 1) });
}

/** A santoor: thin strings in threes under a light wooden mallet, never quite in tune with each other. */
function santoor(rnd, m, touch) {
  const f0 = hz(m);
  const long = 3 * 2 ** (-(m - 72) / 20);
  const stiff = 1.2e-4 * 2 ** ((m - 72) / 12);
  const spot = 0.09 + about(rnd, 0.015);
  const bright = 2000 + 3600 * touch;
  const rows = [];
  for (const [off, share] of [[-1.7, 0.8], [0.2, 1], [1.5, 0.75]]) {
    const string = f0 * cents(off + about(rnd, 0.5));
    for (let k = 1; k <= 26; k += 1) {
      const f = k * string * Math.sqrt(1 + stiff * k * k);
      if (f > 12000) break;
      const level = share * (k === 1 ? 1 : (0.1 + 0.42 * Math.abs(Math.sin(Math.PI * k * spot))) / k ** 0.5) / (1 + (f / bright) ** 2) ** 0.7 * dB(about(rnd, 2.5));
      rows.push([f, level, long / (1 + 0.2 * (k - 1) + (f / 5200) ** 2), 0.25 + 90 / f]);
    }
  }
  return note(rows, touch, { tick: 0.3, noise: burst(rnd, 0.02, [filter('band', 3400, 0.6)], 0.15) });
}

/** The strokes of a pair of hand drums. The right one is tuned: its partials are nearly harmonic. */
const STROKES = {
  na: { skin: 0.5, rows: [[1, 0.1, 0.2], [1.992, 1, 0.95], [2.008, 0.3, 0.7], [3.01, 0.7, 0.7], [4.03, 0.3, 0.42], [5.06, 0.15, 0.26], [6.4, 0.08, 0.1]] },
  tin: { skin: 0.25, rows: [[1, 0.5, 0.5], [2, 0.9, 0.85], [3.01, 0.3, 0.5], [4.03, 0.08, 0.25]] },
  tun: { skin: 0.15, rows: [[1, 1, 1.1], [2, 0.3, 0.6], [3.02, 0.09, 0.3]] },
  te: { skin: 0.9, rows: [[1.35, 0.5, 0.07], [2.2, 0.7, 0.06], [3.3, 0.6, 0.05], [4.7, 0.4, 0.04], [6.2, 0.25, 0.03]] },
};
function rightDrum(rnd, stroke, touch, sa) {
  const { skin, rows } = STROKES[stroke];
  const f0 = hz(sa) * cents(about(rnd, 4));
  const tone = ring(rows.map(([ratio, level, t60]) => [f0 * ratio, level * dB(about(rnd, 1.5)), t60, stroke === 'te' ? 0.5 : 0.8]));
  const hand = burst(rnd, 0.035, [filter('band', stroke === 'na' ? 3600 : 1900, 0.5)], 0.2);
  return blend(loud(tone, touch, 0.06), loud(hand, touch * skin, 0.03));
}
/** ge: the heel of the hand presses the skin and the tone climbs. ke: a flat hand, closed. */
function leftDrum(rnd, stroke, touch, sa) {
  if (stroke === 'ke') {
    const body = ring([[165, 0.8, 0.08, 0.8], [330, 0.5, 0.06, 0.6], [560, 0.35, 0.05, 0.5]]);
    return blend(loud(body, touch * 0.7, 0.06), loud(burst(rnd, 0.05, [filter('band', 900, 0.5)]), touch * 0.5, 0.03));
  }
  const low = hz(sa - 19) * cents(about(rnd, 15));
  const climb = 3.2 + about(rnd, 1);
  const out = new Float64Array(Math.round(0.95 * SR));
  let phase = 0;
  for (let i = 0; i < out.length; i += 1) {
    const t = i / SR;
    phase += TAU * low * 2 ** (climb * smooth((t - 0.03) / 0.22) / 12) / SR;
    out[i] = (1 - Math.exp(-t / 0.0016)) * 10 ** (-3 * t / 0.85)
      * (Math.sin(phase) + 0.42 * Math.exp(-t / 0.16) * Math.sin(2.02 * phase) + 0.25 * Math.exp(-t / 0.06) * Math.sin(3.4 * phase));
  }
  return blend(loud(out, touch, 0.12), loud(burst(rnd, 0.03, [filter('band', 700, 0.6)]), touch * 0.3, 0.03));
}

/** A pair of small brass cymbals on a cord. */
function fingerCymbals(rnd, touch) {
  const rows = [];
  for (const [f, level, t60] of [[2870, 0.5, 1.5], [4110, 1, 1.2], [5480, 0.8, 0.9], [6890, 0.5, 0.6], [8350, 0.35, 0.4], [10400, 0.2, 0.25]]) {
    for (const off of [0, 9 + 8 * rnd()]) rows.push([f * cents(off + about(rnd, 4)), level * dB(about(rnd, 2)), t60, 0.2]);
  }
  return loud(ring(rows), touch);
}

/** Two dry fingers: a short slide of skin, then the finger hits the palm. */
function snap(rnd, touch) {
  const size = 1 + about(rnd, 0.09);
  const rows = [[720, 0.25, 0.035], [1480, 0.6, 0.04], [2050, 1, 0.045], [2750, 0.65, 0.035], [4150, 0.45, 0.025]].map(([f, level, t60]) => [f * size, level * dB(about(rnd, 2)), t60, 0.15]);
  const hit = blend(loud(ring(rows), touch, 0.03), loud(burst(rnd, 0.03, [filter('band', 3300 * size, 0.4)], 0.15), touch * 0.6, 0.03));
  const slide = loud(burst(rnd, 0.06, [filter('high', 2600), filter('low', 7000)], 6), touch * 0.06, 0.03);
  const out = new Float64Array(hit.length + 640);
  out.set(slide.subarray(0, 640));
  for (let i = 0; i < hit.length; i += 1) out[i + 600] += hit[i];
  return out;
}

/** A wire brush falling on a snare drum: many thin wires, none at the same moment, and the skin under them. */
function brushTap(rnd, touch) {
  const wires = Array.from({ length: 24 }, () => {
    const wire = burst(rnd, 0.06 + 0.07 * rnd(), [filter('band', 900 * 2 ** (3.1 * rnd()), 0.6)]);
    const late = new Float64Array(wire.length + 500);
    late.set(wire, Math.floor(rnd() * rnd() * 480));
    return late;
  });
  const skin = ring([[188, 0.7, 0.12, 1], [287, 1, 0.1, 1], [421, 0.5, 0.07, 0.7]]);
  return blend(loud(blend(...wires), touch, 0.04), loud(skin, touch * 0.45, 0.04));
}

/** The other brush, drawn in circles over the skin: it hisses brighter where the hand moves faster. */
function brushCircles(rnd, tape, when, beats, touch) {
  const n = tape.length;
  const [low, high] = [new Float64Array(n), new Float64Array(n)];
  for (let i = 0; i < n; i += 1) { low[i] = rnd() * 2 - 1; high[i] = low[i]; }
  run(low, [filter('band', 1700, 0.45), filter('low', 5200)], true);
  run(high, [filter('high', 3300), filter('low', 8200)], true);
  let grain = 0;
  for (let b = 0; b < beats; b += 1) {
    const [from, to] = [Math.round(when(b) * SR), Math.min(n, Math.round(when(b + 1) * SR))];
    const push = touch(b) * (1 + about(rnd, 0.08));
    for (let i = from; i < to; i += 1) {
      const p = (i - from) / (to - from);
      const speed = 0.45 + 0.55 * Math.sin(Math.PI * p ** 0.8) ** 2;
      grain += 0.02 * (rnd() * 2 - 1 - grain);
      const x = push * (1 + 3 * grain) * (0.55 * speed * low[i] + 0.7 * speed * speed * high[i]);
      const turn = 0.32 * Math.sin(TAU * (p + b) / 2);
      tape.L[i] += x * (1 - turn);
      tape.R[i] += x * (1 + turn);
    }
  }
}

/** An electric piano with its dampers half on: a tine in front of a pickup, which bends its sine a little. */
function electricPiano(rnd, m, touch, seconds) {
  const f = hz(m) * cents(about(rnd, 1.5));
  const out = new Float64Array(Math.ceil((seconds + 0.12) * SR));
  const fade = 0.55 * 2 ** (-(m - 60) / 24);
  for (let i = 0; i < out.length; i += 1) {
    const t = i / SR;
    const hand = t < seconds ? 1 : Math.exp(-(t - seconds) / 0.022);
    const swing = (1 - Math.exp(-t / 0.0016)) * Math.exp(-t / fade);
    const x = swing * Math.sin(TAU * f * t) + 0.16 * touch * Math.exp(-t / 0.035) * Math.sin(TAU * f * 6.27 * t);
    out[i] = touch * hand * (x + (0.3 + 0.5 * touch) * (x * x - 0.5 * swing * swing) + 0.22 * x * x * x);
  }
  return out;
}

/** One pluck of a tanpura: a thread under the string lets its overtones open one after the other, from the top down. */
function tanpura(rnd, m) {
  const f0 = hz(m) * cents(about(rnd, 1));
  const n = Math.round(5.5 * SR);
  const out = new Float64Array(n);
  for (let k = 1; k * f0 < 11000; k += 1) {
    const w = TAU * k * f0 * cents(about(rnd, 0.6)) / SR;
    const c = 2 * Math.cos(w);
    const own = dB(about(rnd, 2.5)) / k ** 0.45 / (1 + (k * f0 / 2400) ** 3);
    const slow = 3.6 / (1 + 0.05 * k);
    let [now, last, a] = [0, -Math.sin(w), 0];
    for (let from = 0; from < n; from += 128) {
      const t = (from + 128) / SR;
      const open = 2300 * (240 / 2300) ** Math.min(1.15, t / 2.6);
      const near = Math.log2(k * f0 / open);
      const to = own * Math.exp(-t / slow) * (1 - Math.exp(-t / 0.03)) * (0.2 + Math.exp(-near * near / 0.9)) * (k === 1 ? 0.7 : 1);
      for (let i = from; i < Math.min(n, from + 128); i += 1) {
        a += (to - a) / 128;
        out[i] += a * now;
        const next = c * now - last;
        last = now; now = next;
      }
    }
  }
  const tail = Math.round(0.6 * SR);
  for (let i = 0; i < tail; i += 1) out[n - 1 - i] *= smooth(i / tail);
  return out;
}

/**
 * Bowed low strings, a few players on one line. notes: [{ from, to, m, level }] in seconds. They connect the notes, sway in
 * pitch, each in their own way, and change the bow softly.
 */
function strings(rnd, tape, notes, { players = 3, pan = 0, level = 1 }) {
  const size = 2048;
  const middle = hz(notes.reduce((sum, note) => sum + note.m, 0) / notes.length);
  const wave = new Float64Array(size + 1);
  for (let k = 1; k * middle < 5500; k += 1) {
    const a = k ** -1.05 / (1 + (k * middle / 1500) ** 2) ** 0.75;
    for (let i = 0; i <= size; i += 1) wave[i] += a * Math.sin(TAU * k * i / size);
  }
  const begin = notes[0].from - 0.1;
  const n = Math.round((notes.at(-1).to + 2.2 - begin) * SR);
  for (let p = 0; p < players; p += 1) {
    const out = new Float64Array(n);
    const [rate, depth, off, late] = [5 + 0.9 * rnd(), 7 + 5 * rnd(), about(rnd, 5), 0.03 * rnd()];
    let [phase, sway, drift, tone, loud, j, breath] = [rnd(), rnd(), 0, notes[0].m, 0, 0, 0];
    for (let i = 0; i < n; i += 1) {
      const t = begin + i / SR - late;
      while (j + 1 < notes.length && t >= notes[j + 1].from) j += 1;
      const note = notes[j];
      const into = t - note.from;
      tone += (note.m - tone) / (0.028 * SR);
      const target = t < note.from || t > note.to ? 0 : note.level * (0.72 + 0.28 * smooth(into / 1.1)) * (j && into < 0.12 ? 0.82 : 1);
      loud += (target - loud) / ((target > loud ? 0.3 : 0.42) * SR);
      sway += (rate + drift) / SR;
      drift += (about(rnd, 1) * 0.06 - drift) * 0.0004;
      const vibrato = depth * smooth((into - 0.25) / 0.7) * Math.sin(TAU * sway);
      phase += hz(tone) * cents(off + vibrato + 400 * drift) / SR;
      phase -= Math.floor(phase);
      const x = phase * size;
      const k = x | 0;
      breath += 0.35 * (rnd() * 2 - 1 - breath);
      out[i] = loud * (wave[k] + (x - k) * (wave[k + 1] - wave[k]) + 0.05 * breath);
    }
    tape.add(out, begin, level / Math.sqrt(players), pan + (players > 1 ? 0.24 * (p / (players - 1) - 0.5) * 2 : 0));
  }
}

/**
 * Breath: a bamboo flute or lips. notes: [{ from, to, m, level, slide, grace, last }] in seconds. Notes that touch are one
 * breath, and the last one dies away.
 * voice: { partials, air, glide, sway: [hz, cents], attack }.
 */
function blow(rnd, tape, notes, voice, pan = 0) {
  const phrases = [];
  for (const note of notes) {
    const last = phrases.at(-1);
    if (last && note.from - last.at(-1).to < 0.02) last.push(note); else phrases.push([note]);
  }
  for (const phrase of phrases) tape.add(breathe(rnd, phrase, voice), phrase[0].from - 0.02, 1, pan);
}

function breathe(rnd, phrase, { partials, air, glide, sway: [rate, depth], attack }) {
  const begin = phrase[0].from - 0.02;
  // Where the pitch goes, one move after the other: [when, to, how long the move takes]
  const moves = [];
  phrase.forEach((note, i) => {
    const quick = 0.075;
    note.grace.forEach((m, g) => moves.push([note.from + g * quick - (i ? 0.02 : 0), m, 0.014]));
    const at = note.from + note.grace.length * quick;
    if (note.slide && i) moves.push([at - glide * 0.45, note.m, glide]); else moves.push([at - (i ? 0.012 : 0), note.m, 0.022]);
  });
  const n = Math.round((phrase.at(-1).to - begin + 0.3) * SR);
  const out = new Float64Array(n);
  const own = rate * (1 + about(rnd, 0.06));
  let [j, move, was, tone, phase, loud, swell, wander, turn] = [0, 0, moves[0][1], moves[0][1], 0, 0, 0, 0, rnd()];
  const ringing = partials.map(() => [0, 0]);
  let [hiss, soft] = [0, 0];
  for (let i = 0; i < n; i += 1) {
    const t = begin + i / SR;
    while (j + 1 < phrase.length && t >= phrase[j + 1].from) j += 1;
    while (move + 1 < moves.length && t >= moves[move + 1][0]) { was = tone; move += 1; }
    const [at, to, takes] = moves[move];
    tone = was + (to - was) * smooth((t - at) / takes);
    const note = phrase[j];
    const into = t - note.from;
    const whole = note.to - note.from;
    const done = t > note.to;
    const away = note.last ? 1 - 0.94 * smooth((into / whole - 0.25) / 0.75) : 1;
    const shape = done ? 0 : note.level * away * (0.86 + 0.14 * Math.sin(Math.PI * clamp(into / whole, 0, 1))) * (j && into < 0.03 && !note.slide ? 0.72 : 1);
    loud += (shape - loud) / ((done ? 0.05 : j ? 0.018 : attack) * SR);
    swell += ((whole > 0.45 ? smooth((into - 0.22) / 0.45) : 0) - swell) / (0.05 * SR);
    wander += (about(rnd, 1) - wander) * 0.0009;
    turn += own / SR;
    const wave = Math.sin(TAU * turn);
    const scoop = -28 * Math.exp(-Math.max(0, t - begin) / 0.035);
    const f = hz(tone) * cents(swell * depth * wave + 26 * wander + scoop);
    phase += f / SR;
    phase -= Math.floor(phase);
    const breathing = 1 + 0.1 * swell * wave + 1.6 * wander;
    const noise = rnd() * 2 - 1;
    let x = 0;
    for (let k = 0; k < partials.length; k += 1) {
      // Higher partials come in only when there is enough breath, and sway more.
      const a = partials[k] * (k ? (0.35 + 0.65 * loud) * (1 + 0.16 * k * swell * wave) : 1);
      x += a * Math.sin(TAU * phase * (k + 1));
      // Air in the tube rings at the same places: noise through a narrow door that moves with the note.
      const state = ringing[k];
      const g = 2 * Math.sin(Math.PI * Math.min(9000, f * (k + 1)) / SR);
      state[0] += g * state[1];
      state[1] += g * (noise - state[0] - 0.06 * state[1]);
      x += air * 0.055 * Math.sqrt(partials[k]) * state[1];
    }
    soft += 0.27 * (noise - soft);
    hiss += 0.09 * (soft - hiss);
    const start = Math.exp(-Math.max(0, t - begin) / 0.03);
    out[i] = loud * breathing * (x + air * (0.09 + 0.7 * start) * (soft - hiss));
  }
  return out;
}

/* ------------------------------------------------------------------ the scores */
/**
 * beats, strong (how far apart the strong beats are), key (step 1 of the lines), up (it sounds so many semitones higher than
 * it is written), the chords, how a hand grips them, and the lines. check() reads all of it.
 */
export const SCORES = {
  /**
   * Bars 1-10: a question that dips, climbs and hangs in the air, and high above it two soft notes: the answer. Then no
   * answer for four bars. From bar 11 the answer's falling third is the tune, the low strings climb a whole octave, one
   * step a bar, and the melody comes down to meet them: two voices that move towards each other.
   */
  apology: {
    beats: 80,
    strong: 2,
    key: 60,
    up: 1,
    scale: MAJOR,
    chords: changes(`Fmaj9:4 | C/E:4 | F69:4 | C/E:4 | Dm9:4 | G7sus4:2 G7:2 | Fmaj9:4 | C/E:4 | Am7:4 | G7sus4:2 G7:2
      | Cadd9:4 | Dm7:4 | C/E:4 | Fmaj7:4 | C/G:4 | Am7:4 | G/B:4 | Cadd9:4 | Fmaj9:4 | G7sus4:4`),
    hands: {
      Fmaj9: ['F2', 'C3', 'A3', 'C4', 'E4'], F69: ['F2', 'C3', 'A3', 'D4', 'G4'], 'C/E': ['E2', 'C3', 'G3', 'C4', 'E4'], Dm9: ['D2', 'A2', 'F3', 'C4', 'E4'],
      G7sus4: ['G2', 'D3', 'C4', 'D4', 'F4'], G7: ['G2', 'D3', 'B3', 'D4', 'F4'], Am7: ['A2', 'E3', 'G3', 'C4', 'E4'], Cadd9: ['C2', 'G2', 'E3', 'G3', 'D4'],
      Dm7: ['D2', 'A2', 'F3', 'A3', 'C4'], Fmaj7: ['F2', 'C3', 'A3', 'C4', 'E4'], 'C/G': ['G2', 'E3', 'G3', 'C4', 'E4'], 'G/B': ['B2', 'G3', 'B3', 'D4', 'G4'],
    },
    lines: {
      ask: line(`-:4 | -:2.5 6:.5 3:.5 5:.5 | 1':1.5 2':2.5 | -:2.5 6:.5 3:.5 5:.5 | 3':1.5 2':2.5 | -:2.5 6:.5 5:.5 2':.5
        | 3':1.5 5':.5 1':1 6:1 | 5:2 -:.5 3:.5 5:.5 6:.5 | 1':1 2':.5 3':.5 5':2 | 2':2.5 7:.5 2':.5 4':.5
        | 5':1.5 3':1 4':.5 3':.5 2':.5 | 6':1.5 4':1 5':.5 4':.5 3':.5 | 5':1.5 3':1 5':.5 6':.5 7':.5 | 1'':2.5 6':.5 5':.5 4':.5
        | 5':1.5 3':1 4':.5 3':.5 2':.5 | 3':1.5 1':1 2':.5 1':.5 7:.5 | 2':1.5 7:1 6:.5 7:.5 2':.5 | 1':4 | -:4 | -:4`),
      answer: line(`-:2.5 5':.5 3':1 | -:4 | -:2.5 5':.5 3':1 | -:4 | -:2.5 6':.5 4':1 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4
        | 3':1.5 1':1 2':.5 1':.5 7:.5 | 1':1.5 6:1 7:.5 6:.5 5:.5 | 7:1.5 5:1 4:.5 5:.5 7:.5 | 3:2.5 5':.5 3':1 | 6':1.5 5':2.5 | 4':1.5 2':2.5`),
      cello: line('-:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:2 G2:2 | C3:4 | D3:4 | E3:4 | F3:4 | G3:4 | A3:4 | B3:4 | C4:4 | A3:4 | G3:4'),
      viola: line('-:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | E4:4 | F4:4 | G4:4 | A4:4 | G4:4 | G4:4 | G4:4 | E4:4 | E4:4 | D4:4'),
      second: line('-:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | G3:4 | A3:4 | C4:4 | C4:4 | C4:4 | C4:4 | D4:4 | G3:4 | C4:4 | C4:4'),
    },
  },

  /** Four bars of the bass finding its way, then a tune in three parts: tiptoe, tiptoe, jump; a wider middle; tiptoe again. */
  series: {
    beats: 112,
    strong: 2,
    key: 65,
    up: 0,
    scale: MAJOR,
    chords: changes(`F6:4 | F#dim7:4 | Gm7:4 | C7:4
      | F6:2 F#dim7:2 | Gm7:2 C7:2 | Am7:2 Abdim7:2 | Gm7:2 C7:2 | Cm7:2 F7:2 | Bb6:2 Bdim7:2 | F/C:2 D7b9:2 | Gm7:2 C7:2
      | Bbmaj7:4 | Bbm6:2 Eb9:2 | Am7:4 | D7b9:4 | Gm7:4 | G7:4 | C9sus:4 | C7:4
      | F6:2 F#dim7:2 | Gm7:2 C7:2 | Am7:2 Abdim7:2 | Gm7:2 C7:2 | Cm7:2 F7:2 | Bb6:2 Bdim7:2 | F/C:2 D7b9:2 | Gm7:2 C7:2`),
    hands: {
      F6: ['A3', 'D4', 'F4'], 'F#dim7': ['A3', 'C4', 'Eb4'], Gm7: ['Bb3', 'D4', 'F4'], C7: ['Bb3', 'C4', 'E4'], Am7: ['G3', 'C4', 'E4'], Abdim7: ['Ab3', 'D4', 'F4'],
      Cm7: ['Bb3', 'Eb4', 'G4'], F7: ['A3', 'Eb4', 'F4'], Bb6: ['Bb3', 'D4', 'G4'], Bdim7: ['Ab3', 'D4', 'F4'], 'F/C': ['A3', 'C4', 'F4'], D7b9: ['A3', 'C4', 'F#4'],
      Bbmaj7: ['A3', 'D4', 'F4'], Bbm6: ['G3', 'Db4', 'F4'], Eb9: ['G3', 'Db4', 'F4'], G7: ['B3', 'D4', 'F4'], C9sus: ['Bb3', 'D4', 'F4'],
    },
    lines: {
      vibes: line(`1'.:.5 -:3.5 | -:2.5 b7':.5 5'.:1 | -:4 | -:2.5 2':.5 7.:1
        | -:.5 5:.5 #4:.5 5:.5 3':1 -:1 | -:.5 4:.5 3:.5 4:.5 2':1 -:1 | -:.5 3:.5 #2:.5 3:.5 1':1 -:1 | -:.5 2:.5 #1:.5 2:.5 7:1 -:1
        | b7:1.5 6:.5 5:1 3:1 | 6:1.5 1':.5 b3':1 1':.5 6:.5 | 3':1.5 1':.5 #1':1 6:1 | 2':.5 1':.5 6:.5 4:.5 5:1.5 -:.5
        | 3':2.5 1':.5 2':1 | 2':1.5 1':.5 b6:2 | 5:1.5 7:.5 2':2 | 3':1 #1':1 b7:1 6:1
        | 4:1.5 6:.5 2':1 4':1 | #4':1.5 2':.5 1':1 2':1 | 5':1.5 4':.5 1':1 2':1 | 7.:.5 -:3.5
        | -:.5 5:.5 #4:.5 5:.5 3':.5 5'.:.5 -:1 | -:.5 4:.5 3:.5 4:.5 2':.5 4'.:.5 -:1 | -:.5 3:.5 #2:.5 3:.5 1':1 -:1 | -:.5 2:.5 #1:.5 2:.5 7:1 -:1
        | b7:1.5 6:.5 5:1 3:1 | 6:1.5 1':.5 b3':1 1':.5 6:.5 | 3':1.5 1':.5 #1':1 6:1 | 2':.5 1':.5 6:.5 4:.5 5:.5 6:.5 7:1`),
      bass: line(`F2:1.5 F2:.5 A2:1 C3:1 | F#2:1.5 F#2:.5 A2:1 C3:1 | G2:1.5 G2:.5 Bb2:1 D3:1 | C3:1 Bb2:1 G2:1 E2:1
        | F2:1 C3:1 F#2:1 A2:1 | G2:1 D3:1 C3:1 Bb2:1 | A2:1 E2:1 Ab2:1 F2:1 | G2:1 D3:1 C3:1 B2:1
        | C3:1 G2:1 F2:1 A2:1 | Bb2:1 D3:1 B2:1 D3:1 | C3:1 A2:1 D3:1 A2:1 | G2:1 D3:1 C3:1 A2:1
        | Bb2:1 F2:1 A2:1 F2:1 | Bb2:1 Db3:1 Eb3:1 Bb2:1 | A2:1 C3:1 E3:1 C3:1 | D3:1 A2:1 F#2:1 A2:1
        | G2:1 A2:1 Bb2:1 D3:1 | G2:1 B2:1 D3:1 B2:1 | C3:1 G2:1 Bb2:1 B2:1 | C3:1 Bb2:1 G2:1 E2:1
        | F2:1 C3:1 F#2:1 A2:1 | G2:1 D3:1 C3:1 Bb2:1 | A2:1 E2:1 Ab2:1 F2:1 | G2:1 D3:1 C3:1 B2:1
        | C3:1 G2:1 F2:1 A2:1 | Bb2:1 D3:1 B2:1 D3:1 | C3:1 A2:1 D3:1 A2:1 | G2:1 D3:1 C2:1 E2:1`),
    },
  },

  /** One cheeky shape, low, high, wait, nearly, there, and a slide down, that changes its face with every chord; then a cosy middle. */
  period: {
    beats: 128,
    strong: 2,
    key: 72,
    up: 0,
    scale: MAJOR,
    chords: changes(`C6:4 | G7:4
      | C6:4 | E7:4 | Am:4 | C7:4 | F:4 | Fm6:4 | C/G:2 A7:2 | Dm7:2 G7:2
      | C6:4 | E7:4 | Am:4 | C7:4 | F:4 | Fm6:4 | D7:2 G7:2 | C6:4
      | F:4 | C/E:4 | Dm7:4 | Am7:4 | F:4 | E7:4 | Am:2 D7:2 | G7sus4:2 G7:2
      | C6:4 | E7:4 | Am:2 C7:2 | F:2 Fm6:2 | C/G:2 G7:2 | C6:4`),
    // the four strings of a ukulele, as they lie: g c e a
    hands: {
      C6: ['G4', 'C4', 'E4', 'A4'], G7: ['G4', 'D4', 'F4', 'B4'], E7: ['G#4', 'D4', 'E4', 'B4'], Am: ['A4', 'C4', 'E4', 'A4'], C7: ['G4', 'C4', 'E4', 'Bb4'], F: ['A4', 'C4', 'F4', 'A4'],
      Fm6: ['Ab4', 'D4', 'F4', 'C5'], 'C/G': ['G4', 'C4', 'E4', 'C5'], A7: ['G4', 'C#4', 'E4', 'A4'], Dm7: ['A4', 'D4', 'F4', 'C5'], D7: ['A4', 'C4', 'F#4', 'A4'], 'C/E': ['G4', 'C4', 'E4', 'C5'],
      Am7: ['G4', 'C4', 'E4', 'A4'], G7sus4: ['G4', 'D4', 'F4', 'C5'],
    },
    lines: {
      whistle: line(`-:4 | -:4
        | 3:.5 1':.5 -:.5 #4:.5 5:1 ~3:1 | 3:.5 7:.5 -:.5 5:.5 #5:1 ~3:1 | 6:.5 3':.5 -:.5 7:.5 1':1 ~6:1 | 5:.5 3':.5 -:.5 6:.5 b7:1 ~5:1
        | 4:.5 1':.5 -:.5 #5:.5 6:1 ~4:1 | 4:.5 1':.5 -:.5 5:.5 b6:1 ~4:1 | 5:.5 1':.5 ~3':1 #1':1 ~6:1 | 2':.5 1':.5 6:1 7:1 5:1
        | 3:.5 1':.5 -:.5 #4:.5 5:1 ~3:1 | 3:.5 7:.5 -:.5 5:.5 #5:1 ~3:1 | 6:.5 3':.5 -:.5 7:.5 1':1 ~6:1 | 5:.5 3':.5 -:.5 6:.5 b7:1 ~5:1
        | 4:.5 1':.5 -:.5 #5:.5 6:1 ~4:1 | 4:.5 1':.5 -:.5 5:.5 b6:1 ~4:1 | 2':.5 3':.5 2':.5 6:.5 7:.5 2':.5 ~5':1 | ~1':1.5 -:2.5
        | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4 | -:4
        | 3:.5 1':.5 -:.5 #4:.5 5:1 ~3:1 | 3:.5 7:.5 -:.5 5:.5 #5:1 ~3:1 | 6:.5 1':.5 ~3':1 b7:.5 1':.5 ~5:1 | 6:.5 1':.5 ~4':1 b6:.5 1':.5 ~4':1
        | 3':1.5 2':.5 7:.5 1':.5 ~2':1 | 1':1 -:3`),
      bells: line(`-:4 | -:4 | -:4 | -:4 | -:4 | -:3 5':.5 b7':.5 | -:4 | -:4 | -:4 | -:3 5':1
        | -:1 5':.5 -:2.5 | -:1 #5':.5 -:2.5 | -:1 6':.5 -:2.5 | -:3 5':.5 b7':.5 | -:1 6':.5 -:2.5 | -:1 b6':.5 -:2.5 | -:4 | -:2 3':.5 5':.5 1'':1
        | 6':1.5 5':.5 4':1 1'':1 | 5':3 -:1 | 4':1.5 3':.5 2':1 6':1 | 3':3 -:1 | 6':1 1'':1 4':1 1'':1 | 3'':1.5 2'':.5 7':1 #5':1 | 1'':1 6':1 #4':1 6':1 | 5':1 1'':1 7':1 2'':1
        | -:1 5':.5 -:2.5 | -:1 #5':.5 -:2.5 | -:4 | -:4 | -:4 | -:3 1'':1`),
      bass: line(`C3:2 G2:2 | G2:2 D3:2
        | C3:2 G2:2 | E3:2 B2:2 | A2:2 E3:2 | C3:2 Bb2:2 | A2:2 C3:2 | Ab2:2 C3:2 | G2:2 A2:2 | D3:2 G2:2
        | C3:2 G2:2 | E3:2 B2:2 | A2:2 E3:2 | C3:2 Bb2:2 | A2:2 C3:2 | Ab2:2 C3:2 | D3:2 G2:2 | C3:2 G2:2
        | F2:2 C3:2 | E2:2 C3:2 | D3:2 A2:2 | A2:2 E3:2 | F2:2 C3:2 | E2:2 B2:2 | A2:2 D3:2 | G2:2 D3:2
        | C3:2 G2:2 | E3:2 B2:2 | A2:2 C3:2 | F3:2 F2:2 | G2:2 G2:2 | C3:2 C3:2`),
    },
  },
};

/**
 * The wedding is put together from cycles of eight beats, on five notes only: S R G P N, steps 1 2 3 5 7. ground: what each
 * half cycle leans on (the drone is C and G throughout). drums: one word per eighth, see BOLS; "tt" is two sixteenths.
 */
const CYCLES = {
  open: { ground: 'C:4 C:4', tune: '1*:2 -:2 5:.5 3:.5 5:.5 7:.5 5*:2', drums: 'D - - - - - - - - - - - N tt D tt' },
  call: { ground: 'C:4', tune: '5:.5 3:.5 5:.5 7:.5 5*:2', drums: '- - - - N tt D tt' },
  A1: { ground: 'C:4 C:4', tune: "(7)5:1.5 3:.5 5:1 7:.5 1':.5 ~5*:2 -:1 3:.5 2:.5", drums: 'D - N T N K d N N - N T N K d N' },
  A2: { ground: 'G:4 G:4', tune: '(3)2:1.5 3:.5 5:1 3:.5 2:.5 ~7,*:2 -:1 1:.5 2:.5', drums: 'D - N T N K d N N - N tt N K d N' },
  A3: { ground: 'C:4 C:4', tune: "(7)5:1.5 3:.5 5:1 7:.5 2':.5 ~1'*:3 -:1", drums: 'D - N T N K d N N - N T N K d N' },
  A4: { ground: 'G:4 C:4', tune: '7:1 ~5:1 3:.5 5:.5 3:.5 2:.5 ~1*:3 -:1', drums: 'D - N T N K d N N - N T D tt D tt' },
  B1: { ground: 'C:4 C:4', tune: "5:1 ~7:1 1'*:2 3':1.5 1':.5 ~2'*:2", drums: 'D - - T N - d - N - - T N - d N' },
  B2: { ground: 'C:4 C:4', tune: "(2')1':1.5 7:.5 ~5*:2 3:.5 5:.5 7:1 ~5*:2", drums: 'D - - T N - d - N - - tt N - d N' },
  B3: { ground: 'C:4 G:4', tune: "(2'+1')3':2 ~1':.5 2':.5 ~7:1 2':1.5 1':.5 ~5*:2", drums: 'D - - T N - d N N - - T N K d N' },
  B4: { ground: 'C:4 G:4', tune: '3:1.5 2:.5 5:1 3:1 ~2*:3 -:1', drums: 'D - N T N K d N N - N tt D tt D tt' },
  // The same five notes three times over; the third time their last one is the first beat of what follows.
  thrice: { ground: 'G:4 C:4', tune: '7:.5 5:.5 3:.5 2:.5 1:1 7:.5 5:.5 3:.5 2:.5 1:1 7:.5 5:.5 3:.5 2:.5', drums: 'N K N T D - N K N T D - N K N T' },
};

/** "open A1/santoor A2/flute thrice/both" → a score. */
function weddingScore(form) {
  const row = form.split(' ').map((word) => word.split('/'));
  const parts = [];
  let at = 0;
  for (const [name, lead = 'santoor'] of row) {
    const { ground, tune, drums } = CYCLES[name];
    const beats = drums.split(' ').length / 2;
    parts.push({ name, lead, at, beats, chords: changes(ground, beats), notes: line(tune, beats), drums: drums.split(' ') });
    at += beats;
  }
  const later = (list, by) => list.map((one) => ({ ...one, at: one.at + by }));
  const led = (...names) => parts.filter((p) => names.includes(p.lead)).flatMap((p) => later(p.notes, p.at));
  return {
    beats: at,
    strong: 4,
    key: 72,
    up: 0,
    scale: [0, 2, 4, 7, 11],
    chords: parts.flatMap((p) => later(p.chords, p.at)),
    parts,
    lines: { santoor: led('santoor', 'both'), flute: led('flute', 'both') },
  };
}
SCORES.wedding = weddingScore(`open A1/santoor A2/santoor A3/santoor A4/santoor B1/flute B2/flute B3/flute B4/flute
  A1/both A2/both A3/both A4/both thrice/both`.replace(/\s+/g, ' '));
/** For the video: `landing` is when the last note falls (s). It rings until the end. */
const ENDINGS = {
  32: { landing: 28.4, form: 'A1/santoor A2/santoor A3/flute A4/flute thrice/both' },
  40: { landing: 35.4, form: 'open A1/santoor A2/santoor A3/flute A4/flute thrice/both' },
  48: { landing: 43.4, form: 'call A1/santoor A2/santoor A3/flute A4/flute B3/flute B4/flute thrice/both' },
  56: { landing: 51.8, form: 'A1/santoor A2/santoor A3/flute A4/flute B1/flute B2/flute B3/flute B4/flute thrice/both' },
};
for (const [seconds, { form }] of Object.entries(ENDINGS)) SCORES[`wedding-${seconds}`] = weddingScore(form);

/* ------------------------------------------------------------------ the players */
const loopTape = (name) => new Tape(Math.round(LOOPS[name] * SR), true);
const barOf = (beat, bar = 4) => Math.floor(beat / bar + 1e-9);

function playApology() {
  const { beats, chords, hands, lines, key, up } = SCORES.apology;
  const rnd = dice(66);
  // The player waits a little before the question that gets no answer, and at the very end.
  const lean = (b) => ({ 38: 0.05, 39: 0.12, 71: 0.05, 78: 0.06, 79: 0.12 }[b] || 0.018 * Math.sin(TAU * b / 16));
  const when = clock({ beats, seconds: LOOPS.apology, lean });
  const piano = loopTape('apology');
  const bowed = loopTape('apology');
  // The pedal holds a whole bar; if the chord changes inside it, only what belongs to the new one rings on.
  const pedal = (m, beat) => {
    const bar = barOf(beat);
    const change = chords.find((c) => c.at > beat && barOf(c.at) === bar && !tones(c.name).includes(m % 12));
    return when(change ? change.at : 4 * bar + 4);
  };
  const play = (m, beat, touch, pan, until = pedal(m, beat)) => {
    const t = when(beat) + about(rnd, 0.011);
    piano.add(feltPiano(rnd, m + up, touch * (1 + about(rnd, 0.1)), until + 0.05 - t), t, 1, pan);
  };
  chords.forEach(({ at, beats: long, name }) => {
    const bar = barOf(at);
    const full = bar >= 10 && bar < 18;
    let figure = full ? [0, 1, 2, 3, 4, 3, 2, 1] : bar % 2 ? [0, 1, 2, 3, 4] : [0, 1, 2];
    if (at % 4) figure = [2, null, 1]; // the suspended chord gives way in the middle of the bar
    figure.slice(0, long * 2).forEach((string, i) => {
      if (string === null) return;
      const touch = (string ? 0.24 : 0.31) * (full ? 0.94 : 1.1) * (1 - 0.035 * i);
      play(pitch(hands[name][string]), at + i / 2, touch, -0.22 + 0.07 * string);
    });
  });
  // Two notes a semitone apart would blur under the pedal: the first one is let go when the second one comes.
  const sung = [...lines.ask, ...lines.answer].sort((a, b) => a.at - b.at);
  const letGo = (n, m) => {
    const near = sung.find((o) => o.at > n.at && barOf(o.at) === barOf(n.at) && Math.abs(pitch(o.step, key) - m) === 1);
    return near && when(near.at);
  };
  for (const n of lines.ask) {
    const bar = barOf(n.at);
    const touch = (bar < 6 ? 0.52 : bar < 10 ? 0.56 : bar < 14 ? 0.61 : 0.55) * (n.beats > 1 ? 1.08 : 0.92);
    const m = pitch(n.step, key);
    play(m, n.at + 0.02, touch, 0.02, letGo(n, m));
  }
  for (const n of lines.answer) {
    const m = pitch(n.step, key);
    play(m, n.at + 0.05, barOf(n.at) >= 14 && barOf(n.at) < 17 ? 0.28 : 0.4, 0.3, letGo(n, m));
  }
  const swell = (beat) => (beat < 40 ? 0.5 : beat < 72 ? 1 : beat < 76 ? 0.7 : 0.4);
  const held = (list, shift = 0) => list.map((n) => ({ from: when(n.at), to: when(n.at + n.beats), m: pitch(n.step) + up + shift, level: swell(n.at) }));
  strings(rnd, bowed, held(lines.cello), { players: 3, pan: -0.16 });
  strings(rnd, bowed, held(lines.cello, -12), { players: 1, pan: 0.05, level: 0.5 });
  strings(rnd, bowed, held(lines.viola), { players: 3, pan: 0.36, level: 0.42 });
  strings(rnd, bowed, held(lines.second), { players: 2, pan: -0.42, level: 0.42 });
  return {
    parts: [
      { name: 'piano', tape: piano, lufs: -20, send: 0, body: body(rnd, 'piano') },
      { name: 'strings', tape: bowed, lufs: -26, send: 3, body: body(rnd, 'cello'), shape: [filter('low', 3200, 0.6)] },
    ],
    room: { answer: room(rnd, { t60: [1.5, 1.2, 0.55], walls: [6, 9, 13, 17, 22, 29, 37], start: 16 }), wet: -13 },
  };
}

function playSeries() {
  const { beats, chords, hands, lines, key } = SCORES.series;
  const rnd = dice(92);
  const when = clock({ beats, seconds: LOOPS.series, swing: 0.635 });
  const [vibes, keys, bass, drum] = ['vibes', 'keys', 'bass', 'drum'].map(() => loopTape('series'));
  const chordAt = (beat) => chords.findLast((c) => c.at <= (beat % beats) + 1e-6);
  for (const n of lines.vibes) {
    const m = pitch(n.step, key);
    const t = when(n.at) + 0.012 + about(rnd, 0.008);
    const stop = n.mark === '.' ? 0.13 : when(n.at + n.beats) - when(n.at) + 0.05;
    const accent = n.at % 1 ? 0.5 : 0.6;
    vibes.add(vibraphone(rnd, m, accent * (1 + about(rnd, 0.12)) * (m > 80 ? 1.08 : 1), stop), t, 1, (m - 76) / 40);
  }
  // The electric piano answers in the gaps, then nudges on the off-beats, then lies under the middle part.
  const answers = '- - - - - - s s';
  const nudges = '- - - s - - - s';
  const lies = 'l - - - - s - -';
  for (let bar = 0; bar < beats / 4; bar += 1) {
    const inTune = bar >= 4 && bar < 12 ? bar - 4 : bar >= 20 ? bar - 20 : -1;
    const word = bar < 4 ? nudges : inTune < 0 ? (bar === 19 ? 's - - - - - - -' : lies) : inTune < 4 ? answers : nudges;
    word.split(' ').forEach((mark, i) => {
      if (mark === '-') return;
      const beat = bar * 4 + i / 2;
      const chord = chordAt(i === 7 ? beat + 0.5 : beat); // the last nudge already means the next bar
      const long = mark === 'l' ? when(beat + 2.3) - when(beat) : 0.12 + 0.05 * rnd();
      hands[chord.name].forEach((name, k) => {
        const sound = electricPiano(rnd, pitch(name), (mark === 'l' ? 0.5 : 0.6) * (1 + about(rnd, 0.12)), long);
        keys.add(sound, when(beat) + about(rnd, 0.006) + 0.004 * k, 1, -0.34 + 0.06 * k);
      });
    });
  }
  for (const n of lines.bass) {
    const t = when(n.at) - 0.006 + about(rnd, 0.007);
    const touch = (n.at % 2 ? 0.52 : 0.6) * (1 + about(rnd, 0.1));
    bass.add(doubleBass(rnd, pitch(n.step), touch, when(n.at + n.beats) - when(n.at) - 0.02), t, 1, 0.04);
  }
  const stopped = (beat) => beat >= 77 && beat < 80; // the bass walks back alone
  brushCircles(rnd, drum, when, beats, (b) => (stopped(b) ? 0.12 : b < 16 ? 0.34 : 0.42));
  for (let b = 0; b < beats; b += 1) {
    if (stopped(b)) continue;
    const back = b % 2 === 1;
    drum.add(brushTap(rnd, (back ? 0.5 : 0.24) * (b < 16 ? 0.8 : 1) * (1 + about(rnd, 0.15))), when(b) + about(rnd, 0.005), 1, 0.12);
    if (back && b >= 16) drum.add(brushTap(rnd, 0.2 * (1 + about(rnd, 0.2))), when(b + 0.5) + about(rnd, 0.006), 1, 0.14);
  }
  return {
    parts: [
      { name: 'vibes', tape: vibes, lufs: -21.5, send: 1 },
      { name: 'keys', tape: keys, lufs: -28, send: 0, shape: [filter('high', 130), filter('low', 2600)] },
      { name: 'bass', tape: bass, lufs: -24.5, send: -9, body: body(rnd, 'bass') },
      { name: 'drum', tape: drum, lufs: -31, send: -3 },
    ],
    room: { answer: room(rnd, { t60: [1.5, 1.35, 0.7], walls: [11, 16, 21, 27, 36, 44, 58], start: 24 }), wet: -13 },
  };
}

function playPeriod() {
  const { beats, chords, hands, lines, key } = SCORES.period;
  const rnd = dice(104);
  const when = clock({ beats, seconds: LOOPS.period, swing: 0.57 });
  const [uke, low, lips, bells, fingers] = ['uke', 'low', 'lips', 'bells', 'fingers'].map(() => loopTape('period'));
  const chordAt = (beat) => chords.findLast((c) => c.at <= beat + 1e-6);
  const string = (beat, late, s, touch, how) => {
    const sound = pluck(rnd, pitch(hands[chordAt(beat).name][s]), touch, how);
    uke.add(sound, when(beat) + about(rnd, 0.006) + late, 1, -0.24 + 0.05 * s);
  };
  const strum = (beat, touch, up, stop) => (up ? [3, 2, 1] : [0, 1, 2, 3]).forEach((s, i) => {
    const how = { stop: stop - i * 0.008, damp: 0.07, tip: up ? 3200 : 2500 };
    string(beat, i * (up ? 0.007 : 0.011), s, touch * (1 + about(rnd, 0.12)) * (up ? 0.8 : 1), how);
  });
  for (let bar = 0; bar < beats / 4; bar += 1) {
    const at = bar * 4;
    if (bar >= 18 && bar < 26) {
      // the cosy part: one string after the other, until the fingers move to the next chord
      [3, 1, 2, 3, 1, 2, 3].forEach((s, i) => {
        const beat = at + (i + 1) / 2;
        const moves = chords.find((c) => c.at > beat).at;
        string(beat, 0, s, 0.42 * (1 + about(rnd, 0.14)), { long: 2.2, stop: when(moves) - when(beat) });
      });
    } else if (bar === 31) {
      strum(at + 1, 0.5, false, 0.14);
    } else {
      strum(at + 1, 0.55, false, 0.17);
      strum(at + 1.5, 0.36, true, 0.13);
      strum(at + 3, 0.55, false, 0.17);
      strum(at + 3.5, 0.4, true, 0.2);
    }
  }
  for (const n of lines.bass) {
    const how = { at: 0.2, tip: 1300, tail: 700, long: 3.2, stop: when(n.at + n.beats) - when(n.at) - 0.12 };
    low.add(pluck(rnd, pitch(n.step), (n.at % 4 ? 0.42 : 0.5) * (1 + about(rnd, 0.1)), how), when(n.at) + about(rnd, 0.005), 1, 0.12);
  }
  const blown = lines.whistle.map((n) => ({
    from: when(n.at) + 0.008, to: when(n.at + n.beats) - (n.beats < 1 ? 0.05 : 0.09), m: pitch(n.step, key), slide: n.slide, grace: [],
    level: (n.at % 1 ? 0.8 : 0.95) * (1 + about(rnd, 0.08)),
  }));
  // A slide needs breath: the note before it holds on until it arrives.
  blown.forEach((n, i) => { if (n.slide) blown[i - 1].to = n.from; });
  blow(rnd, lips, blown, { partials: [1, 0.09, 0.05, 0.018], air: 0.9, glide: 0.09, sway: [5.6, 22], attack: 0.022 }, 0.08);
  for (const n of lines.bells) {
    const touch = (n.at >= 72 && n.at < 104 ? 0.5 : 0.34) * (1 + about(rnd, 0.1)); // in the cosy part they have the tune
    bells.add(glockenspiel(rnd, pitch(n.step, key), touch), when(n.at) + about(rnd, 0.005), 1, 0.38);
  }
  for (let b = 5; b < beats; b += 2) {
    if ((b >= 72 && b < 103) || b > 125.5) continue;
    fingers.add(snap(rnd, 0.5 * (1 + about(rnd, 0.15))), when(b) - 0.014 + about(rnd, 0.003), 1, -0.1);
    fingers.add(snap(rnd, 0.24 * (1 + about(rnd, 0.3))), when(b) - 0.006 + about(rnd, 0.006), 1, 0.5);
  }
  return {
    parts: [
      { name: 'whistle', tape: lips, lufs: -22.5, send: 2 },
      { name: 'ukulele', tape: uke, lufs: -23, send: -2, body: body(rnd, 'ukulele') },
      { name: 'low string', tape: low, lufs: -24.5, send: -5, body: body(rnd, 'guitar') },
      { name: 'bells', tape: bells, lufs: -28.5, send: 3 },
      { name: 'fingers', tape: fingers, lufs: -31, send: 1 },
    ],
    room: { answer: room(rnd, { t60: [0.62, 0.55, 0.35], walls: [4, 7, 10, 14, 19, 25], start: 9, near: 0.8 }), wet: -12 },
  };
}

/** What the words in the drum lines mean: strokes of the right and the left hand together. */
const BOLS = { D: [['na', 1], ['ge', 1]], d: [['tin', 0.8], ['ge', 0.75]], N: [['na', 0.7]], T: [['tin', 0.55]], K: [['ke', 0.4]], t: [['te', 0.3]] };
const BAMBOO = { partials: [1, 0.3, 0.14, 0.05, 0.03, 0.015], air: 1, glide: 0.17, sway: [5.1, 17], attack: 0.045 };

/** Without `seconds` the loop, with them one of the four tracks for the video. */
function playWedding(seconds) {
  const { beats, chords, parts, lines, key } = seconds ? SCORES[`wedding-${seconds}`] : SCORES.wedding;
  const rnd = dice(84);
  const landing = seconds ? ENDINGS[seconds].landing : LOOPS.wedding;
  const start = !seconds ? 0 : lines.santoor[0].grace.length ? 0.095 : 0.01;
  const slower = (b) => (seconds && b >= beats - 5 ? 0.045 * (b - beats + 6) : 0);
  const beat = clock({ beats, seconds: landing - start, lean: slower });
  const when = (b) => start + beat(b);
  const tape = () => (seconds ? new Tape(Math.round(seconds * SR), false) : loopTape('wedding'));
  const [dulcimer, flute, drums, drone, brass] = [tape(), tape(), tape(), tape(), tape()];
  const hit = (m, t, touch) => {
    dulcimer.add(santoor(rnd, m, touch * (1 + about(rnd, 0.1))), t + about(rnd, 0.005), 1, clamp((m - 76) / 34, -0.45, 0.45));
  };
  const strike = (stroke, t, touch) => {
    const right = Boolean(STROKES[stroke]);
    drums.add((right ? rightDrum : leftDrum)(rnd, stroke, touch, key - 12), t, 1, right ? 0.2 : -0.18);
  };
  /** The mallet bounces on the string: quick, soft at first, swelling, then dying away. */
  const roll = (m, from, long, touch) => {
    const step = 0.082;
    for (let t = step, i = 1; t < long * 0.8; t += step * (1 + about(rnd, 0.06)), i += 1) {
      hit(m, from + t, touch * (0.26 + 0.3 * Math.sin(Math.PI * t / long)) * (i % 2 ? 0.85 : 1));
    }
  };
  /** All of it from the bottom up: where a long phrase lands. */
  const strum = (t, touch) => [48, 55, 60, 64, 67, 72].forEach((m, i) => hit(m, t + 0.024 * i, touch * (1 - 0.06 * i)));
  const partAt = (at) => parts.findLast((p) => p.at <= at + 1e-6);
  for (const n of lines.santoor) {
    const { lead, name } = partAt(n.at);
    const above = lead === 'both' && name !== 'thrice'; // beside the flute it plays an octave higher, and softer
    const m = pitch(n.step, key) + (above ? 12 : 0);
    const touch = above ? 0.3 : 0.56 * (n.at % 1 ? 0.88 : 1);
    n.grace.forEach((g, i) => hit(pitch(g, key) + (above ? 12 : 0), when(n.at) - 0.085 * (n.grace.length - i), touch * 0.5));
    hit(m, when(n.at), touch);
    if (lead === 'santoor' && n.at % 2 === 0) hit(m - 12, when(n.at) + 0.012, touch * 0.55);
    const long = when(n.at + n.beats) - when(n.at);
    if (n.mark === '*') roll(m, when(n.at), long, touch);
    else if (n.beats === 1.5) hit(m, when(n.at + 1), touch * 0.45);
  }
  for (const c of chords) {
    const { lead, name, at } = partAt(c.at);
    if (name === 'thrice') continue;
    if (lead === 'santoor') {
      if (c.at === at || (name !== 'A1' && name !== 'A2')) continue;
      // It fills the rest in its own tune, low and soft.
      hit(pitch('5,', key), when(c.at + 2.5), 0.22);
      hit(pitch(c.name === 'C' ? '1' : '7,', key), when(c.at + 2.75), 0.22);
      continue;
    }
    // Under the flute it keeps a broken chord going: three, three and two.
    const figure = c.name === 'C' ? "1 3 5 1 3 5 1' 5" : '7, 2 5 7, 2 5 7 5';
    figure.split(' ').forEach((step, i) => hit(pitch(step, key - 12), when(c.at + i / 2), i % 3 ? 0.22 : 0.34));
  }
  const blown = lines.flute.map((n) => ({
    from: when(n.at), to: when(n.at + n.beats) - (n.beats > 1.5 ? 0.16 : 0), m: pitch(n.step, key), level: n.at % 4 ? 0.88 : 1,
    slide: n.slide, grace: n.grace.map((g) => pitch(g, key)),
  }));
  if (seconds) blown.push({ from: when(beats), to: when(beats) + 2.7, m: key, level: 0.9, slide: true, grace: [], last: true });
  blow(rnd, flute, blown, BAMBOO, 0.1);
  for (const part of parts) {
    part.drums.forEach((word, i) => {
      if (word === '-') return;
      [...word].forEach((letter, k) => {
        const t = when(part.at + i / 2 + k / 4) + about(rnd, 0.005);
        for (const [stroke, touch] of BOLS[letter]) strike(stroke, t, touch * (i % 8 ? 0.85 : 1) * (1 + about(rnd, 0.12)));
      });
    });
    if (part.name === 'open') strum(when(part.at), 0.36);
    const chimes = part.name === 'open' || part.name === 'call' ? 1 : part.beats / 2;
    for (let i = 0; i < chimes; i += 1) brass.add(fingerCymbals(rnd, i % 2 ? 0.16 : 0.34), when(part.at + 2 * i) + about(rnd, 0.006), 1, -0.4);
  }
  const threads = [55, 60, 60, 48].map((m) => tanpura(rnd, m));
  for (let b = 0; b < beats + (seconds ? 3 : 0); b += 1) {
    drone.add(threads[b % 4], when(b) + about(rnd, 0.03), 1 + about(rnd, 0.1), [-0.4, 0.3, 0.42, -0.2][b % 4]);
  }
  if (seconds) {
    // The last chord, and once more, far away, when it has almost gone.
    const t = when(beats);
    strum(t, 0.5);
    [72, 76, 79, 84].forEach((m, i) => hit(m, t + 1.35 + 0.15 * i, 0.2 - 0.02 * i));
    roll(72, t + 0.12, 1.1, 0.4);
    for (const [stroke, touch] of BOLS.D) strike(stroke, t, touch);
    brass.add(fingerCymbals(rnd, 0.5), t, 1, -0.4);
  }
  return {
    parts: [
      { name: 'santoor', tape: dulcimer, lufs: -23.5, send: 0, body: body(rnd, 'santoor') },
      { name: 'flute', tape: flute, lufs: -22, send: 3 },
      { name: 'drums', tape: drums, lufs: -25.5, send: -3, body: body(rnd, 'drums') },
      { name: 'drone', tape: drone, lufs: -31, send: 0 },
      { name: 'brass', tape: brass, lufs: -41, send: 3 },
    ],
    room: { answer: room(rnd, { t60: [1.9, 1.7, 0.85], walls: [9, 14, 20, 28, 37, 49, 63], start: 22 }), wet: -13 },
    fade: seconds ? 0.9 : 0,
  };
}

/* ------------------------------------------------------------------ mixing and writing */
/** Every part in its body and at its own loudness (LUFS), and some of it (`send`, dB) in the room they all share. */
function mixdown({ parts, room: { answer, wet }, fade = 0 }, onPart = () => {}) {
  const { length, loop } = parts[0].tape;
  const sum = new Tape(length, loop);
  const air = new Tape(length, loop);
  for (const { name, tape, lufs, send, body, shape = [] } of parts) {
    const part = treat(body ? through(tape, body) : tape, [filter('high', 34), ...shape]);
    const gain = dB(lufs - loudness(part));
    onPart(name, part, gain);
    sum.mix(part, gain);
    air.mix(part, gain * dB(send + wet));
  }
  for (let i = 0; i < length; i += 1) {
    const [l, r] = [air.L[i], air.R[i]];
    air.L[i] = 0.75 * l + 0.35 * r;
    air.R[i] = 0.35 * l + 0.75 * r;
  }
  const back = through(air, answer);
  onPart('room', back, 1);
  sum.mix(back);
  const last = Math.round(fade * SR);
  for (const side of [sum.L, sum.R]) for (let i = 0; i < last; i += 1) side[length - 1 - i] *= smooth(i / last);
  const energy = [sum.L, sum.R].map((side) => side.reduce((s, x) => s + x * x, 0));
  const all = dB(LUFS - loudness(sum));
  [sum.L, sum.R].forEach((side, s) => {
    const even = Math.sqrt((energy[0] + energy[1]) / (2 * energy[s])); // both sides equally loud
    for (let i = 0; i < length; i += 1) side[i] *= all * even;
  });
  limit(sum, dB(-3));
  return sum;
}

function ffmpeg(args, input) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-nostats', ...args], { input, maxBuffer: 1 << 28 });
  if (r.error) throw new Error(`${FFMPEG}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`ffmpeg: ${String(r.stderr).split('\n').slice(-6).join('\n')}`);
  return r;
}
/** What ffmpeg reads: `length` samples from `from` on. On a loop that may begin before 0 and end after the end. */
function samples({ L, R, length: whole }, { from = 0, length = whole, gain = 1 } = {}) {
  const both = new Float32Array(length * 2);
  for (let i = 0; i < length; i += 1) {
    const at = (from + i + 2 * whole) % whole;
    both[2 * i] = L[at] * gain;
    both[2 * i + 1] = R[at] * gain;
  }
  return Buffer.from(both.buffer);
}
const RAW = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', 'pipe:0'];

/** The check sum in the header LAME writes (CRC-16). */
function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1;
  }
  return crc;
}

/**
 * 128 kbit/s MP3 of a loop. An encoder that finds silence before the first and behind the last sample leaves a click there.
 * So it gets the ring: a piece of the end in front, a piece of the beginning behind. The header, where LAME notes how much
 * silence it added, tells a player to cut those off too. The cut lies 40 ms before the first beat, where it is quiet, and
 * where a frame begins: Safari starts decoding only one frame earlier.
 */
function mp3(tape, title, file) {
  const frame = 1152;
  const before = 2 * frame - 576 - 529; // with the silence that LAME and every decoder add: two frames
  const behind = 500 + (frame - (before + tape.length + 500) % frame) % frame; // fills the last one
  const ring = samples(tape, { from: -before - Math.round(0.04 * SR), length: before + tape.length + behind, gain: 1 / 0.95 }); // LAME takes 5 % off
  const tags = ['-map_metadata', '-1', '-metadata', `title=${title}`, '-fflags', '+bitexact'];
  ffmpeg([...RAW, ...tags, '-c:a', 'libmp3lame', '-b:a', '128k', '-f', 'mp3', '-y', file], ring);
  const data = fs.readFileSync(file);
  const info = data.indexOf('Info');
  if (info < 0) throw new Error(`${file} has no LAME header`);
  const head = info - 36; // the frame it lies in
  const cuts = data.readUIntBE(info + 141, 3) + before * 4096 + behind; // two numbers of 12 bits: in front, behind
  data.writeUIntBE(cuts, info + 141, 3);
  data.writeUInt16BE(crc16(data.subarray(head, head + 190)), head + 190);
  fs.writeFileSync(file, data);
}

/** 112 kbit/s AAC-LC in ADTS (the headers add 2.4), cut to the number of frames (1024 samples each) nearest to `seconds`. */
function aac(tape, seconds) {
  const known = String(ffmpeg(['-encoders']).stdout);
  const data = ffmpeg([...RAW, '-c:a', known.includes(' aac_at ') ? 'aac_at' : 'aac', '-b:a', '112k', '-f', 'adts', 'pipe:1'], samples(tape)).stdout;
  const frames = Math.round(seconds * SR / 1024);
  let at = 0;
  for (let i = 0; i < frames; i += 1) {
    if (data[at] !== 0xff || (data[at + 1] & 0xf6) !== 0xf0) throw new Error(`no AAC frame at byte ${at}`);
    at += ((data[at + 3] & 3) << 11) | (data[at + 4] << 3) | (data[at + 5] >> 5);
  }
  return data.subarray(0, at);
}

/** `write(file)` writes next to the place first, then the file moves there: nobody ever loads half of one. */
function put(dir, name, write) {
  const file = path.join(dir, name);
  const unfinished = path.join(dir, `.${process.pid}-${name}`);
  try {
    write(unfinished);
    fs.renameSync(unfinished, file);
  } finally {
    fs.rmSync(unfinished, { force: true });
  }
  const text = String(ffmpeg(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr);
  const [, lufs, peak] = /Summary:[^]*?I:\s+(-?[\d.]+) LUFS[^]*?Peak:\s+(-?[\d.]+) dBFS/.exec(text) || [];
  console.log(`${name}: ${(fs.statSync(file).size / 1e6).toFixed(2)} MB, ${lufs} LUFS, true peak ${peak} dB`);
}

const TITLES = { apology: 'Small Answer', series: 'Row Seven', period: "Kettle's On", wedding: 'Marigold Road' };
const PLAYERS = { apology: playApology, series: playSeries, period: playPeriod, wedding: playWedding };

function main(argv) {
  const value = (flag) => { const i = argv.indexOf(flag); return i < 0 ? '' : argv[i + 1]; };
  for (const [name, score] of Object.entries(SCORES)) {
    const wrong = check(score);
    if (wrong.length) throw new Error(`${name}:\n  ${wrong.join('\n  ')}`);
  }
  if (argv.includes('--check')) { console.log(`${Object.keys(SCORES).length} scores: every bar is full, every strong beat fits its chord`); return; }
  const only = value('--only');
  const names = [...Object.keys(LOOPS), 'video', ...VIDEOS.map(String)];
  if (only && !names.includes(only)) throw new Error(`--only ${only}: it is one of ${names.join(', ')}`);
  const out = path.resolve(value('--out') || OUT_DIR);
  fs.mkdirSync(out, { recursive: true });
  for (const name of Object.keys(LOOPS)) {
    if (!only || only === name) put(out, `${name}.mp3`, (file) => mp3(mixdown(PLAYERS[name]()), TITLES[name], file));
  }
  for (const seconds of VIDEOS) {
    if (only && only !== 'video' && only !== String(seconds)) continue;
    put(out, `wedding-${seconds}.aac`, (file) => fs.writeFileSync(file, aac(mixdown(playWedding(seconds)), seconds)));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
