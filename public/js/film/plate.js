/**
 * A video plate for a Christmas scene: a short rendered clip (/video/christmas/) that plays behind the
 * scene's own words and buttons. Its first frame is the poster, so something shows before it can play.
 * The scene keeps its drawn art as the fallback: when the clip cannot load or play in time, the plate
 * says so and the scene carries on with the art.
 *
 *   warmPlate(src)                                    from a scene's preload(): starts the download early
 *   const plate = videoPlate({ src, poster, end, cls, fit, position })
 *   stage.append(plate.el)                            a <div aria-hidden> the scene's CSS positions
 *   if (await plate.ready(2500)) …                    true once the first frame can be shown (the video's,
 *                                                     or its poster's: the same frame)
 *   await plate.play()                                true at the clip's end (its last frame stays up),
 *                                                     false when it could not play (e.g. autoplay blocked)
 *                                                     or did not start within 4 s
 *   plate.showEnd(ms)                                 fades in the `end` still (reduced motion, a stall)
 *   plate.dispose()                                   stops it and lets the browser drop the file
 *
 * The video is muted, inline and without controls, so phones play it in place without a tap of its own.
 * The wrapper gets no position of its own: give `cls` position absolute (or relative) and a size in the
 * scene's stylesheet. The video and the end still fill it, with `fit` / `position` as object-fit /
 * object-position (cover, centre by default).
 */
import { h } from '../core/dom.js';

/** Warmed <video> elements by src, handed to the first plate that asks for that src. */
const warmed = new Map();

function makeVideo(src) {
  const video = document.createElement('video');
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('disablepictureinpicture', '');
  video.setAttribute('disableremoteplayback', '');
  video.setAttribute('preload', 'auto');
  video.setAttribute('tabindex', '-1');
  video.controls = false;
  video.src = src;
  return video;
}

/** Starts loading the clips before their scene begins (best effort). */
export function warmPlate(...srcs) {
  for (const src of srcs) {
    if (!src || warmed.has(src)) continue;
    try {
      const video = makeVideo(src);
      video.load();
      warmed.set(src, video);
    } catch { /* best effort */ }
  }
}

export function videoPlate({ src, poster = '', end = '', cls = '', fit = 'cover', position = '50% 50%' } = {}) {
  const fill = `position:absolute;inset:0;width:100%;height:100%;object-fit:${fit};object-position:${position};display:block;`;
  const video = warmed.get(src) || makeVideo(src);
  warmed.delete(src);
  if (poster) video.poster = poster;
  video.loop = false;
  video.style.cssText = fill;

  const still = end
    ? h('img', { attrs: { src: end, alt: '', draggable: 'false', decoding: 'async' } })
    : null;
  if (still) still.style.cssText = `${fill}opacity:0;transition:opacity 600ms ease;pointer-events:none;`;

  const el = h('div', { class: ['vplate', cls].filter(Boolean), attrs: { 'aria-hidden': 'true' } }, video, still);

  // a warmed video may have failed before this plate listened
  let failed = !!video.error;
  video.addEventListener('error', () => { failed = true; }, { once: true });

  /**
   * true once the first frame can be shown: the video has it, or its poster (the same frame) has loaded.
   * The poster counts because Safari on iPhone loads no video data before play() is called, so there the
   * video never has its first frame in advance. false on an error, or when neither happens within `ms`.
   */
  function ready(ms = 2500) {
    if (failed) return Promise.resolve(false);
    if (video.readyState >= 2) return Promise.resolve(true);
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.removeEventListener('loadeddata', onData);
        video.removeEventListener('error', onError);
        resolve(ok && !failed);
      };
      const onData = () => finish(true);
      const onError = () => finish(false);
      const timer = setTimeout(() => finish(video.readyState >= 2), ms);
      video.addEventListener('loadeddata', onData);
      video.addEventListener('error', onError);
      if (poster) {
        const img = new Image();
        img.decoding = 'async';
        img.src = poster;
        if (img.decode) img.decode().then(() => finish(true), () => {});
        else img.addEventListener('load', () => finish(true), { once: true });
      }
    });
  }

  /**
   * Plays the clip once. true at its end (the last frame stays up); false when it could not play, or did
   * not start within `startWithin` ms (a clip still loading on a slow network: the poster stays meanwhile).
   */
  async function play(startWithin = 4000) {
    if (failed) return false;
    let attempt;
    try {
      // Seeking back to 0 when the clip is already there makes the browser wait on a seek
      // before the first frames play, which shows as a hitch at the start.
      if (video.currentTime > 0.01) video.currentTime = 0;
      attempt = video.play();
    } catch {
      return false;
    }
    let startTimer;
    const started = await Promise.race([
      Promise.resolve(attempt).then(() => true, () => false),
      new Promise((resolve) => { startTimer = setTimeout(() => resolve(false), startWithin); }),
    ]);
    clearTimeout(startTimer);
    if (!started) {
      try { video.pause(); } catch { /* not playing */ }
      return false;
    }
    return new Promise((resolve) => {
      const finish = (ok) => {
        clearTimeout(timer);
        video.removeEventListener('ended', onEnd);
        video.removeEventListener('error', onError);
        resolve(ok);
      };
      const onEnd = () => finish(true);
      const onError = () => finish(false);
      // A clip that stalls part way never ends: give up a few seconds after it should have.
      const timer = setTimeout(() => finish(false), ((Number.isFinite(video.duration) ? video.duration : 2) + 4) * 1000);
      video.addEventListener('ended', onEnd);
      video.addEventListener('error', onError);
    });
  }

  /** Fades in the end still over the video (no-op without one). */
  function showEnd(ms = 600) {
    if (!still) return;
    still.style.transitionDuration = `${Math.max(0, ms)}ms`;
    still.style.opacity = '1';
  }

  function dispose() {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch { /* already gone */ }
  }

  return { el, video, ready, play, showEnd, dispose, get failed() { return failed; } };
}
