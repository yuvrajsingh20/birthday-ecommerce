/**
 * Audio engine.
 *
 * Music  : 'theme' (seamless loop) and 'birthday' (one-shot), decoded into Web Audio buffers so
 *          they loop without gaps and can be crossfaded/ducked. A licensed track can replace the
 *          theme through config (musicUrl); it then plays from an <audio> element.
 * SFX    : synthesised on the fly (no files): tap, pop, whoosh, swoosh, twang, thud, chime,
 *          sparkle, light, blow (held), paper, heartbeat, success, slice, confetti, jingle, coin.
 * Mute   : persisted in localStorage; mountMuteButton() renders the round toggle.
 *
 * Browsers only allow sound after a user gesture: call unlock() inside the first click/tap.
 */
import { icon } from './ui.js';

const MUTE_KEY = 'bd.muted';
const MUSIC_LEVEL = 0.6;

const state = {
  ctx: null,
  master: null,
  music: null,
  sfx: null,
  noise: null,
  muted: readMuted(),
  wantMusic: null,          // name of the track that should be playing
  current: null,            // { name, src?, gain?, el? }
  tracks: {
    // "Blue Hour" (original fingerpicked guitar). MUSIC_THEME=musicbox switches to theme.mp3 (96 s).
    theme: { url: '/audio/theme-acoustic.mp3', loop: true, loopSeconds: 82.1053, buffer: null, loading: null },
    birthday: { url: '/audio/happy-birthday.mp3', loop: false, buffer: null, loading: null },
    // Built-in Christmas song, unless the shop chose another in the database (configure's carolUrl).
    carol: { url: '/audio/snowman.mp3', loop: false, buffer: null, loading: null },
  },
  // Default soundtrack (also set via /api/config music.url). MUSIC_URL=off clears this from the server path.
  customMusicUrl: '/audio/blue-yung-kai.mp3',
  customEl: null,
  listeners: new Set(),
  unlocked: false,
};

function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

/** Optional: override URLs / supply a licensed track. */
export function configure({ themeUrl, themeLoopSeconds, birthdayUrl, carolUrl, musicUrl } = {}) {
  if (themeUrl && themeUrl !== state.tracks.theme.url) {
    // a different built-in theme: forget anything already fetched for the old one
    Object.assign(state.tracks.theme, { url: themeUrl, buffer: null, loading: null });
  }
  if (themeLoopSeconds) state.tracks.theme.loopSeconds = themeLoopSeconds;
  if (birthdayUrl) state.tracks.birthday.url = birthdayUrl;
  if (carolUrl && carolUrl !== state.tracks.carol.url) Object.assign(state.tracks.carol, { url: carolUrl, buffer: null, loading: null });
  if (musicUrl !== undefined) state.customMusicUrl = musicUrl || null;
}

/** Call from inside a user gesture. Safe to call many times. */
export function unlock() {
  if (!state.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      // Play through the iPhone silent switch like a video would (Safari 16.4+).
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch { /* ignore */ }
    const ctx = new AC({ latencyHint: 'interactive' });
    const master = ctx.createGain();
    master.gain.value = state.muted ? 0 : 1;
    master.connect(ctx.destination);
    const music = ctx.createGain();
    music.gain.value = MUSIC_LEVEL;
    music.connect(master);
    const sfx = ctx.createGain();
    sfx.gain.value = 0.85;
    sfx.connect(master);
    Object.assign(state, { ctx, master, music, sfx });
    // A one-sample silent buffer completes the unlock on older iOS.
    try {
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(0);
    } catch { /* ignore */ }
  }
  if (state.ctx.state === 'suspended' && !document.hidden) state.ctx.resume().catch(() => {});
  if (state.customEl && state.wantMusic && state.customEl.paused) state.customEl.play().catch(() => {});
  state.unlocked = true;
  // Music requested before the first gesture starts now.
  if (state.wantMusic && !state.current) playMusic(state.wantMusic);
  return true;
}

export function isUnlocked() {
  return state.unlocked;
}

function decode(ctx, data) {
  return new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(data, resolve, reject);
    if (p && p.then) p.then(resolve, reject);
  });
}

/** Fetch + decode a track ahead of time (no sound). */
export function preload(name) {
  // A licensed track replaces the theme: buffer that instead of the built-in loop.
  if (name === 'theme' && state.customMusicUrl) {
    customElement();
    return Promise.resolve(null);
  }
  const tr = state.tracks[name];
  if (!tr || !state.ctx) return Promise.resolve(null);
  if (tr.buffer) return Promise.resolve(tr.buffer);
  if (!tr.loading) {
    // configure() can change the track while this loads: a late answer must not replace the new song.
    const url = tr.url;
    tr.loading = fetch(url)
      .then((r) => { if (!r.ok) throw new Error(`audio ${r.status}`); return r.arrayBuffer(); })
      .then((ab) => decode(state.ctx, ab))
      .then((buf) => { if (tr.url === url) tr.buffer = buf; return buf; })
      .catch((err) => { if (tr.url === url) tr.loading = null; console.warn('[audio] load failed', name, err); return null; });
  }
  return tr.loading;
}

/**
 * Start (or crossfade to) a music track. Does nothing until unlock() has run.
 * play('birthday', { then: 'theme' }) plays the song once and returns to the theme.
 * `level` (0..1) is the track's peak gain; `offset` skips into the buffer (seconds).
 */
export async function playMusic(name = 'theme', { fade = 1.6, then = null, level = 1, offset = 0 } = {}) {
  state.wantMusic = name;
  if (!state.ctx) return;
  if (state.current && state.current.name === name) return;

  // Birthday cue: snap in faster so the melody hits with the "all lit" moment.
  if (name === 'birthday' && fade > 0.5) fade = 0.35;

  if (name === 'theme' && state.customMusicUrl) {
    fadeOutCurrent(fade);
    playCustom(fade);
    return;
  }

  const tr = state.tracks[name];
  if (!tr) return;
  const buffer = await preload(name);
  if (!buffer || state.wantMusic !== name) return;

  const ctx = state.ctx;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  if (tr.loop) {
    src.loop = true;
    // MP3 decoders sometimes keep ~25ms of encoder delay; skip it when present.
    const extra = buffer.duration - tr.loopSeconds;
    const start = extra > 0.02 && extra < 0.1 ? 1105 / buffer.sampleRate : 0;
    src.loopStart = start;
    src.loopEnd = Math.min(buffer.duration, start + tr.loopSeconds);
  }
  const peak = Math.max(0.0001, Math.min(1, level));
  const g = ctx.createGain();
  const now = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(peak, now + Math.max(0.05, fade));
  src.connect(g);
  g.connect(state.music);
  fadeOutCurrent(fade);
  const skip = Math.max(0, Math.min(offset, Math.max(0, buffer.duration - 0.05)));
  src.start(now, skip);
  const entry = { name, src, gain: g };
  state.current = entry;
  src.onended = () => {
    if (state.current === entry) {
      state.current = null;
      // Soft return after a one-shot carol / birthday cue.
      if (then && state.wantMusic === name) playMusic(then, { fade: name === 'carol' ? 2.4 : 2 });
    }
  };
}

function customElement() {
  if (!state.customEl) {
    const el = new Audio();
    el.src = state.customMusicUrl;
    el.loop = true;
    el.preload = 'auto';
    el.muted = state.muted;
    state.customEl = el;
  }
  return state.customEl;
}

function playCustom(fade) {
  const el = customElement();
  el.muted = state.muted;
  el.volume = 0;
  el.play().catch(() => {});
  rampElement(el, MUSIC_LEVEL, fade);
  state.current = { name: 'theme', el };
}

function rampElement(el, to, seconds) {
  const from = el.volume;
  const t0 = performance.now();
  const step = () => {
    const p = Math.min(1, (performance.now() - t0) / (seconds * 1000));
    try { el.volume = from + (to - from) * p; } catch { /* iOS ignores volume */ }
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function fadeOutCurrent(fade) {
  const cur = state.current;
  if (!cur) return;
  state.current = null;
  if (cur.el) {
    rampElement(cur.el, 0, fade);
    setTimeout(() => cur.el.pause(), fade * 1000 + 50);
    return;
  }
  const now = state.ctx.currentTime;
  try {
    cur.gain.gain.cancelScheduledValues(now);
    cur.gain.gain.setValueAtTime(Math.max(0.0001, cur.gain.gain.value), now);
    cur.gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, fade));
    cur.src.stop(now + fade + 0.05);
  } catch { /* already stopped */ }
}

export function stopMusic({ fade = 1.2 } = {}) {
  state.wantMusic = null;
  if (state.ctx) fadeOutCurrent(fade);
}

export function currentMusic() {
  return state.current ? state.current.name : null;
}

/** Lower the music under a voice-over/video/important moment. */
export function duck(level = 0.3, seconds = 0.5) {
  if (state.ctx) state.music.gain.setTargetAtTime(MUSIC_LEVEL * level, state.ctx.currentTime, seconds / 3);
  if (state.customEl) rampElement(state.customEl, MUSIC_LEVEL * level, seconds);
}

export function unduck(seconds = 1) {
  if (state.ctx) state.music.gain.setTargetAtTime(MUSIC_LEVEL, state.ctx.currentTime, seconds / 3);
  if (state.customEl) rampElement(state.customEl, MUSIC_LEVEL, seconds);
}

/* ------------------------------------------------------------------ mute */
export function isMuted() {
  return state.muted;
}

export function setMuted(muted) {
  state.muted = !!muted;
  try { localStorage.setItem(MUTE_KEY, state.muted ? '1' : '0'); } catch { /* ignore */ }
  if (state.ctx) state.master.gain.setTargetAtTime(state.muted ? 0 : 1, state.ctx.currentTime, 0.06);
  if (state.customEl) state.customEl.muted = state.muted;
  for (const fn of [...state.listeners]) fn(state.muted);
}

export function toggleMute() {
  setMuted(!state.muted);
  return state.muted;
}

export function onMuteChange(fn) {
  state.listeners.add(fn);
  return () => state.listeners.delete(fn);
}

/**
 * Round mute toggle. `labels` = { mute: 'Mute sound', unmute: 'Unmute sound' } (already translated;
 * pass a function and call btn.refreshLabel() on language change). btn.dispose() stops listening
 * for mute changes (it also stops by itself once the button is no longer in the page).
 */
export function mountMuteButton(container, labels = () => ({ mute: 'Mute sound', unmute: 'Unmute sound' })) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mute-btn';
  const on = icon('soundOn', 'icon-on');
  const off = icon('soundOff', 'icon-off');
  btn.append(on, off);
  const sync = () => {
    const l = typeof labels === 'function' ? labels() : labels;
    btn.setAttribute('aria-pressed', String(state.muted));
    btn.setAttribute('aria-label', state.muted ? l.unmute : l.mute);
    btn.title = btn.getAttribute('aria-label');
  };
  btn.addEventListener('click', () => {
    unlock();
    toggleMute();
    if (!state.muted && state.wantMusic && !state.current) playMusic(state.wantMusic);
  });
  const offMute = onMuteChange(() => { if (btn.isConnected) sync(); else offMute(); });
  sync();
  btn.refreshLabel = sync;
  btn.dispose = offMute;
  container.appendChild(btn);
  return btn;
}

/* ------------------------------------------------------------------ page visibility */
document.addEventListener('visibilitychange', () => {
  if (!state.ctx) return;
  if (document.hidden) {
    state.ctx.suspend().catch(() => {});
    if (state.customEl) state.customEl.pause();
  } else {
    state.ctx.resume().catch(() => {});
    if (state.customEl && state.wantMusic) state.customEl.play().catch(() => {});
  }
});

/* ------------------------------------------------------------------ SFX synthesis */
function noiseBuffer(ctx) {
  if (!state.noise) {
    const len = ctx.sampleRate;
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    state.noise = b;
  }
  return state.noise;
}

function noise(ctx) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx);
  s.loop = true;
  return s;
}

function env(param, t, peak, attack, decay) {
  param.cancelScheduledValues(t);
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function filt(ctx, type, freq, q = 0.8) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function tone(ctx, out, { type = 'sine', freq, to, t, peak = 0.3, attack = 0.004, decay = 0.3, dur }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + (dur || attack + decay));
  env(g.gain, t, peak, attack, decay);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
}

function burst(ctx, out, { t, type = 'bandpass', freq = 1200, q = 0.8, peak = 0.5, attack = 0.003, decay = 0.08, sweepTo }) {
  const n = noise(ctx);
  const f = filt(ctx, type, freq, q);
  const g = ctx.createGain();
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + attack + decay);
  env(g.gain, t, peak, attack, decay);
  n.connect(f);
  f.connect(g);
  g.connect(out);
  n.start(t, Math.random() * 0.5);
  n.stop(t + attack + decay + 0.05);
}

const PENTA = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093, 2349.3, 2637];

// Quick repeated taps climb a pentatonic scale (and reset after a pause), so rapid presses sing.
const TAP_STEPS = [0, 2, 4, 7, 9, 12, 14, 16];
let tapIndex = 0;
let lastTapAt = 0;

const SFX = {
  tap(ctx, out) {
    const t = ctx.currentTime;
    const now = performance.now();
    tapIndex = now - lastTapAt < 2500 ? (tapIndex + 1) % TAP_STEPS.length : 0;
    lastTapAt = now;
    const f = 523.25 * Math.pow(2, TAP_STEPS[tapIndex] / 12);
    // soft kalimba-like pluck: sweet fundamental, a brief bright tine and a hint of octave
    tone(ctx, out, { freq: f, t, peak: 0.1, attack: 0.002, decay: 0.45 });
    tone(ctx, out, { freq: f * 5.4, t, peak: 0.012, attack: 0.001, decay: 0.05 });
    tone(ctx, out, { freq: f * 2.01, t, peak: 0.01, attack: 0.002, decay: 0.16 });
  },
  pop(ctx, out, { pitch = 1 } = {}) {
    const t = ctx.currentTime;
    const p = pitch * (0.9 + Math.random() * 0.2);
    burst(ctx, out, { t, freq: 1500 * p, q: 0.7, peak: 0.85, attack: 0.002, decay: 0.09 });
    burst(ctx, out, { t, type: 'highpass', freq: 3500, q: 0.5, peak: 0.25, attack: 0.001, decay: 0.03 });
    tone(ctx, out, { freq: 320 * p, to: 70, t, peak: 0.45, attack: 0.002, decay: 0.11 });
  },
  whoosh(ctx, out, { duration = 0.55 } = {}) {
    const t = ctx.currentTime;
    burst(ctx, out, { t, freq: 300, sweepTo: 2600, q: 1.1, peak: 0.32, attack: duration * 0.55, decay: duration * 0.45 });
  },
  swoosh(ctx, out) {
    const t = ctx.currentTime;
    burst(ctx, out, { t, freq: 1800, sweepTo: 500, q: 0.9, peak: 0.22, attack: 0.08, decay: 0.28 });
  },
  twang(ctx, out) {
    const t = ctx.currentTime;
    const lp = filt(ctx, 'lowpass', 1800, 1);
    lp.frequency.exponentialRampToValueAtTime(260, t + 0.32);
    lp.connect(out);
    tone(ctx, lp, { type: 'sawtooth', freq: 108, to: 96, t, peak: 0.35, attack: 0.002, decay: 0.34 });
    tone(ctx, lp, { type: 'triangle', freq: 216, to: 190, t, peak: 0.2, attack: 0.002, decay: 0.22 });
    burst(ctx, out, { t, type: 'highpass', freq: 2500, peak: 0.18, attack: 0.001, decay: 0.03 });
    SFX.whoosh(ctx, out, { duration: 0.4 });
  },
  thud(ctx, out) {
    const t = ctx.currentTime;
    tone(ctx, out, { freq: 150, to: 45, t, peak: 0.7, attack: 0.003, decay: 0.26 });
    burst(ctx, out, { t, type: 'lowpass', freq: 600, peak: 0.4, attack: 0.002, decay: 0.07 });
  },
  chime(ctx, out, { notes = 3, spread = 0.07 } = {}) {
    const t = ctx.currentTime;
    for (let i = 0; i < notes; i++) {
      const f = PENTA[Math.floor(Math.random() * PENTA.length)];
      const ti = t + i * spread;
      tone(ctx, out, { freq: f, t: ti, peak: 0.12, attack: 0.003, decay: 1.1 });
      tone(ctx, out, { freq: f * 2.76, t: ti, peak: 0.03, attack: 0.002, decay: 0.3 });
    }
  },
  sparkle(ctx, out) {
    const t = ctx.currentTime;
    for (let i = 0; i < 7; i++) {
      const f = 2400 + Math.random() * 3200;
      tone(ctx, out, { freq: f, t: t + Math.random() * 0.45, peak: 0.05, attack: 0.002, decay: 0.22 });
    }
  },
  light(ctx, out) {
    const t = ctx.currentTime;
    burst(ctx, out, { t, type: 'highpass', freq: 2600, q: 0.7, peak: 0.28, attack: 0.004, decay: 0.16 });
    burst(ctx, out, { t: t + 0.03, freq: 900, q: 0.6, peak: 0.12, attack: 0.02, decay: 0.25 });
    tone(ctx, out, { freq: 1568, t: t + 0.06, peak: 0.06, attack: 0.003, decay: 0.5 });
  },
  paper(ctx, out) {
    const t = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      burst(ctx, out, { t: t + i * 0.045 + Math.random() * 0.02, type: 'highpass', freq: 1800 + Math.random() * 1500, peak: 0.12 + Math.random() * 0.1, attack: 0.004, decay: 0.05 });
    }
  },
  heartbeat(ctx, out) {
    const t = ctx.currentTime;
    tone(ctx, out, { freq: 80, to: 48, t, peak: 0.55, attack: 0.005, decay: 0.16 });
    tone(ctx, out, { freq: 72, to: 44, t: t + 0.2, peak: 0.4, attack: 0.005, decay: 0.18 });
  },
  success(ctx, out) {
    const t = ctx.currentTime;
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(ctx, out, { freq: f, t: t + i * 0.08, peak: 0.12, attack: 0.003, decay: 0.9 }));
  },
  slice(ctx, out) {
    const t = ctx.currentTime;
    burst(ctx, out, { t, freq: 2200, sweepTo: 700, q: 1.4, peak: 0.25, attack: 0.03, decay: 0.2 });
    tone(ctx, out, { freq: 180, to: 90, t: t + 0.18, peak: 0.25, attack: 0.004, decay: 0.12 });
  },
  confetti(ctx, out) {
    SFX.pop(ctx, out, { pitch: 0.7 });
    setTimeout(() => SFX.sparkle(ctx, out), 60);
  },
  /** A small brass bell, shaken: three quick strikes of slightly untuned partials. */
  jingle(ctx, out, { pitch = 1 } = {}) {
    const t = ctx.currentTime;
    [0, 0.075, 0.16].forEach((d, i) => {
      for (const m of [1, 1.52, 2.27, 3.01]) {
        tone(ctx, out, { freq: 1568 * pitch * m * (1 + (Math.random() - 0.5) * 0.012), t: t + d, peak: (0.13 - i * 0.035) / m, attack: 0.002, decay: 0.34 });
      }
      burst(ctx, out, { t: t + d, type: 'highpass', freq: 6500, peak: 0.07, attack: 0.001, decay: 0.05 });
    });
  },
  /** A coin dropped on a plate: it rings, then rattles faster and quieter until it lies still. */
  coin(ctx, out) {
    const t = ctx.currentTime;
    [[0, 1], [0.2, 0.7], [0.34, 0.5], [0.44, 0.36], [0.51, 0.25], [0.56, 0.17]].forEach(([d, v]) => {
      tone(ctx, out, { freq: 3136, t: t + d, peak: 0.12 * v, attack: 0.001, decay: 0.26 });
      tone(ctx, out, { freq: 4990, t: t + d, peak: 0.06 * v, attack: 0.001, decay: 0.17 });
    });
  },
};

/** Fire-and-forget sound effect. */
export function sfx(name, opts) {
  const ctx = state.ctx;
  if (!ctx || state.muted || ctx.state !== 'running') return;
  const fn = SFX[name];
  if (!fn) return;
  try { fn(ctx, state.sfx, opts); } catch (err) { console.warn('[audio] sfx failed', name, err); }
}

/** A sustained breath/wind sound for press-and-hold blowing. Returns { setLevel(0..1), stop() }. */
export function blowLoop() {
  const ctx = state.ctx;
  if (!ctx || state.muted) return { setLevel() {}, stop() {} };
  const n = noise(ctx);
  const lp = filt(ctx, 'lowpass', 700, 0.6);
  const bp = filt(ctx, 'bandpass', 420, 0.5);
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  n.connect(lp);
  lp.connect(bp);
  bp.connect(g);
  g.connect(state.sfx);
  n.start();
  g.gain.setTargetAtTime(0.35, ctx.currentTime, 0.08);
  return {
    setLevel(level) {
      g.gain.setTargetAtTime(0.15 + 0.5 * level, ctx.currentTime, 0.05);
      lp.frequency.setTargetAtTime(600 + 1400 * level, ctx.currentTime, 0.05);
    },
    stop() {
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      try { n.stop(ctx.currentTime + 0.4); } catch { /* ignore */ }
    },
  };
}

export default {
  configure, unlock, isUnlocked, preload, playMusic, stopMusic, currentMusic, duck, unduck,
  isMuted, setMuted, toggleMute, onMuteChange, mountMuteButton, sfx, blowLoop,
};
