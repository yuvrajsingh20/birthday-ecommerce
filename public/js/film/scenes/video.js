/**
 * Video scene: a short clip in a 9:16 card, between the letter and the finale.
 * Birthday: the configured VIDEO_URL (default /video/birthday-wish.mp4), dressed with bunting and
 * balloons. Christmas: /video/christmas-wish.mp4 in a plain gold-edged card with no decorations, on the
 * film's burgundy; the card only rises in and, at the end, settles back while the finale fades in over
 * it (no bunch, confetti or chimes in the timeline below).
 *
 * Timeline (ms from scene start): card lifts in (1600) while a balloon bunch sways above it and the
 * music fades out (1200); 900 confetti drizzle; 1250 the bunch flies away with a chime and a burst;
 * 1600 "Getting your surprise ready…" if the clip hasn't started; 6000 give up if it never starts.
 * "Skip" shows at once in preview and after 2000 for recipients. Ends 400ms after the clip ends,
 * then the card floats away, the music fades back in (1800) and the finale follows (~1450).
 *
 * Playback: with sound first; if the browser refuses, muted with a "Tap for sound" pill; if that is
 * refused too, a "Tap to play" veil. A stall of 5s, an error, or 24s on screen also close the scene.
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { icon } from '../../core/ui.js';
import { videoUrl } from './index.js';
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
  if (cachedVideo && cachedSrc === src) return cachedVideo;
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
videoUrl().then((src) => { primeSrc = src || ''; });
document.addEventListener('click', primeOnTap, true);
document.addEventListener('touchend', primeOnTap, true);

export default {
  id: 'video',
  backdrop: 'night',
  chrome: 'dark',

  preload() {
    videoUrl().then((src) => { if (src) videoElement(src).load(); }).catch(() => {});
  },

  async play(stage, ctx) {
    const { t, audio, fx, signal } = ctx;
    const src = await videoUrl();
    if (!src || signal.aborted) return;
    const reduced = prefersReducedMotion();
    const plain = ctx.gift.occasion === 'christmas';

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
    const card = h('div', { class: 'vid-card', attrs: { role: 'group' } }, clip);
    const wrap = h('div', { class: ['vid-wrap', plain && 'vid-wrap--plain'] }, card, skipBtn);
    let bunch = null;
    if (!plain) {
      card.prepend(fromHTML(buntingSvg()));
      card.append(
        h('span', { class: 'vid-balloon vid-balloon--l', attrs: { 'aria-hidden': 'true' } }, fromHTML(balloonSvg('#ff8fb1'))),
        h('span', { class: 'vid-balloon vid-balloon--r', attrs: { 'aria-hidden': 'true' } }, fromHTML(balloonSvg('#39d0c4'))));
      bunch = h('div', { class: 'vid-bunch', attrs: { 'aria-hidden': 'true' } }, fromHTML(bunchSvg()));
      wrap.prepend(bunch);
    }
    stage.appendChild(wrap);

    const render = () => {
      card.setAttribute('aria-label', t('video.aria'));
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
    let resolveDone;
    const done = new Promise((r) => { resolveDone = r; });
    // Torn down (Back, replay): settle at once; the player sees the abort and stops.
    signal.addEventListener('abort', () => resolveDone(), { once: true });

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

    async function start() {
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
      if (!plain) audio.sfx('chime');
      if (plain) {
        // Christmas: the card settles back a little and dims; the finale then fades in over it (the
        // player cross-fades Christmas scenes), so there is never an empty frame in between, and the
        // finale's title is not drawn over a full-strength clip (a cluttered double exposure on phones).
        await animate(card, [
          { transform: 'none', opacity: 1 },
          { transform: 'scale(0.965)', opacity: 0.3 },
        ], { duration: 500, easing: 'ease-in-out' });
      } else if (reduced) {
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
      setTimeout(() => resolveDone(), plain ? 100 : reduced ? 600 : T.toFinale);
    }

    /* ---------------------------------------------------------------- entry */
    if (plain) {
      animate(card, [
        { opacity: 0, transform: 'translateY(22px) scale(0.97)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ], { duration: 900 });
    } else if (reduced) {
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

    later(ctx.preview ? 0 : T.skipRecipient, () => skipBtn.classList.add('is-in'));
    later(T.waitVeil, () => { if (!playing && !blocked) wait.hidden = false; });
    later(T.startTimeout, () => { if (!playing && !blocked) close('timeout'); });

    start();
    await done;
  },
};
