/**
 * Video scene: a short birthday clip in a 9:16 card dressed with bunting and balloons, between the
 * letter and the finale. The clip is the configured VIDEO_URL (default /video/birthday-wish.mp4).
 *
 * Timeline (ms from scene start): card lifts in (1600) while a balloon bunch sways above it and the
 * music fades out (1200); 900 confetti drizzle; 1250 the bunch flies away with a chime and a burst;
 * 1600 "Getting your surprise ready…" if the clip hasn't started; 6000 give up if it never starts.
 * "Skip" shows at once in preview and after 2000 for recipients. Ends 400ms after the clip ends,
 * then the card floats away, the music fades back in (1800) and the finale follows (~1450).
 *
 * Playback: with sound first; if the browser refuses, muted with a "Tap for sound" pill; if that is
 * refused too, a "Tap to play" veil. A stall of 5s, an error, or 24s on screen also close the scene.
 *
 * The playback (the <video>, its controls, Skip, the safety nets and the music ducking) is exported as
 * mountClip(), so the 3D scene (scenes3d/video.js, the tiny door) plays the clip exactly the same way;
 * clipSrc(), preloadClip() and releaseClip() go with it. This scene's own look (the card, bunting and
 * balloons, confetti) stays here.
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { getConfig } from '../../core/api.js';
import { icon } from '../../core/ui.js';
import strings from '../../i18n/scenes/video.js';

register(strings);

const T = {
  bunchAway: 1250,
  waitVeil: 1600,
  startTimeout: 6000,
  skipRecipient: 2000,
  stall: 5000,
  ceiling: 24000,
  endHold: 400,
  floatAway: 1400,
  toFinale: 1450,
  musicOut: 1.2,
  musicIn: 1.8,
};
const VOLUME = 0.6;
const FLAGS = ['#f6c453', '#ff7a59', '#39d0c4', '#ff8fb1', '#a78bfa', '#f3e3c3', '#ffb74d', '#f6c453', '#ff7a59'];
const BUNCH = ['#ff8fb1', '#f6c453', '#39d0c4', '#a78bfa', '#ff7a59'];

/* ------------------------------------------------------------------ art (original) */
function buntingSvg() {
  const n = FLAGS.length;
  const flags = FLAGS.map((c, i) => {
    const x = 6 + (i * 188) / (n - 1);
    const sag = Math.sin((i / (n - 1)) * Math.PI) * 7;
    const y = 6 + sag;
    return `<path d="M${(x - 9).toFixed(1)} ${y.toFixed(1)} L${(x + 9).toFixed(1)} ${(y + 0.6).toFixed(1)} L${x.toFixed(1)} ${(y + 19).toFixed(1)} Z" fill="${c}"/>
            <path d="M${(x - 9).toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${(y + 19).toFixed(1)} L${(x - 3).toFixed(1)} ${(y + 4).toFixed(1)} Z" fill="#000" opacity="0.08"/>`;
  }).join('');
  return `<svg class="vid-bunting" viewBox="0 0 200 30" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M0 5 Q100 19 200 5" fill="none" stroke="#f3e3c3" stroke-width="1.2" opacity="0.9"/>${flags}</svg>`;
}

function balloonSvg(color) {
  return `<svg viewBox="0 0 40 64" aria-hidden="true" focusable="false">
    <path d="M20 41 C9 41 3 30 3 20 C3 9.5 10.6 2 20 2 C29.4 2 37 9.5 37 20 C37 30 31 41 20 41 Z" fill="${color}"/>
    <path d="M20 41 C9 41 3 30 3 20 C3 9.5 10.6 2 20 2" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2"/>
    <ellipse cx="13" cy="12.5" rx="4.2" ry="6" fill="#fff" opacity="0.55" transform="rotate(-24 13 12.5)"/>
    <path d="M17.5 41 L20 45 L22.5 41 Z" fill="${color}"/>
    <path d="M20 45 C17 50 23 54 20 63" fill="none" stroke="rgba(255,240,230,0.6)" stroke-width="0.9"/>
  </svg>`;
}

function bunchSvg() {
  const pos = [[30, 38], [62, 22], [96, 30], [128, 22], [160, 38]];
  const balloons = BUNCH.map((c, i) => {
    const [x, y] = pos[i];
    return `<g transform="translate(${x - 20} ${y - 20})">
      <path d="M20 41 C9 41 3 30 3 20 C3 9.5 10.6 2 20 2 C29.4 2 37 9.5 37 20 C37 30 31 41 20 41 Z" fill="${c}"/>
      <ellipse cx="13" cy="12.5" rx="4" ry="5.8" fill="#fff" opacity="0.5" transform="rotate(-24 13 12.5)"/>
      <path d="M17.5 41 L20 45 L22.5 41 Z" fill="${c}"/></g>`;
  }).join('');
  const strings = pos.map(([x, y]) => `<path d="M${x} ${y + 25} Q${(x + 95) / 2} ${(y + 110) / 2 + 12} 95 128" fill="none" stroke="rgba(255,240,230,0.55)" stroke-width="1"/>`).join('');
  return `<svg class="vid-bunch__svg" viewBox="0 0 190 130" aria-hidden="true" focusable="false">${strings}${balloons}<circle cx="95" cy="128" r="2" fill="#f3e3c3"/></svg>`;
}

/* ------------------------------------------------------------------ media */
let cachedVideo = null;
let cachedSrc = '';

/** One <video> per page, created early so it can buffer while the letter is read. */
function videoElement(src) {
  if (cachedVideo && cachedSrc === src) {
    if (!cachedVideo.getAttribute('src')) cachedVideo.src = src; // let go by releaseClip(): load it again
    return cachedVideo;
  }
  const v = document.createElement('video');
  v.className = 'vid-video';
  v.preload = 'auto';
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.setAttribute('webkit-playsinline', '');
  v.setAttribute('disablepictureinpicture', '');
  v.setAttribute('disableremoteplayback', '');
  v.controls = false;
  v.poster = src.replace(/\.mp4(\?.*)?$/i, '.jpg');
  v.src = src;
  cachedVideo = v;
  cachedSrc = src;
  return v;
}

async function configuredSrc() {
  try {
    const cfg = await getConfig();
    return (cfg && cfg.video && cfg.video.url) || '';
  } catch {
    return '';
  }
}

/*
 * iPhones only let a video play with sound if play() was first called on that element inside a
 * tap. So on the first tap after this module loads (e.g. "Open the gift" or "Unwrap it"), the
 * shared <video> is started muted and paused straight away; later the clip can start with sound.
 */
let primed = false;
let primeSrc = '';
function primeOnTap() {
  if (primed || !primeSrc) return;
  primed = true;
  document.removeEventListener('click', primeOnTap, true);
  document.removeEventListener('touchend', primeOnTap, true);
  const v = videoElement(primeSrc);
  if (v.isConnected) return; // the scene is already playing it
  v.muted = true;
  try {
    const p = v.play();
    if (p && p.then) {
      p.then(() => {
        if (v.isConnected) return;
        v.pause();
        try { v.currentTime = 0; } catch { /* ignore */ }
      }).catch(() => {});
    }
  } catch { /* ignore */ }
}
configuredSrc().then((src) => { primeSrc = src; });
document.addEventListener('click', primeOnTap, true);
document.addEventListener('touchend', primeOnTap, true);

/** The configured clip's URL, or '' when there is none (no video: the fireworks play instead). */
export function clipSrc() {
  return configuredSrc();
}

/** Start buffering the clip (a scene's preload, while the letter is read). */
export function preloadClip() {
  configuredSrc().then((src) => { if (src) videoElement(src).load(); }).catch(() => {});
}

/** Let go of the file after the clip (decoder memory); mountClip() loads it again if it plays once more. */
export function releaseClip() {
  const v = cachedVideo;
  if (!v || v.isConnected) return;
  try {
    v.pause();
    v.removeAttribute('src');
    v.load();
  } catch { /* ignore */ }
}

/**
 * The clip and its playback, shared by this scene and the 3D one (scenes3d/video.js): the page's one
 * <video>, played with sound first; if the browser refuses, muted with a "Tap for sound" pill; if that
 * is refused too, a "Tap to play" veil. A progress bar, "Getting the video ready…" after 1.6 s, a Skip
 * button (.vid-skip: at once in preview, after 2 s for recipients), and the safety nets that close it:
 * 6 s without starting, a 5 s stall, an error, 24 s on screen (visible time). The music fades out under
 * the clip from now on, and comes back when it closes (or when the scene ends).
 *
 *   const clip = mountClip(ctx, { src, onClose });
 *   clip.el        .vid-clip: the video, its bar and its overlays (the scene places and sizes it)
 *   clip.skip      the .vid-skip button (the scene places it)
 *   clip.video     the <video>
 *   clip.start()   play, and start the Skip / wait / start-timeout timers
 *   clip.closed    Promise<reason>: 'ended' | 'skip' | 'stall' | 'error' | 'timeout' | 'ceiling' |
 *                  'blocked', once the clip has stopped (after a 300 ms volume fade unless it ended) and
 *                  the music is on its way back; 'abort' if the scene is torn down first
 *   clip.closing   true from the moment it starts to close
 *   clip.later(ms, fn)  a timer that dies when the clip closes or the scene ends
 *   onClose(reason)     called the moment it starts to close, before the fade (e.g. fade the picture)
 *
 * Every listener and timer goes through ctx (removed when the scene ends).
 */
export function mountClip(ctx, { src, onClose = null } = {}) {
  const { t, audio, signal } = ctx;

  /* ---------------------------------------------------------------- build */
  const video = videoElement(src);
  video.currentTime = 0;
  const fill = h('span', { class: 'vid-bar__fill' });
  const waitText = h('span', { class: 'vid-wait__text' });
  const wait = h('div', { class: 'vid-wait', attrs: { role: 'status' } }, h('span', { class: 'vid-wait__spin', attrs: { 'aria-hidden': 'true' } }), waitText);
  const playLabel = h('span', { class: 'vid-play__label' });
  const playBtn = h('button', { class: 'vid-play', type: 'button' }, h('span', { class: 'vid-play__icon', attrs: { 'aria-hidden': 'true' } }, '▶'), playLabel);
  const soundLabel = h('span');
  const soundBtn = h('button', { class: 'vid-sound', type: 'button' }, icon('soundOn'), soundLabel);
  const skipLabel = h('span');
  const skipBtn = h('button', { class: 'vid-skip', type: 'button' }, skipLabel, h('span', { attrs: { 'aria-hidden': 'true' }, text: ' ›' }));
  wait.hidden = true;
  playBtn.hidden = true;
  soundBtn.hidden = true;

  const clip = h('div', { class: 'vid-clip' }, video, h('div', { class: 'vid-bar', attrs: { 'aria-hidden': 'true' } }, fill), wait, playBtn, soundBtn);

  const render = () => {
    video.setAttribute('aria-label', t('video.aria'));
    waitText.textContent = t('video.wait');
    playLabel.textContent = t('video.play');
    soundLabel.textContent = t('video.sound');
    skipLabel.textContent = t('video.skip');
    skipBtn.setAttribute('aria-label', t('video.skipAria'));
  };
  render();
  ctx.onLang(render);

  /* ---------------------------------------------------------------- state + timers */
  let playing = false;
  let blocked = false;
  let closing = false;
  let mutedByPolicy = false;
  let visibleMs = 0;
  let stallTimer = 0;
  let counter = 0;
  const timers = new Set();
  const later = (ms, fn) => {
    const id = setTimeout(() => { timers.delete(id); if (!signal.aborted && !closing) fn(); }, ms);
    timers.add(id);
    return id;
  };
  const clearTimers = () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    clearTimeout(stallTimer);
    clearInterval(counter);
  };
  let resolveClosed;
  const closed = new Promise((r) => { resolveClosed = r; });
  // Torn down (Back, replay): settle at once; the player sees the abort and stops.
  signal.addEventListener('abort', () => resolveClosed('abort'), { once: true });

  // Music fades out under the clip, and must come back however the scene ends.
  audio.duck(0, T.musicOut);
  let unducked = false;
  const restoreMusic = (seconds) => { if (!unducked) { unducked = true; audio.unduck(seconds); } };
  ctx.cleanup(() => {
    clearTimers();
    try { video.pause(); } catch { /* ignore */ }
    restoreMusic(0.6);
  });

  const applyMute = () => {
    if (audio.isMuted()) video.muted = true;
    else if (!mutedByPolicy) video.muted = false;
  };
  ctx.cleanup(audio.onMuteChange(applyMute));

  /* ---------------------------------------------------------------- playback */
  async function tryPlay() {
    try { video.volume = VOLUME; } catch { /* iOS ignores volume */ }
    mutedByPolicy = false;
    applyMute();
    try {
      await video.play();
      return true;
    } catch (err) {
      if (signal.aborted || closing) return false;
      if (err && err.name === 'AbortError') return false;
    }
    // Sound not allowed without a fresh tap: play muted and offer the sound.
    mutedByPolicy = true;
    video.muted = true;
    try {
      await video.play();
      if (!audio.isMuted()) soundBtn.hidden = false;
      return true;
    } catch {
      return false;
    }
  }

  async function begin() {
    const ok = await tryPlay();
    if (signal.aborted || closing) return;
    if (!ok) showBlocked();
  }

  function showBlocked() {
    blocked = true;
    wait.hidden = true;
    playBtn.hidden = false;
    playBtn.focus({ preventScroll: true });
  }

  ctx.listen(playBtn, 'click', async () => {
    audio.sfx('tap');
    playBtn.hidden = true;
    mutedByPolicy = false;
    applyMute();
    try {
      await video.play();
      blocked = false;
    } catch {
      close('blocked');
    }
  });
  ctx.listen(soundBtn, 'click', () => {
    mutedByPolicy = false;
    video.muted = false;
    soundBtn.hidden = true;
    vibrate(8);
  });
  ctx.listen(skipBtn, 'click', () => { audio.sfx('tap'); close('skip'); });

  ctx.listen(video, 'playing', () => {
    playing = true;
    blocked = false;
    wait.hidden = true;
    playBtn.hidden = true;
    clearTimeout(stallTimer);
  });
  ctx.listen(video, 'timeupdate', () => {
    clearTimeout(stallTimer);
    if (video.duration > 0) fill.style.transform = `scaleX(${Math.min(1, video.currentTime / video.duration)})`;
  });
  ctx.listen(video, 'waiting', () => {
    if (!playing) return;
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => close('stall'), T.stall);
  });
  ctx.listen(video, 'ended', () => {
    fill.style.transform = 'scaleX(1)';
    later(T.endHold, () => close('ended'));
  });
  ctx.listen(video, 'error', () => close('error'));
  ctx.listen(video, 'pause', () => {
    // The system paused it (e.g. a call or another tab took audio) while we're visible.
    if (closing || video.ended || document.hidden || signal.aborted) return;
    if (playing) showBlocked();
  });
  ctx.listen(document, 'visibilitychange', () => {
    if (closing) return;
    if (document.hidden) { try { video.pause(); } catch { /* ignore */ } return; }
    if (!video.ended) video.play().catch(() => showBlocked());
  });

  // Visible-time ceiling (only counts while the tab is visible).
  counter = setInterval(() => {
    if (document.hidden || closing) return;
    visibleMs += 500;
    if (visibleMs >= T.ceiling) close('ceiling');
  }, 500);

  /* ---------------------------------------------------------------- close */
  async function close(reason) {
    if (closing || signal.aborted) return;
    closing = true;
    clearTimers();
    wait.hidden = true;
    playBtn.hidden = true;
    soundBtn.hidden = true;
    skipBtn.classList.remove('is-in');
    if (onClose) { try { onClose(reason); } catch (err) { console.error('[video] onClose', err); } }
    if (reason === 'ended') {
      video.pause();
    } else {
      // fade the clip out quickly instead of cutting it
      const from = video.volume;
      const t0 = performance.now();
      await new Promise((resolve) => {
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / 300);
          try { video.volume = from * (1 - k); } catch { /* ignore */ }
          if (k < 1 && !signal.aborted) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
      video.pause();
    }
    restoreMusic(T.musicIn);
    resolveClosed(reason);
  }

  /** Play, with the Skip button, the "getting ready" note and the start timeout on their timers. */
  function start() {
    later(ctx.preview ? 0 : T.skipRecipient, () => skipBtn.classList.add('is-in'));
    later(T.waitVeil, () => { if (!playing && !blocked) wait.hidden = false; });
    later(T.startTimeout, () => { if (!playing && !blocked) close('timeout'); });
    begin();
  }

  return {
    el: clip,
    skip: skipBtn,
    video,
    start,
    closed,
    close,
    later,
    get closing() { return closing; },
  };
}

export default {
  id: 'video',
  backdrop: 'night',
  chrome: 'dark',

  preload() {
    preloadClip();
  },

  async play(stage, ctx) {
    const { t, audio, fx, signal } = ctx;
    const src = await configuredSrc();
    if (!src || signal.aborted) return;
    const reduced = prefersReducedMotion();

    /* ---------------------------------------------------------------- build */
    const player = mountClip(ctx, { src });
    const { later } = player;
    const balloonL = h('span', { class: 'vid-balloon vid-balloon--l', attrs: { 'aria-hidden': 'true' } }, fromHTML(balloonSvg('#ff8fb1')));
    const balloonR = h('span', { class: 'vid-balloon vid-balloon--r', attrs: { 'aria-hidden': 'true' } }, fromHTML(balloonSvg('#39d0c4')));
    const card = h('div', { class: 'vid-card', attrs: { role: 'group' } }, fromHTML(buntingSvg()), player.el, balloonL, balloonR);
    const bunch = h('div', { class: 'vid-bunch', attrs: { 'aria-hidden': 'true' } }, fromHTML(bunchSvg()));
    const wrap = h('div', { class: 'vid-wrap' }, bunch, card, player.skip);
    stage.appendChild(wrap);

    const render = () => {
      card.setAttribute('aria-label', t('video.aria'));
    };
    render();
    ctx.onLang(render);

    let resolveDone;
    const done = new Promise((r) => { resolveDone = r; });
    // Torn down (Back, replay): settle at once; the player sees the abort and stops.
    signal.addEventListener('abort', () => resolveDone(), { once: true });

    /* ---------------------------------------------------------------- close: the card floats away */
    player.closed.then(async (reason) => {
      if (reason === 'abort') return;
      audio.sfx('chime');
      if (reduced) {
        await animate(card, [{ opacity: 1 }, { opacity: 0 }], { duration: 500 });
      } else {
        bunch.classList.remove('is-away');
        bunch.classList.add('is-back');
        animate(card, [
          { transform: 'translateY(0) scale(1) rotate(0deg)' },
          { transform: 'translateY(12%) scale(0.78) rotate(-1deg)', offset: 0.25 },
          { transform: 'translateY(10%) scale(0.78) rotate(0deg)', offset: 0.4 },
          { transform: 'translateY(-150vh) scale(0.78) rotate(4deg)' },
        ], { duration: T.floatAway, easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)', essential: true });
        animate(bunch, [
          { transform: 'translateX(-50%) translateY(0) scale(1)' },
          { transform: 'translateX(-50%) translateY(-150vh) scale(1)' },
        ], { duration: T.floatAway, delay: 200, easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)' });
        setTimeout(() => { if (!signal.aborted) fx.confettiRain({ duration: 1600, density: 36 }); }, 400);
      }
      setTimeout(() => resolveDone(), reduced ? 600 : T.toFinale);
    });

    /* ---------------------------------------------------------------- entry */
    if (reduced) {
      await animate(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
      bunch.hidden = true;
      later(500, () => fx.sparkles({ x: window.innerWidth / 2, y: card.getBoundingClientRect().top + 20, count: 8 }));
    } else {
      bunch.classList.add('is-in');
      animate(card, [
        { transform: 'translateY(110vh) scale(0.78) rotate(0deg)' },
        { transform: 'translateY(-4%) scale(0.78) rotate(-2.5deg)', offset: 0.45 },
        { transform: 'translateY(1%) scale(0.78) rotate(2deg)', offset: 0.62 },
        { transform: 'translateY(0) scale(0.78) rotate(0deg)', offset: 0.76 },
        { transform: 'translateY(0) scale(1) rotate(0deg)' },
      ], { duration: 1600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      later(900, () => fx.confettiRain({ duration: 2200, density: window.innerWidth < 560 ? 24 : 40 }));
      later(T.bunchAway, () => {
        bunch.classList.add('is-away');
        audio.sfx('chime');
        const r = card.getBoundingClientRect();
        fx.confetti({ x: r.left + r.width / 2, y: r.top + 6, count: window.innerWidth < 560 ? 22 : 36, power: 520, spread: 120 });
        vibrate(10);
      });
    }

    player.start();
    await done;
  },
};
