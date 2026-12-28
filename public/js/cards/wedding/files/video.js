/**
 * The invitation as a video file, made in the buyer's own browser: an MP4 of 720 x 1280, 30 pictures a second, H.264 and
 * AAC, 32 to 56 s long. That is what WhatsApp, Instagram, galleries and QuickTime take.
 *
 *   makeVideo(gift, { onProgress(0..1), signal })   call it inside a tap. A promise for { blob, name, sound }
 *     gift     film/gift.js toGift()
 *     name     'aarav-and-meera.mp4'. A browser that can only record, and only WebM, gives .webm: WhatsApp and Instagram
 *              don't take that one
 *     sound    false if the music could not be put in: the video is silent then
 *   onProgress never goes back. A second call waits until the first one is done. The promise rejects with an AbortError
 *   when `signal` is aborted, and with an error whose code is 'unsupported' where a browser can't make a video. After any
 *   other error it is worth another try.
 *
 * Every picture is drawn from its time (film/movie.js), so it takes as long as the device needs: about half a minute.
 * The music is one of kit/music.js WEDDING_TRACKS, put into the file as it is. Only a browser without an encoder has to
 * record the film while it plays (record.js).
 */
import { abortError, isAbort } from '../../../core/dom.js';
import { WEDDING_TRACKS } from '../../kit/music.js';
import { createMovie, timeline, VIDEO_HIGH } from '../film/movie.js';
import { readAdts } from './aac.js';
import { encodePictures } from './encode.js';
import { muxMp4 } from './mp4.js';
import { openSpeaker, recordFilm } from './record.js';
import { fileName } from './save.js';

const [WIDE, HIGH, FPS] = [720, 1280, 30];
const DENSITY = WIDE / 390;
/** The size of the file, in bytes, and the most a picture needs, in bits a second. */
const FILE_MAX = 13.4e6;
const BITRATE_MAX = 3.5e6;
/** Once the pictures are done, the music gets this much more time to arrive (ms). */
const MUSIC_LATE = 8000;
/** How much of the progress is over when the film is ready to be drawn, and when all its pictures are. */
const [READY, DRAWN] = [0.03, 0.98];

/** `promise`, or an AbortError at once when `signal` is aborted: for what can't be stopped itself. */
function orAbort(promise, signal) {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const stop = () => reject(abortError());
    if (signal.aborted) stop();
    signal.addEventListener('abort', stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

/** The file with the music, or null: a video without sound is better than none. */
async function loadMusic(seconds, signal) {
  for (let tries = 0; tries < 2; tries += 1) {
    try {
      const res = await fetch(WEDDING_TRACKS[seconds], { signal });
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (res.ok && readAdts(bytes)) return bytes;
    } catch (err) { if (isAbort(err)) return null; }
  }
  return null;
}

/** A phone turns its screen off, and with it the page, when nobody touches it for half a minute. */
function keepAwake() {
  let lock = null;
  let over = false;
  const ask = async () => {
    if (over || document.hidden || !navigator.wakeLock) return;
    try { lock = await navigator.wakeLock.request('screen'); } catch { return; } // it may refuse, for one when the battery is low
    if (over) lock.release().catch(() => {});
  };
  document.addEventListener('visibilitychange', ask); // it is taken back when another app is opened
  ask();
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', ask);
    if (lock) lock.release().catch(() => {});
  };
}

/** So that the page can show that something has begun before the drawings take all of its time. */
const firstPaint = () => new Promise((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve, 0));
  setTimeout(resolve, 150); // a tab in the background never paints
});

/** paint(ctx, i): draws picture i. If a drawing fails, its text alone, as in the link: that must not cost the whole video. */
function painter(movie, film) {
  let failed = false;
  return (ctx, i) => {
    const moment = film.at((i * 1000) / FPS);
    ctx.setTransform(DENSITY, 0, 0, DENSITY, 0, 0);
    try { movie.draw(ctx, moment); } catch (err) {
      if (!failed) console.error('A moment of the invitation could not be drawn.', err);
      failed = true;
      ctx.canvas.width = WIDE; // forgets whatever the drawing had half done
      ctx.setTransform(DENSITY, 0, 0, DENSITY, 0, 0);
      movie.plain(ctx, moment);
    }
  };
}

async function make(gift, onProgress, signal, speaker) {
  const sleep = keepAwake();
  let shown = 0;
  const progress = (p) => { if (p > shown) { shown = p; onProgress(p); } };
  let movie = null;
  try {
    await firstPaint();
    movie = await orAbort(createMovie({ gift, high: VIDEO_HIGH, density: DENSITY, as: 'video', stale: () => Boolean(signal && signal.aborted) }), signal);
    const film = timeline(movie);
    const { seconds } = film;
    const loading = loadMusic(seconds, signal);
    const music = () => orAbort(Promise.race([loading, new Promise((resolve) => { setTimeout(resolve, MUSIC_LATE, null); })]), signal);
    const drawn = (p) => progress(READY + (DRAWN - READY) * p);
    progress(READY);
    const job = {
      width: WIDE,
      height: HIGH,
      fps: FPS,
      bitrate: Math.min(BITRATE_MAX, (FILE_MAX * 8) / seconds - 128000),
      paint: painter(movie, film),
      signal,
    };
    let video = null;
    let recorded = null;
    try {
      const count = seconds * FPS;
      video = await encodePictures({ ...job, count, onPicture: (n) => drawn(n / count) });
    } catch (err) {
      if (isAbort(err)) throw err;
      recorded = await recordFilm({ ...job, seconds, music: await music(), speaker, onProgress: drawn });
      video = recorded.video;
    }
    let { blob, sound } = recorded || {};
    if (video) {
      const file = await music();
      const frames = file && readAdts(file);
      blob = new Blob(muxMp4({ video: { width: WIDE, height: HIGH, seconds, ...video }, sound: frames }), { type: 'video/mp4' });
      sound = Boolean(frames);
    }
    progress(1);
    return { blob, name: fileName(gift.names, blob.type === 'video/mp4' ? 'mp4' : 'webm'), sound };
  } finally {
    if (movie) movie.free();
    sleep();
  }
}

let last = Promise.resolve(); // one video at a time: a phone has few encoders, and little memory

export function makeVideo(gift, { onProgress = () => {}, signal } = {}) {
  const speaker = typeof VideoEncoder === 'undefined' ? openSpeaker() : null; // to record with: it needs the tap
  const mine = last.then(() => {
    if (signal && signal.aborted) throw abortError();
    return make(gift, onProgress, signal, speaker);
  }).finally(() => { if (speaker) speaker.close().catch(() => {}); });
  last = mine.then(() => {}, () => {});
  return orAbort(mine, signal);
}
