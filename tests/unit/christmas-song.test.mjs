/**
 * The Christmas film's one song in the audio engine (public/js/core/audio.js), with stand-ins for
 * <audio> and Web Audio: it buffers from the start, starts inside the tap that asks for it, goes through
 * the music bus once, survives a stop that is immediately taken back, restarts from 0:00 after a real
 * stop, retries a failed load once and then stays silent (never another track), and keeps the
 * birthday film's effects exactly as they were.
 * node --test tests/unit/christmas-song.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

/* ------------------------------------------------------------------ stand-ins */
const media = [];
class FakeAudio {
  constructor() {
    Object.assign(this, { paused: true, currentTime: 0, loop: false, preload: '', volume: 1, muted: false, error: null, calls: [], listeners: {}, _src: '' });
    media.push(this);
  }
  get src() { return this._src; }
  set src(v) { this._src = v; this.calls.push(['src', v]); }
  removeAttribute(name) { if (name === 'src') this._src = ''; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  emit(type) { for (const fn of [...(this.listeners[type] || [])]) fn(); }
  load() { this.calls.push(['load']); }
  play() { this.calls.push(['play', this.currentTime]); this.paused = false; return Promise.resolve(); }
  pause() { this.calls.push(['pause']); this.paused = true; }
  plays() { return this.calls.filter((c) => c[0] === 'play'); }
}
class FakeParam {
  constructor(v) { this.value = v; this.events = []; }
  setTargetAtTime(v, t, tau) { this.events.push(['target', v, t, tau]); }
  setValueAtTime(v, t) { this.events.push(['value', v, t]); }
  cancelScheduledValues(t) { this.events.push(['cancel', t]); }
  exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); }
  linearRampToValueAtTime(v, t) { this.events.push(['lin', v, t]); }
  /** where the automation is heading: the last target, else the value. */
  get aim() { const e = [...this.events].reverse().find((x) => x[0] !== 'cancel'); return e ? e[1] : this.value; }
}
class FakeNode {
  constructor(kind, params = {}) { Object.assign(this, { kind, outputs: [], ...params }); }
  connect(dest) { this.outputs.push(dest); return dest; }
  disconnect() { this.outputs = []; }
}
const contexts = [];
class FakeAudioContext {
  constructor() {
    Object.assign(this, { currentTime: 0, state: 'running', sampleRate: 48000, destination: new FakeNode('destination'), gains: [], sources: 0, compressors: [] });
    contexts.push(this);
  }
  createGain() { const g = new FakeNode('gain', { gain: new FakeParam(1) }); this.gains.push(g); return g; }
  createMediaElementSource(el) { this.sources++; return new FakeNode('media', { el }); }
  createDynamicsCompressor() {
    const c = new FakeNode('compressor', { threshold: new FakeParam(-24), knee: new FakeParam(30), ratio: new FakeParam(12), attack: new FakeParam(0.003), release: new FakeParam(0.25) });
    this.compressors.push(c);
    return c;
  }
  createBuffer() { return {}; }
  createBufferSource() { return Object.assign(new FakeNode('buffer'), { start() {} }); }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
}

const docListeners = {};
globalThis.window = globalThis;
globalThis.AudioContext = FakeAudioContext;
globalThis.Audio = FakeAudio;
globalThis.document = { hidden: false, addEventListener: (type, fn) => { (docListeners[type] ||= []).push(fn); } };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 16);
const SONG = '/audio/christmas-main.mp3';

let n = 0;
/** A fresh engine (module state is per import URL). */
async function engine({ ios = false } = {}) {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  if (ios) Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }, configurable: true });
  try {
    return await import(`../../public/js/core/audio.js?engine=${++n}`);
  } finally {
    if (ios) Object.defineProperty(globalThis, 'navigator', real);
  }
}
const fresh = () => { media.length = 0; contexts.length = 0; };

test('the song is buffered from the start (preload="auto", load()), loops, and nothing else is fetched', async (t) => {
  fresh();
  const fetched = t.mock.method(globalThis, 'fetch', async () => { throw new Error('no fetch expected'); });
  const audio = await engine();
  assert.equal(audio.CHRISTMAS_SONG, SONG);
  audio.configure({ songUrl: audio.CHRISTMAS_SONG, softSfx: true });
  audio.preload('theme');
  audio.preload('theme');
  assert.equal(media.length, 1, 'one element');
  const [el] = media;
  assert.equal(el.src, SONG);
  assert.equal(el.preload, 'auto');
  assert.equal(el.loop, true);
  assert.ok(el.calls.some((c) => c[0] === 'load'));
  assert.equal(el.plays().length, 0, 'nothing plays before a tap');
  assert.equal(fetched.mock.callCount(), 0, 'desktop/Android: the element buffers it, no second download');
});

test('playMusic() starts it inside the same call (the tap), through one MediaElementSource, and only once', async (t) => {
  fresh();
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('no fetch expected'); });
  const audio = await engine();
  audio.configure({ songUrl: audio.CHRISTMAS_SONG, softSfx: true });
  audio.preload('theme');
  audio.unlock();
  const [ctx] = contexts;
  const [el] = media;
  assert.equal(ctx.sources, 1, 'routed through Web Audio as soon as the context exists');
  const p = audio.playMusic('theme');
  assert.deepEqual(el.plays(), [['play', 0]], 'play() ran before playMusic() returned: inside the tap');
  await p;
  assert.equal(audio.currentMusic(), 'theme');
  audio.playMusic('theme');
  audio.unlock();
  audio.preload('theme');
  assert.equal(el.plays().length, 1, 'asking again while it plays does nothing');
  assert.equal(ctx.sources, 1, 'one MediaElementSource per element, ever');
  assert.equal(media.length, 1, 'no other element, no other track');
  assert.equal(el.volume, 1, 'its level is a gain, not el.volume');
});

test('a stop taken back at once carries on (no pause, no restart); a finished stop rewinds to 0:00', async (t) => {
  fresh();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const audio = await engine();
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.unlock();
  audio.playMusic('theme');
  const [el] = media;
  const [ctx] = contexts;
  const gain = ctx.gains.find((g) => g.gain.events.some((e) => e[0] === 'value' && e[1] === 0));
  assert.ok(gain, 'the song fades in from silence');
  el.currentTime = 42;
  audio.stopMusic({ fade: 0.5 }); // e.g. a player destroyed just before the next one starts
  assert.equal(gain.gain.aim, 0);
  audio.playMusic('theme');
  assert.equal(gain.gain.aim, 1, 'it comes straight back up');
  t.mock.timers.tick(2000);
  assert.ok(!el.calls.some((c) => c[0] === 'pause'), 'never paused');
  assert.equal(el.currentTime, 42, 'never restarted');
  assert.equal(el.plays().length, 1);

  audio.stopMusic({ fade: 0.5 }); // the film is closed
  t.mock.timers.tick(700);
  assert.ok(el.paused);
  assert.equal(el.currentTime, 0, 'rewound');
  audio.playMusic('theme'); // replay: from the top, with a short fade-in
  assert.deepEqual(el.plays().at(-1), ['play', 0]);
  assert.equal(gain.gain.aim, 1);
});

test('restartMusic() ("Watch again") goes back to 0:00 inside the tap; without a song it is stopMusic()', async (t) => {
  fresh();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const audio = await engine();
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.unlock();
  audio.playMusic('theme');
  const [el] = media;
  el.currentTime = 80;
  audio.restartMusic({ fade: 0.6 });
  assert.equal(el.plays().length, 2, 'play() is called in the tap (a no-op while it plays)');
  t.mock.timers.tick(500);
  assert.equal(el.currentTime, 0);
  assert.equal(audio.currentMusic(), 'theme');
  // stopped and paused: it starts again from 0:00 right in the tap
  audio.stopMusic({ fade: 0.2 });
  t.mock.timers.tick(400);
  el.currentTime = 5;
  audio.restartMusic();
  assert.deepEqual(el.plays().at(-1), ['play', 0]);

  fresh();
  const birthday = await engine();
  birthday.unlock();
  birthday.restartMusic();
  assert.equal(birthday.currentMusic(), null);
  assert.equal(media.length, 0, 'no song element on a birthday page');
});

test('a load error is retried once; after a second one the film goes on silently with one warning', async (t) => {
  fresh();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const warn = t.mock.method(console, 'warn', () => {});
  const fetched = t.mock.method(globalThis, 'fetch', async () => { throw new Error('no fetch expected'); });
  const audio = await engine();
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.preload('theme');
  const [el] = media;
  el.error = { code: 4 };
  el.emit('error'); // e.g. a 404 while the file has not been added yet
  assert.equal(warn.mock.callCount(), 0);
  t.mock.timers.tick(1600);
  assert.equal(el.calls.filter((c) => c[0] === 'src').length, 2, 'one more try');
  el.emit('error');
  assert.equal(warn.mock.callCount(), 1, 'one warning');
  assert.match(String(warn.mock.calls[0].arguments[0]), /christmas-main\.mp3/);
  audio.unlock();
  audio.playMusic('theme');
  audio.unduck();
  audio.restartMusic();
  assert.equal(el.plays().length, 0, 'silence, not another track');
  assert.equal(audio.currentMusic(), null);
  assert.equal(media.length, 1);
  assert.equal(fetched.mock.callCount(), 0, 'and no theme is fetched instead');
  el.emit('error');
  assert.equal(warn.mock.callCount(), 1, 'still one warning');
});

test('ducking moves the music bus (the song is on it) and brings back a song the system paused', async () => {
  fresh();
  const audio = await engine();
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.unlock();
  audio.playMusic('theme');
  const [ctx] = contexts;
  const [el] = media;
  const bus = ctx.gains[1]; // master, music, sfx…
  audio.duck(0, 1.2);
  assert.deepEqual(bus.gain.events.at(-1).slice(0, 2), ['target', 0]);
  el.pause(); // iOS paused it for the clip's own sound
  audio.unduck(1.8);
  assert.ok(Math.abs(bus.gain.events.at(-1)[1] - 0.6) < 1e-9);
  assert.equal(el.paused, false, 'it carries on after the clip');
});

test('primeMusic() (the builder preview tap) plays and pauses at once, so the film may start it later', async () => {
  fresh();
  const audio = await engine();
  audio.primeMusic(); // no song: nothing
  assert.equal(media.length, 0);
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.preload('theme');
  audio.primeMusic();
  audio.primeMusic();
  const [el] = media;
  assert.deepEqual(el.calls.filter((c) => c[0] === 'play' || c[0] === 'pause'), [['play', 0], ['pause']], 'once, and silent');
  assert.equal(el.paused, true);
  assert.equal(audio.currentMusic(), null, 'nothing started');
  audio.unlock();
  audio.playMusic('theme'); // the film, a moment later
  assert.equal(el.paused, false);
});

test('a hidden tab holds the song where it is; back in view it carries on', async () => {
  fresh();
  const audio = await engine();
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.unlock();
  audio.playMusic('theme');
  const [el] = media;
  el.currentTime = 33;
  document.hidden = true;
  for (const fn of docListeners.visibilitychange) fn();
  assert.equal(el.paused, true);
  document.hidden = false;
  for (const fn of docListeners.visibilitychange) fn();
  assert.equal(el.paused, false);
  assert.equal(el.currentTime, 33);
});

test('effects: the birthday bus is unchanged, the Christmas bus is lower and limited', async () => {
  fresh();
  const birthday = await engine();
  birthday.unlock();
  let [ctx] = contexts;
  const [master, , sfx] = ctx.gains;
  assert.equal(sfx.gain.value, 0.85);
  assert.deepEqual(sfx.outputs, [master], 'straight to the master');
  assert.equal(ctx.compressors.length, 0);

  fresh();
  const xmas = await engine();
  xmas.configure({ songUrl: SONG, softSfx: true });
  xmas.unlock();
  [ctx] = contexts;
  const [m2, , sfx2, out] = ctx.gains;
  const [lim] = ctx.compressors;
  assert.ok(sfx2.gain.value < 0.85, `bus ${sfx2.gain.value}`);
  assert.deepEqual(sfx2.outputs, [lim]);
  assert.deepEqual(lim.outputs, [out]);
  assert.deepEqual(out.outputs, [m2]);
  assert.ok(lim.ratio.value >= 12 && lim.threshold.value <= -12, 'a limiter, not a gentle compressor');
});

test('iOS: the file is fetched into memory at once and played from there; a tap before that streams it', async (t) => {
  fresh();
  let resolveFetch;
  let signal;
  const fetched = t.mock.method(globalThis, 'fetch', (url, init) => {
    signal = init.signal;
    return new Promise((r) => { resolveFetch = () => r(new Response(new Blob([new Uint8Array(16)], { type: 'audio/mpeg' }))); });
  });
  let audio = await engine({ ios: true });
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.preload('theme');
  assert.equal(fetched.mock.callCount(), 1);
  assert.equal(fetched.mock.calls[0].arguments[0], SONG);
  let [el] = media;
  assert.equal(el.src, '', 'not streamed meanwhile (no second download)');
  resolveFetch();
  await new Promise((r) => setTimeout(r, 20));
  assert.match(el.src, /^blob:/, 'plays the copy in memory');
  audio.unlock();
  audio.playMusic('theme');
  assert.equal(el.plays().length, 1);

  fresh();
  audio = await engine({ ios: true });
  audio.configure({ songUrl: SONG, softSfx: true });
  audio.preload('theme');
  [el] = media;
  audio.unlock();
  audio.playMusic('theme'); // "Unwrap it" before the copy is complete
  assert.equal(el.src, SONG, 'streams it');
  assert.equal(signal.aborted, true, 'and drops the copy');
  assert.equal(el.plays().length, 1);
});
