/**
 * Audio engine.
 *
 * Music  : 'theme' (seamless loop) and 'birthday' (one-shot), decoded into Web Audio buffers so
 *          they loop without gaps and can be crossfaded/ducked. A licensed track can replace the
 *          theme through config (musicUrl); it then plays from an <audio> element.
 * Song   : the Christmas film's one soundtrack (CHRISTMAS_SONG), set with configure({ songUrl }). It
 *          is the 'theme' of the whole film: an <audio> element that loops, buffering from the moment
 *          the page's code runs (preload), started by playMusic() inside the tap that opens the film,
 *          and routed through the music bus once the AudioContext exists, so its fades, ducking and
 *          mute are gain ramps (iOS ignores el.volume). It is never decoded into a buffer: a 3–4 minute
 *          song is ~85 MB of PCM (too much for a phone) and could only start once fully downloaded.
 *          If it can't be loaded the film goes on in silence: no other track ever stands in for it.
 * SFX    : synthesised on the fly (no files): tap, pop, whoosh, swoosh, twang, thud, chime,
 *          sparkle, light, blow (held), paper, heartbeat, success, slice, confetti, jingle, coin.
 *          configure({ softSfx: true }) (the Christmas film) keeps them under the song: a lower bus
 *          and a limiter. The birthday film keeps its own levels.
 * Mute   : persisted in localStorage; mountMuteButton() renders the round toggle.
 *
 * Browsers only allow sound after a user gesture: call unlock() inside the first click/tap, and start
 * the song with playMusic() inside the tap that starts the film (iOS wants play() in the gesture).
 */
import { icon } from './ui.js';

const MUTE_KEY = 'bd.muted';
const MUSIC_LEVEL = 0.6;
/** The SFX bus of the birthday film (unchanged). */
const SFX_LEVEL = 0.85;
/**
 * softSfx (the Christmas film): the effects sit well under the song. The bus is lower, a limiter
 * (-18 dB, 20:1) catches the sharp peaks (pop, light) and `out` undoes the limiter's built-in make-up
 * gain (about +10 dB). Every effect was rendered through this chain and measured (EBU R128) against a
 * song at -19 LUFS (what npm run music:christmas makes) playing through the music bus: the loudest
 * (success, chime) peak about 8 LU under the music's momentary loudness, the rest lower, and none has
 * a higher true peak than the music. `lift` (dB) keeps the four quietest from vanishing under it.
 * The birthday film keeps SFX_LEVEL and no limiter.
 */
const SOFT_SFX = {
  level: 0.3, threshold: -18, knee: 1, ratio: 20, attack: 0.002, release: 0.12, out: 0.254,
  lift: { tap: 4, whoosh: 6, swoosh: 6, slice: 2 },
};

/** The Christmas film's one soundtrack (a Mixkit track, README "Music"). server/music.js has the same path. */
export const CHRISTMAS_SONG = '/audio/christmas-main.mp3';
/** The song's fade-in when it starts from 0:00 (short: its own intro does the rest). */
const SONG_FADE_IN = 0.4;
/** A song that failed to load is tried once more after this long; then the film goes on without it. */
const SONG_RETRY_MS = 1500;

const state = {
  ctx: null,
  master: null,
  music: null,
  sfx: null,
  sfxChain: null,           // softSfx: [limiter, gain] between the SFX bus and the master
  noise: null,
  muted: readMuted(),
  wantMusic: null,          // name of the track that should be playing
  current: null,            // { name, src?, gain?, el?, song? }
  tracks: {
    // "Blue Hour" (original fingerpicked guitar). MUSIC_THEME=musicbox switches to theme.mp3 (96 s).
    theme: { url: '/audio/theme-acoustic.mp3', loop: true, loopSeconds: 82.1053, buffer: null, loading: null },
    birthday: { url: '/audio/happy-birthday.mp3', loop: false, buffer: null, loading: null },
    // Christmas tree-lighting song: Snowman, as before the soundtrack change.
    carol: { url: '/audio/snowman.mp3', loop: false, buffer: null, loading: null },
  },
  // Birthday soundtrack: Blue (Yung Kai), the track used before it was removed.
  // MUSIC_URL=off clears this through /api/config.
  customMusicUrl: '/audio/blue-yung-kai.mp3',
  customEl: null,
  softSfx: false,
  listeners: new Set(),
  unlocked: false,
};

function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

/**
 * iPhone and iPad, where every browser is WebKit and no media data loads before the first tap,
 * whatever preload says. iPadOS says it is a Mac: its touch screen gives it away.
 */
const IOS = (() => {
  try {
    const nav = globalThis.navigator || {};
    return /iP(hone|ad|od)/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  } catch {
    return false;
  }
})();

/**
 * Optional: override URLs, supply a licensed track (musicUrl), or set the film's song (songUrl, which
 * then is the theme: CHRISTMAS_SONG for the Christmas film, null for none) and the quieter effects
 * that go with it (softSfx).
 */
export function configure({ themeUrl, themeLoopSeconds, birthdayUrl, carolUrl, musicUrl, songUrl, softSfx } = {}) {
  if (themeUrl && themeUrl !== state.tracks.theme.url) {
    // a different built-in theme: forget anything already fetched for the old one
    Object.assign(state.tracks.theme, { url: themeUrl, buffer: null, loading: null });
  }
  if (themeLoopSeconds) state.tracks.theme.loopSeconds = themeLoopSeconds;
  if (birthdayUrl) state.tracks.birthday.url = birthdayUrl;
  if (carolUrl && carolUrl !== state.tracks.carol.url) Object.assign(state.tracks.carol, { url: carolUrl, buffer: null, loading: null });
  if (musicUrl !== undefined) state.customMusicUrl = musicUrl || null;
  if (songUrl !== undefined) setSong(songUrl || null);
  if (softSfx !== undefined && Boolean(softSfx) !== state.softSfx) {
    state.softSfx = Boolean(softSfx);
    applySfxProfile(false);
  }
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
    sfx.gain.value = SFX_LEVEL;
    sfx.connect(master);
    Object.assign(state, { ctx, master, music, sfx });
    applySfxProfile(true);
    // A one-sample silent buffer completes the unlock on older iOS.
    try {
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(0);
    } catch { /* ignore */ }
  }
  if ((state.ctx.state === 'suspended' || state.ctx.state === 'interrupted') && !document.hidden) state.ctx.resume().catch(() => {});
  if (state.customEl && state.wantMusic && state.customEl.paused) state.customEl.play().catch(() => {});
  // From now on the song plays through the music bus.
  routeSong();
  state.unlocked = true;
  // Music requested before the first gesture starts now.
  if (state.wantMusic && !state.current) playMusic(state.wantMusic);
  // The song was refused a moment ago (no tap yet), or the system paused it: this tap starts it again.
  else if (song.on && !song.stopping && song.el && song.el.paused && !document.hidden) startElement(song.el);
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

/** Fetch + decode a track ahead of time (no sound). The song only starts buffering (no decoding). */
export function preload(name) {
  // The Christmas song is the theme: its <audio> buffers by itself, no AudioContext needed.
  if (name === 'theme' && song.url) {
    songElement();
    return Promise.resolve(null);
  }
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
 * With a song configured, 'theme' is the song: its play() runs before this returns its promise, so
 * a call inside a tap starts it inside the tap. Asked for again while it plays, nothing happens; asked
 * for again while a stopMusic() is still fading it out, it simply comes back up.
 */
export async function playMusic(name = 'theme', { fade = 1.6, then = null, level = 1, offset = 0 } = {}) {
  state.wantMusic = name;
  if (!state.ctx) return;
  if (state.current && state.current.name === name) return;

  if (name === 'theme' && song.url) {
    fadeOutCurrent(fade);
    playSong(fade);
    return;
  }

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
  if (cur.song) {
    stopSong(fade);
    return;
  }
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

/** Fade the music out. The song stops at 0:00 afterwards, so the next start (replay) is from the top. */
export function stopMusic({ fade = 1.2 } = {}) {
  state.wantMusic = null;
  if (state.ctx) fadeOutCurrent(fade);
  if (song.on) stopSong(fade);
}

/**
 * "Watch again": the song dips, jumps back to 0:00 and comes straight back up, inside the tap that
 * asked for it (so play() is allowed even if it had stopped). Without a song it is stopMusic(), as
 * before: the birthday film starts its music again where it always did.
 */
export function restartMusic({ fade = 0.6 } = {}) {
  if (!song.url || song.failed || !state.ctx) {
    stopMusic({ fade });
    return;
  }
  state.wantMusic = 'theme';
  const el = songElement();
  routeSong();
  ensureSource(el);
  if (state.current && !state.current.song) fadeOutCurrent(fade);
  state.current = { name: 'theme', song: true };
  clearTimeout(song.stopTimer);
  song.stopTimer = 0;
  song.stopping = false;
  song.on = true;
  if (el.paused) {
    rewind(el);
    startElement(el);
    songTo(1, SONG_FADE_IN, 0);
    return;
  }
  startElement(el); // already playing: nothing changes, but play() stays inside this tap
  const dip = Math.max(0.05, Math.min(0.3, fade));
  songTo(0, dip);
  song.stopTimer = setTimeout(() => {
    song.stopTimer = 0;
    if (!song.on || song.el !== el) return;
    rewind(el);
    songTo(1, SONG_FADE_IN, 0);
  }, dip * 1000 + 40);
}

export function currentMusic() {
  return state.current ? state.current.name : null;
}

/** Lower the music under a voice-over/video/important moment. */
export function duck(level = 0.3, seconds = 0.5) {
  if (state.ctx) state.music.gain.setTargetAtTime(MUSIC_LEVEL * level, state.ctx.currentTime, seconds / 3);
  if (state.customEl) rampElement(state.customEl, MUSIC_LEVEL * level, seconds);
  if (song.on && !song.gain) songTo(level, seconds); // a song that could not be routed
}

export function unduck(seconds = 1) {
  if (state.ctx) state.music.gain.setTargetAtTime(MUSIC_LEVEL, state.ctx.currentTime, seconds / 3);
  if (state.customEl) rampElement(state.customEl, MUSIC_LEVEL, seconds);
  if (song.on && !song.stopping && song.el) {
    if (!song.gain) songTo(1, seconds);
    // iOS may have paused the song for the clip's own sound: it carries on from where it was.
    if (song.el.paused && !document.hidden) startElement(song.el);
  }
}

/* ------------------------------------------------------------------ the song (Christmas) */
function freshSong() {
  return {
    url: null,
    el: null,
    node: null,          // its MediaElementAudioSourceNode: one per element, ever
    gain: null,          // its own fade gain, into the music bus
    unroutable: false,   // createMediaElementSource failed: fades fall back to el.volume
    sourced: false,      // el.src is set (the network, or the copy in memory on iOS)
    warm: null,          // iOS: the fetch of that copy, while it runs (an AbortController)
    blob: null,          // iOS: its object URL
    on: false,           // it should be playing (from playSong until stopSong)
    stopping: false,     // stopSong's fade is running; it pauses (and rewinds) at the end
    stopTimer: 0,
    ramp: 0,             // el.volume ramp in progress (unrouted only)
    blessed: false,      // primeMusic() ran
    hiddenPause: false,  // paused because the tab was hidden
    retried: false,
    retryTimer: 0,
    failed: false,
  };
}
const song = freshSong();

function setSong(url) {
  if (url === song.url) return;
  dropSong();
  song.url = url;
}

function dropSong() {
  clearTimeout(song.stopTimer);
  clearTimeout(song.retryTimer);
  if (song.warm) song.warm.abort();
  const el = song.el;
  if (el) {
    el.removeEventListener('error', onSongError);
    try {
      el.pause();
      el.removeAttribute('src');
      el.load();
    } catch { /* ignore */ }
  }
  if (song.gain) { try { song.gain.disconnect(); } catch { /* ignore */ } }
  if (song.blob) URL.revokeObjectURL(song.blob);
  if (state.current && state.current.song) state.current = null;
  Object.assign(song, freshSong());
}

/** The song's <audio>, created on first use: from then on it buffers. */
function songElement() {
  if (song.el || !song.url) return song.el;
  const el = new Audio();
  el.preload = 'auto';
  el.loop = true; // one track for the whole film: it simply goes round
  el.addEventListener('error', onSongError);
  song.el = el;
  if (IOS && canWarm()) warmSong(el);
  else useNetwork(el);
  routeSong();
  return el;
}

/** Stream it: on desktop and Android this already buffers before any tap (preload='auto'). */
function useNetwork(el) {
  if (song.warm) {
    song.warm.abort();
    song.warm = null;
  }
  song.sourced = true;
  el.src = song.url;
  el.load();
}

function canWarm() {
  try {
    const conn = navigator.connection;
    return typeof fetch === 'function' && typeof AbortController === 'function' && typeof URL.createObjectURL === 'function'
      && !(conn && conn.saveData);
  } catch {
    return false;
  }
}

/**
 * iOS loads nothing for a media element before the first tap, so "Unwrap it" would wait for the
 * network. There the MP3 is fetched into memory as the page opens (a Blob of a few MB, not decoded PCM)
 * and the element plays that copy, so the first tap starts it at once. Not on desktop or Android: their
 * element already buffers (above), and a fetch beside it would download the song twice (the media
 * loader asks for byte ranges, which do not reliably come from the HTTP cache). If the tap comes before
 * the copy is complete, the element streams from the network and the fetch is cancelled: at worst part
 * of the file comes down twice. With Data Saver on, nothing is fetched ahead.
 */
function warmSong(el) {
  const url = song.url;
  const ctrl = new AbortController();
  song.warm = ctrl;
  fetch(url, { signal: ctrl.signal, priority: 'low' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.blob();
    })
    .then((blob) => {
      if (song.el !== el || song.sourced) return; // a tap came first: it streams
      song.warm = null;
      song.blob = URL.createObjectURL(blob);
      song.sourced = true;
      el.src = song.blob;
      el.load();
    })
    .catch(() => {
      if (song.el !== el || song.sourced) return;
      song.warm = null;
      useNetwork(el); // the element tries it itself (and reports it if it is missing)
    });
}

function ensureSource(el) {
  if (!song.sourced) useNetwork(el);
}

/** Once the AudioContext exists the song plays through the music bus. */
function routeSong() {
  const el = song.el;
  if (!el || !state.ctx || song.node || song.unroutable) return;
  try {
    const node = state.ctx.createMediaElementSource(el);
    const gain = state.ctx.createGain();
    gain.gain.value = song.on && !song.stopping ? 1 : 0;
    node.connect(gain);
    gain.connect(state.music);
    el.volume = 1;
    Object.assign(song, { node, gain });
  } catch {
    song.unroutable = true; // el.volume instead: desktop and Android follow it, iOS does not
  }
}

/** Fade the song toward v (0..1) over about `seconds`, from `from` if given: a gain ramp when routed. */
function songTo(v, seconds, from) {
  if (song.gain) {
    const g = song.gain.gain;
    const now = state.ctx.currentTime;
    g.cancelScheduledValues(now);
    if (from !== undefined) g.setValueAtTime(from, now);
    if (seconds > 0) g.setTargetAtTime(v, now, seconds / 5);
    else g.setValueAtTime(v, now);
    return;
  }
  const el = song.el;
  if (!el) return;
  const token = ++song.ramp;
  const to = v * MUSIC_LEVEL;
  const start = from !== undefined ? from * MUSIC_LEVEL : el.volume;
  const t0 = performance.now();
  const step = () => {
    if (token !== song.ramp) return;
    const p = seconds > 0 ? Math.min(1, (performance.now() - t0) / (seconds * 1000)) : 1;
    try { el.volume = start + (to - start) * p; } catch { /* iOS ignores volume */ }
    if (p < 1) requestAnimationFrame(step);
  };
  step();
}

function rewind(el) {
  try { if (el.currentTime > 0) el.currentTime = 0; } catch { /* not loaded yet */ }
}

function startElement(el) {
  let p = null;
  try { p = el.play(); } catch { p = null; }
  // Refused (no tap yet): unlock() tries again in the next one. A load error arrives as 'error'.
  if (p && typeof p.catch === 'function') p.catch(() => {});
}

function playSong(fade) {
  if (song.failed || !song.url) return; // the film goes on in silence
  const el = songElement();
  routeSong();
  ensureSource(el);
  state.current = { name: 'theme', song: true };
  clearTimeout(song.stopTimer);
  song.stopTimer = 0;
  const wasStopping = song.stopping;
  song.stopping = false;
  song.on = true;
  if (!el.paused) {
    // Still sounding (a stopMusic() a moment ago is fading it): back up from where it is, no restart.
    songTo(1, wasStopping ? Math.min(1.2, Math.max(0.3, fade)) : fade);
    return;
  }
  startElement(el);
  songTo(1, SONG_FADE_IN, 0);
}

function stopSong(fade = 1.2) {
  const el = song.el;
  song.on = false;
  song.hiddenPause = false;
  if (!el || song.stopping) return;
  if (el.paused) {
    rewind(el);
    return;
  }
  song.stopping = true;
  songTo(0, fade);
  clearTimeout(song.stopTimer);
  song.stopTimer = setTimeout(() => {
    song.stopTimer = 0;
    if (!song.stopping || song.el !== el) return;
    song.stopping = false;
    try { el.pause(); } catch { /* ignore */ }
    rewind(el); // the next start (Watch again, another preview) is from 0:00
  }, Math.max(0.05, fade) * 1000 + 80);
}

/** One more try after a load error, from where it stopped; after a second one, silence and one warning. */
function onSongError() {
  const el = song.el;
  if (!el || !song.sourced || song.failed) return;
  const code = el.error ? el.error.code : 0;
  if (!song.retried) {
    song.retried = true;
    const at = el.currentTime || 0;
    clearTimeout(song.retryTimer);
    song.retryTimer = setTimeout(() => {
      if (song.el !== el || song.failed) return;
      if (song.blob) {
        URL.revokeObjectURL(song.blob);
        song.blob = null;
      }
      el.src = song.url; // over the network, also when the copy in memory was the problem
      el.load();
      if (at > 0) el.addEventListener('loadedmetadata', () => { try { el.currentTime = at; } catch { /* ignore */ } }, { once: true });
      if (song.on && !song.stopping) startElement(el);
    }, SONG_RETRY_MS);
    return;
  }
  song.failed = true;
  song.on = false;
  song.stopping = false;
  clearTimeout(song.stopTimer);
  if (state.current && state.current.song) state.current = null;
  console.warn(`[audio] ${song.url} could not be played (media error ${code}): the film goes on without music.`);
}

/**
 * Call inside a tap after which the film starts by itself a moment later, without a tap of its own
 * (the builder's preview, after its crafting screen and lock). play() and pause() at once: nothing is
 * heard and nothing starts, but iOS and Safari then let the song start later without a tap (and
 * buffer it meanwhile). Where the film's own tap starts the song (the gift's "Unwrap it"), not needed.
 */
export function primeMusic() {
  if (!song.url || song.failed || song.blessed) return;
  const el = songElement();
  if (!el || !el.paused) return;
  ensureSource(el);
  song.blessed = true;
  const muted = el.muted;
  el.muted = true; // routed, its gain is 0 anyway; not routed yet, this keeps the instant silent
  try {
    const p = el.play();
    el.pause();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch { /* ignore */ }
  el.muted = muted;
}

/* ------------------------------------------------------------------ SFX level */
/**
 * The SFX bus goes straight to the master (birthday), or through a limiter and a lower level
 * (softSfx). `now`: set at once (when the bus is created), not ramped.
 */
function applySfxProfile(now) {
  const { ctx, sfx, master } = state;
  if (!ctx || state.softSfx === Boolean(state.sfxChain)) return;
  try { sfx.disconnect(); } catch { /* ignore */ }
  if (state.softSfx) {
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = SOFT_SFX.threshold;
    lim.knee.value = SOFT_SFX.knee;
    lim.ratio.value = SOFT_SFX.ratio;
    lim.attack.value = SOFT_SFX.attack;
    lim.release.value = SOFT_SFX.release;
    const out = ctx.createGain();
    out.gain.value = SOFT_SFX.out;
    sfx.connect(lim);
    lim.connect(out);
    out.connect(master);
    state.sfxChain = [lim, out];
  } else {
    for (const node of state.sfxChain) { try { node.disconnect(); } catch { /* ignore */ } }
    state.sfxChain = null;
    sfx.connect(master);
  }
  const level = state.softSfx ? SOFT_SFX.level : SFX_LEVEL;
  if (now) sfx.gain.value = level;
  else sfx.gain.setTargetAtTime(level, ctx.currentTime, 0.02);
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
  if (song.el && !song.gain) song.el.muted = state.muted; // routed: the master gain mutes it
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
    // The song would run on, unheard, while the AudioContext sleeps: hold it where it is.
    if (song.el && !song.el.paused) {
      song.hiddenPause = true;
      song.el.pause();
    }
  } else {
    state.ctx.resume().catch(() => {});
    if (state.customEl && state.wantMusic) state.customEl.play().catch(() => {});
    if (song.hiddenPause) {
      song.hiddenPause = false;
      if (song.on && !song.stopping && song.el) {
        startElement(song.el);
        songTo(1, 0.5, 0);
      }
    }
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
  try { fn(ctx, sfxBus(ctx, name), opts); } catch (err) { console.warn('[audio] sfx failed', name, err); }
}

/** Where an effect plays into: the SFX bus, through a small lift for the quietest ones with softSfx. */
function sfxBus(ctx, name) {
  const lift = state.softSfx && SOFT_SFX.lift[name];
  if (!lift) return state.sfx;
  const g = ctx.createGain();
  g.gain.value = Math.pow(10, lift / 20);
  g.connect(state.sfx);
  return g;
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
  configure, unlock, isUnlocked, preload, playMusic, stopMusic, restartMusic, primeMusic, currentMusic, duck, unduck,
  isMuted, setMuted, toggleMute, onMuteChange, mountMuteButton, sfx, blowLoop,
};
