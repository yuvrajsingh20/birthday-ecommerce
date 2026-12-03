#!/usr/bin/env node
/**
 * Renders the product soundtrack from code, so every note in it is ours.
 *
 *   public/audio/theme.mp3           "Paper Lanterns": an original music-box theme, rendered as a
 *                                     seamless loop (LOOP_SECONDS long) for the builder and the gift.
 *   public/audio/happy-birthday.mp3  A music-box arrangement of "Happy Birthday to You".
 *                                     The melody (Mildred & Patty Hill, 1893) is in the public domain.
 *
 * Usage:  node scripts/make-music.mjs        (needs ffmpeg with libmp3lame on PATH)
 *
 * To use a licensed track instead, set MUSIC_URL in .env; nothing here needs to change.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'audio');

/* ------------------------------------------------------------------ pitch + randomness */
const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
function midi(name) {
  const m = /^([A-G](?:#|b)?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad note name: ${name}`);
  return 12 * (Number(m[2]) + 1) + PC[m[1]];
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

let seed = 20261203; // deterministic, so every render is identical
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const jitter = (amount) => (rand() * 2 - 1) * amount;

/* ------------------------------------------------------------------ stereo buffer */
class Track {
  constructor(seconds) {
    this.length = Math.ceil(seconds * SR);
    this.L = new Float32Array(this.length);
    this.R = new Float32Array(this.length);
  }
}

function panGains(pan) {
  const a = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4; // equal-power
  return [Math.cos(a), Math.sin(a)];
}

/* ------------------------------------------------------------------ instruments */

// Music box / celesta: a bright inharmonic "ping" over a sweet, slowly decaying fundamental.
const BOX_PARTIALS = [
  { ratio: 1, amp: 1.0, tau: 1.0 },
  { ratio: 2, amp: 0.13, tau: 0.55 },
  { ratio: 3, amp: 0.045, tau: 0.32 },
  { ratio: 5.93, amp: 0.15, tau: 0.085 },
  { ratio: 9.07, amp: 0.045, tau: 0.04 },
];

function musicBox(track, time, note, velocity) {
  const m = typeof note === 'string' ? midi(note) : note;
  const f0 = hz(m) * Math.pow(2, jitter(2.5) / 1200);
  const baseTau = Math.max(0.45, Math.min(1.4, 1.15 * Math.sqrt(523.25 / f0)));
  const vel = velocity * (1 + jitter(0.06));
  const [gl, gr] = panGains(Math.max(-0.35, Math.min(0.35, (m - 74) / 56)));
  const start = Math.max(0, Math.round((time + jitter(0.006)) * SR));
  const attack = Math.round(0.0018 * SR);

  for (const p of BOX_PARTIALS) {
    const f = f0 * p.ratio;
    if (f > SR * 0.45) continue;
    const tau = baseTau * p.tau;
    const n = Math.min(track.length - start, Math.ceil(tau * Math.log(p.amp * vel / 1e-3) * SR));
    if (n <= 0) continue;
    const w = 2 * Math.PI * f / SR;
    const decay = Math.exp(-1 / (tau * SR));
    let env = p.amp * vel;
    let phase = rand() * 2 * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = i < attack ? 0.5 - 0.5 * Math.cos(Math.PI * i / attack) : 1;
      const s = Math.sin(phase) * env * a;
      track.L[start + i] += s * gl;
      track.R[start + i] += s * gr;
      phase += w;
      env *= decay;
    }
  }
}

// Warm pad: two slightly detuned voices per chord tone, slow swell in and out.
function pad(track, time, duration, notes, velocity) {
  const start = Math.max(0, Math.round(time * SR));
  const attack = 1.1;
  const release = 1.6;
  const total = Math.min(track.length - start, Math.ceil((duration + release) * SR));
  const harmonics = [1, 0.32, 0.11, 0.045];
  notes.forEach((note, idx) => {
    const m = typeof note === 'string' ? midi(note) : note;
    for (const cents of [-5, 5]) {
      const f = hz(m) * Math.pow(2, cents / 1200);
      const [gl, gr] = panGains(cents < 0 ? -0.35 : 0.35);
      const phase0 = rand() * 2 * Math.PI;
      for (let i = 0; i < total; i++) {
        const t = i / SR;
        let env;
        if (t < attack) env = 0.5 - 0.5 * Math.cos(Math.PI * t / attack);
        else if (t < duration) env = 1;
        else env = Math.max(0, 1 - (t - duration) / release) ** 2;
        if (env === 0) continue;
        const lfo = 1 + 0.08 * Math.sin(2 * Math.PI * 0.21 * t + idx);
        let s = 0;
        for (let h = 0; h < harmonics.length; h++) s += harmonics[h] * Math.sin(phase0 + 2 * Math.PI * f * (h + 1) * t);
        s *= env * lfo * velocity * 0.5;
        track.L[start + i] += s * gl;
        track.R[start + i] += s * gr;
      }
    }
  });
}

// Soft round bass.
function bass(track, time, note, velocity, duration = 1.6) {
  const m = typeof note === 'string' ? midi(note) : note;
  const f = hz(m);
  const start = Math.max(0, Math.round(time * SR));
  const n = Math.min(track.length - start, Math.ceil((duration + 0.6) * SR));
  const attack = 0.018 * SR;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = Math.exp(-t / 1.15);
    if (i < attack) env *= i / attack;
    if (t > duration) env *= Math.max(0, 1 - (t - duration) / 0.6);
    const s = (Math.sin(2 * Math.PI * f * t) + 0.24 * Math.sin(4 * Math.PI * f * t) + 0.07 * Math.sin(6 * Math.PI * f * t)) * env * velocity;
    track.L[start + i] += s;
    track.R[start + i] += s;
  }
}

/* ------------------------------------------------------------------ mastering */

// Freeverb-style room (8 lowpass-feedback combs + 4 allpasses per channel).
function reverb(track, { room = 0.82, damp = 0.28, wet = 0.32 } = {}) {
  const combTune = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const apTune = [556, 441, 341, 225];
  const feedback = room * 0.28 + 0.7;
  const d1 = damp * 0.4;
  const d2 = 1 - d1;
  const make = (spread) => ({
    combs: combTune.map((s) => ({ buf: new Float32Array(s + spread), i: 0, store: 0 })),
    aps: apTune.map((s) => ({ buf: new Float32Array(s + spread), i: 0 })),
  });
  const chans = [make(0), make(23)];
  const outs = [track.L, track.R];
  for (let n = 0; n < track.length; n++) {
    const input = (track.L[n] + track.R[n]) * 0.015;
    for (let c = 0; c < 2; c++) {
      const ch = chans[c];
      let acc = 0;
      for (const cb of ch.combs) {
        const y = cb.buf[cb.i];
        cb.store = y * d2 + cb.store * d1;
        cb.buf[cb.i] = input + cb.store * feedback;
        if (++cb.i >= cb.buf.length) cb.i = 0;
        acc += y;
      }
      for (const ap of ch.aps) {
        const b = ap.buf[ap.i];
        const y = -acc + b;
        ap.buf[ap.i] = acc + b * 0.5;
        if (++ap.i >= ap.buf.length) ap.i = 0;
        acc = y;
      }
      outs[c][n] += acc * wet * 3;
    }
  }
}

function tone(track, { lowpassHz = 9500, highpassHz = 70 } = {}) {
  const aL = Math.exp(-2 * Math.PI * lowpassHz / SR);
  const aH = Math.exp(-2 * Math.PI * highpassHz / SR);
  for (const ch of [track.L, track.R]) {
    let lp = 0;
    let hpIn = 0;
    let hpOut = 0;
    for (let i = 0; i < ch.length; i++) {
      lp = (1 - aL) * ch[i] + aL * lp;
      hpOut = aH * (hpOut + lp - hpIn);
      hpIn = lp;
      ch[i] = hpOut;
    }
  }
}

function normalise(track, peakDb = -1) {
  let peak = 0;
  for (const ch of [track.L, track.R]) for (const v of ch) peak = Math.max(peak, Math.abs(v));
  const gain = Math.pow(10, peakDb / 20) / (peak || 1);
  for (const ch of [track.L, track.R]) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * gain * 1.05) / Math.tanh(1.05);
}

function fade(track, inSec, outSec) {
  const nIn = Math.round(inSec * SR);
  const nOut = Math.round(outSec * SR);
  for (const ch of [track.L, track.R]) {
    for (let i = 0; i < nIn && i < ch.length; i++) ch[i] *= i / nIn;
    for (let i = 0; i < nOut && i < ch.length; i++) ch[ch.length - 1 - i] *= i / nOut;
  }
}

function writeWav(file, L, R) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

function measureLufs(wav) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/.exec(r.stderr || '');
  return m ? Number(m[1]) : null;
}

function encodeMp3(wav, mp3, targetLufs) {
  // Measure integrated loudness, then apply one static gain (no pumping) and encode.
  const measured = measureLufs(wav);
  const gainDb = measured == null ? 0 : Math.min(9, targetLufs - measured);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav,
    '-af', `volume=${gainDb.toFixed(2)}dB,alimiter=limit=0.89:level=false`,
    '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', String(SR), mp3]);
  return { measured, gainDb, after: measureLufs(mp3) };
}

/* ------------------------------------------------------------------ "Paper Lanterns" (original) */

const THEME_BPM = 80;
const BEAT = 60 / THEME_BPM;          // 0.75 s
const BAR = 4 * BEAT;                 // 3 s

// Arpeggio voicings sit below the melody; bass plays the root.
const CH = {
  Fmaj7: { arp: ['F3', 'C4', 'E4', 'A4'], root: 'F2', pad: ['F3', 'A3', 'C4', 'E4'] },
  Am7: { arp: ['A3', 'E4', 'G4', 'C5'], root: 'A2', pad: ['A3', 'C4', 'E4', 'G4'] },
  Dm7: { arp: ['D3', 'A3', 'C4', 'F4'], root: 'D3', pad: ['D3', 'F3', 'A3', 'C4'] },
  Bbmaj7: { arp: ['F3', 'Bb3', 'D4', 'A4'], root: 'Bb2', pad: ['Bb3', 'D4', 'F4', 'A4'] },
  FA: { arp: ['A3', 'C4', 'F4', 'A4'], root: 'A2', pad: ['A3', 'C4', 'F4'] },
  Gm7: { arp: ['G3', 'D4', 'F4', 'Bb4'], root: 'G2', pad: ['G3', 'Bb3', 'D4', 'F4'] },
  C7sus4: { arp: ['C4', 'F4', 'G4', 'Bb4'], root: 'C3', pad: ['C4', 'F4', 'G4', 'Bb4'] },
  C7: { arp: ['C4', 'E4', 'G4', 'Bb4'], root: 'C3', pad: ['C4', 'E4', 'G4', 'Bb4'] },
  Bb6: { arp: ['Bb3', 'D4', 'F4', 'G4'], root: 'Bb2', pad: ['Bb3', 'D4', 'F4', 'G4'] },
  Csus4: { arp: ['C4', 'F4', 'G4', 'C5'], root: 'C3', pad: ['C4', 'F4', 'G4'] },
  C: { arp: ['C4', 'E4', 'G4', 'C5'], root: 'C3', pad: ['C4', 'E4', 'G4'] },
};

// One entry per bar: chords (1 = whole bar, 2 = two halves) and melody as [note|null, beats].
const R_ = null;
const SECTION_A = [
  { chords: ['Fmaj7'], mel: [[R_, 0.5], ['C5', 0.5], ['F5', 0.5], ['G5', 0.5], ['A5', 1.5], ['G5', 0.5]] },
  { chords: ['Am7'], mel: [['E5', 1], ['G5', 1], ['A5', 0.5], ['G5', 0.5], ['E5', 1]] },
  { chords: ['Dm7'], mel: [[R_, 0.5], ['D5', 0.5], ['F5', 0.5], ['A5', 0.5], ['C6', 1.5], ['A5', 0.5]] },
  { chords: ['Bbmaj7'], mel: [['A5', 1], ['G5', 1], ['F5', 1], ['D5', 1]] },
  { chords: ['FA'], mel: [[R_, 0.5], ['C5', 0.5], ['F5', 0.5], ['G5', 0.5], ['A5', 1.5], ['Bb5', 0.5]] },
  { chords: ['Gm7'], mel: [['A5', 1], ['G5', 1], ['F5', 0.5], ['G5', 0.5], ['D5', 1]] },
  { chords: ['Bbmaj7'], mel: [['F5', 1.5], ['G5', 0.5], ['A5', 1], ['D5', 1]] },
];
const THEME = [
  // intro: arpeggios only
  { chords: ['Fmaj7'], mel: [], soft: true },
  { chords: ['Bbmaj7'], mel: [], soft: true },
  { chords: ['Fmaj7'], mel: [['C6', 4]], soft: true, sparkle: true },
  { chords: ['C7sus4'], mel: [], soft: true },
  // A
  ...SECTION_A,
  { chords: ['C7sus4', 'C7'], mel: [['G5', 2], ['E5', 1], [R_, 1]] },
  // B
  { chords: ['Dm7'], mel: [[R_, 0.5], ['A5', 0.5], ['D6', 1], ['C6', 0.5], ['A5', 0.5], ['F5', 1]] },
  { chords: ['Am7'], mel: [['G5', 0.5], ['A5', 0.5], ['C6', 1], ['A5', 0.5], ['G5', 0.5], ['E5', 1]] },
  { chords: ['Bbmaj7'], mel: [['F5', 0.5], ['G5', 0.5], ['A5', 1], ['D6', 1], ['C6', 1]] },
  { chords: ['FA'], mel: [['C6', 1.5], ['A5', 0.5], ['F5', 2]] },
  { chords: ['Gm7'], mel: [[R_, 0.5], ['D5', 0.5], ['G5', 0.5], ['A5', 0.5], ['Bb5', 1.5], ['A5', 0.5]] },
  { chords: ['Am7'], mel: [['G5', 1], ['E5', 1], ['C5', 1], ['E5', 1]] },
  { chords: ['Bb6'], mel: [['D5', 1], ['F5', 1], ['G5', 1], ['Bb5', 1]] },
  { chords: ['Csus4', 'C'], mel: [['F5', 1], ['G5', 1], ['E5', 2]] },
  // A'
  ...SECTION_A,
  { chords: ['C7sus4', 'C7'], mel: [['G5', 1], ['Bb5', 1], ['A5', 1], ['G5', 1]] },
  // outro, leading back into the intro
  { chords: ['Bbmaj7'], mel: [['D6', 2], ['C6', 2]] },
  { chords: ['C7sus4'], mel: [['Bb5', 2], ['G5', 2]] },
  { chords: ['Fmaj7'], mel: [['A5', 4]] },
  { chords: ['Fmaj7'], mel: [], soft: true },
];
const LOOP_SECONDS = THEME.length * BAR;

function renderThemePass(track, offset) {
  THEME.forEach((bar, b) => {
    const t0 = offset + b * BAR;
    const half = BAR / bar.chords.length;
    bar.chords.forEach((name, c) => {
      const ch = CH[name];
      const ct = t0 + c * half;
      pad(track, ct, half - 0.2, ch.pad, bar.soft ? 0.026 : 0.034);
      bass(track, ct, ch.root, bar.soft ? 0.08 : 0.11, half - 0.1);
      const steps = Math.round(half / (BEAT / 2));
      const order = [0, 1, 2, 3, 2, 1, 2, 3];
      for (let s = 0; s < steps; s++) {
        const note = ch.arp[order[s % order.length]];
        const accent = s === 0 ? 0.08 : 0;
        musicBox(track, ct + s * (BEAT / 2), note, (bar.soft ? 0.2 : 0.24) + accent);
      }
    });
    let mt = t0;
    for (const [note, beats] of bar.mel) {
      if (note) musicBox(track, mt, note, bar.soft ? 0.42 : 0.62);
      mt += beats * BEAT;
    }
    if (bar.sparkle) {
      musicBox(track, t0 + BEAT * 2.5, 'G6', 0.18);
      musicBox(track, t0 + BEAT * 3, 'C7', 0.14);
    }
  });
}

function renderTheme() {
  // Render two passes back to back and keep the second: its opening carries the reverb tail of
  // the previous pass, which is exactly what a listener hears at the loop point.
  const track = new Track(LOOP_SECONDS * 2 + 1);
  renderThemePass(track, 0);
  renderThemePass(track, LOOP_SECONDS);
  reverb(track, { room: 0.84, damp: 0.3, wet: 0.3 });
  tone(track);
  const start = Math.round(LOOP_SECONDS * SR);
  const n = Math.round(LOOP_SECONDS * SR);
  const out = new Track(LOOP_SECONDS);
  out.L.set(track.L.subarray(start, start + n));
  out.R.set(track.R.subarray(start, start + n));
  normalise(out, -1);
  return out;
}

/* ------------------------------------------------------------------ Happy Birthday (public domain melody) */

function renderHappyBirthday() {
  const BPM = 100;
  const Q = 60 / BPM;
  // Beat -> seconds with a gentle ritardando over the last two bars.
  const RIT_FROM = 45;
  const RIT_TO = 54;
  const sec = (b) => {
    if (b <= RIT_FROM) return b * Q;
    let t = RIT_FROM * Q;
    const step = 1 / 32;
    for (let x = RIT_FROM; x < b; x += step) {
      const k = Math.min(1, (x - RIT_FROM) / (RIT_TO - RIT_FROM));
      t += step * Q * (1 + 0.55 * k * k);
    }
    return t;
  };

  // [note, startBeat, lengthBeats] for one verse, bar 1 starting at beat 0 (pickup at -1).
  const VERSE = [
    ['C5', -1, 0.75], ['C5', -0.25, 0.25],
    ['D5', 0, 1], ['C5', 1, 1], ['F5', 2, 1],
    ['E5', 3, 2], ['C5', 5, 0.75], ['C5', 5.75, 0.25],
    ['D5', 6, 1], ['C5', 7, 1], ['G5', 8, 1],
    ['F5', 9, 2], ['C5', 11, 0.75], ['C5', 11.75, 0.25],
    ['C6', 12, 1], ['A5', 13, 1], ['F5', 14, 1],
    ['E5', 15, 1], ['D5', 16, 1], ['Bb5', 17, 0.75], ['Bb5', 17.75, 0.25],
    ['A5', 18, 1], ['F5', 19, 1], ['G5', 20, 1],
    ['F5', 21, 2],
  ];
  // Chord per bar (bar 7 splits: F for two beats, C7 on the third).
  const HB_CH = {
    F: { tones: ['A3', 'C4', 'F4'], root: 'F2', arp: ['F3', 'C4', 'F4', 'A4'], pad: ['F3', 'A3', 'C4'] },
    C7: { tones: ['Bb3', 'C4', 'E4'], root: 'C3', arp: ['C4', 'E4', 'G4', 'Bb4'], pad: ['C4', 'E4', 'Bb3'] },
    F7: { tones: ['A3', 'Eb4', 'F4'], root: 'F2', arp: ['F3', 'C4', 'Eb4', 'A4'], pad: ['F3', 'A3', 'Eb4'] },
    Bb: { tones: ['Bb3', 'D4', 'F4'], root: 'Bb2', arp: ['Bb3', 'D4', 'F4', 'Bb4'], pad: ['Bb3', 'D4', 'F4'] },
  };
  // Chord segments per bar: [chord, firstBeat, beats]. Bar 7 is F for two beats, then C7.
  const BARS = [
    [['F', 0, 3]], [['C7', 0, 3]], [['C7', 0, 3]], [['F', 0, 3]],
    [['F7', 0, 3]], [['Bb', 0, 3]], [['F', 0, 2], ['C7', 2, 1]], [['F', 0, 3]],
  ];

  const INTRO = 3;            // one bar of twinkle before the pickup
  const V1 = INTRO + 1;       // bar 1 of verse one (pickup sits in the intro bar)
  const V2 = V1 + 24;         // verse two
  const track = new Track(sec(V2 + 24) + 6);

  // intro twinkle
  ['F4', 'A4', 'C5', 'F5', 'C5', 'A4'].forEach((n, i) => musicBox(track, sec(i * 0.5), n, 0.26));
  pad(track, 0, sec(INTRO), HB_CH.F.pad, 0.03);

  function verse(startBeat, style) {
    for (const [note, b] of VERSE) {
      musicBox(track, sec(startBeat + b), note, style === 'full' ? 0.7 : 0.64);
      if (b === 21 && style === 'full') {
        // final chord: a slow upward roll
        ['F4', 'A4', 'C5', 'F5', 'A5', 'C6'].forEach((n, i) => musicBox(track, sec(startBeat + b) + 0.09 * (i + 1), n, 0.3 - i * 0.02));
      }
    }
    BARS.forEach((segments, bar) => {
      const barStart = startBeat + bar * 3;
      for (const [name, first, beats] of segments) {
        const ch = HB_CH[name];
        const t = barStart + first;
        const dur = sec(t + beats) - sec(t);
        bass(track, sec(t), ch.root, 0.1, dur - 0.05);
        if (style === 'waltz') {
          // oom-pah-pah: chord tones on beats two and three of the bar
          for (const beat of [1, 2]) {
            if (beat >= first && beat < first + beats) ch.tones.forEach((n) => musicBox(track, sec(barStart + beat), n, 0.13));
          }
        } else {
          pad(track, sec(t), dur, ch.pad, 0.03);
          for (let s8 = 0; s8 < beats * 2; s8++) musicBox(track, sec(t + s8 * 0.5), ch.arp[[0, 1, 2, 3, 2, 1][s8 % 6]], 0.17);
        }
      }
    });
  }
  verse(V1, 'waltz');
  verse(V2, 'full');

  reverb(track, { room: 0.84, damp: 0.3, wet: 0.32 });
  tone(track);
  normalise(track, -1);
  fade(track, 0.01, 2.5);
  return track;
}

/* ------------------------------------------------------------------ main */

fs.mkdirSync(OUT_DIR, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-music-'));
try {
  const t0 = Date.now();
  const theme = renderTheme();
  writeWav(path.join(tmp, 'theme.wav'), theme.L, theme.R);
  const a = encodeMp3(path.join(tmp, 'theme.wav'), path.join(OUT_DIR, 'theme.mp3'), -19);

  const hb = renderHappyBirthday();
  writeWav(path.join(tmp, 'hb.wav'), hb.L, hb.R);
  const b = encodeMp3(path.join(tmp, 'hb.wav'), path.join(OUT_DIR, 'happy-birthday.mp3'), -18);

  const manifest = {
    theme: { file: 'theme.mp3', loopSeconds: LOOP_SECONDS, bpm: THEME_BPM, title: 'Paper Lanterns (original)' },
    happyBirthday: { file: 'happy-birthday.mp3', seconds: +(hb.L.length / SR).toFixed(2), title: 'Happy Birthday to You (public domain melody), music-box arrangement' },
  };
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`theme: ${LOOP_SECONDS}s loop, measured ${a.measured} LUFS, gain ${a.gainDb.toFixed(1)} dB, now ${a.after} LUFS`);
  console.log(`happy-birthday: ${manifest.happyBirthday.seconds}s, measured ${b.measured} LUFS, gain ${b.gainDb.toFixed(1)} dB, now ${b.after} LUFS`);
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${OUT_DIR}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
