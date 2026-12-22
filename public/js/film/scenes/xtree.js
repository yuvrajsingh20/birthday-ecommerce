/**
 * Scene "xtree": the Christmas opening, following the approved lighting sequence.
 *
 *   1. A dark evergreen stands in the snow. The golden star rests on its peak.
 *   2. On a tap, or after a short pause, the star pulses and sparkles.
 *   3. It detaches from the peak and rises toward the upper right on a gentle curve,
 *      leaving a restrained golden trail.
 *   4. The lit tree is revealed over the unlit tree from top to bottom, through a
 *      feathered mask, so the lights come on section by section.
 *   5. The fully lit tree holds briefly, then the scene ends and the greeting follows.
 *
 * The star starts only once. Reduced motion keeps the same order with shorter movement.
 * gift.lit shows the finished lit tree and stays there (used by an already-lit hero).
 */
import { h, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/xtree.js';

register(strings);

export const TREES = {
  classic: { shades: ['#0c3d36', '#125248', '#176557', '#1c7665', '#268a74'], trunk: ['#6b4634', '#3d241c'] },
  snow: { shades: ['#52778a', '#6d93a5', '#8aafc0', '#abc8d5', '#d5e6ee'], trunk: ['#8a6a5c', '#54392f'] },
  rose: { shades: ['#6d2348', '#8a315c', '#a6406f', '#c25584', '#dc739d'], trunk: ['#7a4b5a', '#4a2638'] },
};
export const LIGHTS = {
  warm: ['#ffb347', '#ffc869', '#ff9f3f'],
  multi: ['#ff5d6c', '#ffc94f', '#4fd08a', '#59b7ff', '#ff8fd0'],
  berry: ['#ff5565', '#ffd37a', '#ff5565', '#fff0cf'],
};

const ART_W = 2400;
const ART_H = 1240;
const STAR_SIZE = 176;
const STAR_SRC = '/img/christmas/tree/wide/star.webp';
const baseSrc = (look) => `/img/christmas/tree/wide/${look}/base.webp`;
const litSrc = (look) => `/img/christmas/tree/wide/${look}/lit.webp`;

/** Star path in artwork pixels: peak, then a curve up and to the right. */
const FLIGHT = [
  { at: 0, x: 1214, y: 356, scale: 1 },
  { at: 700, x: 1215, y: 350, scale: 1.06 },
  { at: 1250, x: 1218, y: 318, scale: 1 },
  { at: 2000, x: 1250, y: 238, scale: 0.82 },
  { at: 2700, x: 1396, y: 203, scale: 0.72 },
];

const AUTO_START = 2200;
const PULSE_END = 700;
const LIGHTING_AT = 2700;
const END_AT = 7000;
const HOLD = 1300;

function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, reject);
  });
}

function decodeImage(img) {
  if (img.decode) return img.decode().catch(() => {});
  if (img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
}

function clamp01(t) {
  return Math.min(1, Math.max(0, t));
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

function catmull(points, t) {
  if (t <= points[0][0]) return points[0].slice(1);
  const last = points[points.length - 1];
  if (t >= last[0]) return last.slice(1);
  let k = 0;
  while (k < points.length - 2 && points[k + 1][0] <= t) k += 1;
  const p0 = points[Math.max(k - 1, 0)];
  const p1 = points[k];
  const p2 = points[k + 1];
  const p3 = points[Math.min(k + 2, points.length - 1)];
  const u = (t - p1[0]) / (p2[0] - p1[0]);
  const out = [];
  for (let c = 1; c < p1.length; c += 1) {
    out.push(0.5 * (
      2 * p1[c]
      + (-p0[c] + p2[c]) * u
      + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u
      + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u * u * u
    ));
  }
  return out;
}

function starAt(ms) {
  const pathT = easeInOutCubic(ms / LIGHTING_AT) * LIGHTING_AT;
  return catmull(FLIGHT.map((p) => [p.at, p.x, p.y, p.scale]), Math.min(pathT, LIGHTING_AT));
}

/** Map artwork coordinates onto the cover-fitted picture. */
function coverBox(width, height) {
  const scale = Math.max(width / ART_W, height / ART_H);
  return {
    scale,
    dx: (width - ART_W * scale) / 2,
    dy: (height - ART_H * scale) / 2,
  };
}

export default {
  id: 'xtree',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift) {
    const look = TREES[gift?.tree] ? gift.tree : 'classic';
    for (const src of [baseSrc(look), litSrc(look), STAR_SRC]) {
      const img = new Image();
      img.src = src;
    }
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const look = TREES[ctx.gift.tree] ? ctx.gift.tree : 'classic';
    const lit = Boolean(ctx.gift.lit);
    const speed = reduced ? 0.45 : 1;

    const base = h('img', {
      class: 'xt-frame xt-base is-on',
      attrs: { src: baseSrc(look), alt: '', draggable: 'false', decoding: 'async', 'aria-hidden': 'true', width: String(ART_W), height: String(ART_H) },
    });
    const litLayer = h('img', {
      class: ['xt-frame', 'xt-lit', lit && 'is-on'],
      attrs: { src: litSrc(look), alt: '', draggable: 'false', decoding: 'async', 'aria-hidden': 'true', width: String(ART_W), height: String(ART_H) },
    });
    const picture = h('div', {
      class: ['xt-picture', `is-${look}`],
      attrs: { role: 'img', 'aria-label': ctx.t('xtree.art') },
    }, h('div', { class: 'xt-art' }, base, litLayer));

    const star = h('button', {
      class: 'xt-star',
      type: 'button',
      attrs: { 'aria-label': ctx.t('xtree.starAria') },
    }, h('span', { class: 'xt-star__glow', attrs: { 'aria-hidden': 'true' } }), h('img', {
      class: 'xt-star__art',
      attrs: { src: STAR_SRC, alt: '', draggable: 'false', decoding: 'async' },
    }));
    const trail = h('canvas', { class: 'xt-trail', attrs: { 'aria-hidden': 'true' } });
    const hint = h('p', { class: 'xt-hint' });
    const glow = h('div', { class: 'xt-final-glow', attrs: { 'aria-hidden': 'true' } });

    stage.classList.add('xt-rise', 'xt-frames');
    if (lit) stage.append(picture);
    else stage.append(picture, trail, star, glow, hint);

    const paintCopy = () => {
      picture.setAttribute('aria-label', ctx.t(lit || stage.classList.contains('is-lit') ? 'xtree.artLit' : 'xtree.art'));
      star.setAttribute('aria-label', ctx.t('xtree.starAria'));
      hint.textContent = ctx.t('xtree.hint');
    };
    paintCopy();
    ctx.onLang(paintCopy);

    if (lit) {
      stage.classList.add('is-lit');
      litLayer.style.setProperty('--xt-reveal', '130%');
      await untilAbort(new Promise(() => {}), signal);
      return;
    }

    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return id;
    };
    let raf = 0;
    ctx.cleanup(() => {
      if (raf) cancelAnimationFrame(raf);
      for (const id of timers) clearTimeout(id);
      timers.clear();
    });

    const placeStar = (x, y, scale = 1) => {
      const box = coverBox(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight));
      const size = STAR_SIZE * box.scale * scale;
      const width = Math.max(1, stage.clientWidth);
      // Keep the star and its glow inside the screen on narrow portrait layouts.
      const margin = size * 0.42;
      const cx = Math.min(width - margin, Math.max(margin, box.dx + x * box.scale));
      const topLimit = 78 + size * 0.42;
      const cy = Math.max(topLimit, box.dy + y * box.scale);
      star.style.width = `${size.toFixed(1)}px`;
      star.style.height = `${size.toFixed(1)}px`;
      star.style.transform = `translate(${(cx - size / 2).toFixed(1)}px, ${(cy - size / 2).toFixed(1)}px)`;
      return { cx, cy, size, box };
    };

    const resizeTrail = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(stage.clientWidth * dpr));
      const hgt = Math.max(1, Math.round(stage.clientHeight * dpr));
      if (trail.width !== w || trail.height !== hgt) {
        trail.width = w;
        trail.height = hgt;
      }
      return dpr;
    };

    const drawEffects = (ms, point) => {
      const tctx = trail.getContext('2d');
      if (!tctx) return;
      const dpr = resizeTrail();
      tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      tctx.clearRect(0, 0, stage.clientWidth, stage.clientHeight);
      const box = point.box;

      if (!reduced && ms > PULSE_END && ms < LIGHTING_AT + 500) {
        tctx.save();
        tctx.globalCompositeOperation = 'lighter';
        tctx.lineCap = 'round';
        tctx.lineJoin = 'round';
        const fade = clamp01((LIGHTING_AT + 500 - ms) / 650);
        for (let i = 16; i >= 1; i -= 1) {
          const t = ms - i * 28;
          if (t < PULSE_END) continue;
          const [x, y] = starAt(t);
          const [nx, ny] = starAt(Math.min(ms, t + 28));
          tctx.globalAlpha = 0.42 * fade * (1 - i / 17);
          tctx.strokeStyle = i < 5 ? '#ffe7a0' : '#E8B85B';
          tctx.lineWidth = Math.max(1.2, (7 - i * 0.32) * box.scale);
          tctx.beginPath();
          tctx.moveTo(box.dx + x * box.scale, box.dy + y * box.scale);
          tctx.lineTo(box.dx + nx * box.scale, box.dy + ny * box.scale);
          tctx.stroke();
        }
        tctx.restore();
      }

      const pulseSparkles = ms < LIGHTING_AT;
      const finalSparkles = ms >= END_AT - 500;
      if (!reduced && (pulseSparkles || finalSparkles)) {
        const strength = finalSparkles
          ? clamp01((ms - (END_AT - 500)) / 400) * (0.75 + 0.25 * Math.sin(ms / 180))
          : ms < PULSE_END ? clamp01(ms / PULSE_END) : clamp01((LIGHTING_AT - ms) / 900 + 0.25);
        tctx.save();
        tctx.globalCompositeOperation = 'lighter';
        const count = finalSparkles ? 12 : 10;
        for (let i = 0; i < count; i += 1) {
          const spin = ms / 520 + i * 0.63;
          const spread = finalSparkles ? 70 + (i % 4) * 28 : 16 + (i % 4) * 9;
          const originX = finalSparkles ? box.dx + 1210 * box.scale : point.cx;
          const originY = finalSparkles ? box.dy + 560 * box.scale : point.cy;
          const px = originX + Math.cos(spin + i) * spread * box.scale * (finalSparkles ? 2.4 : 1);
          const py = originY + Math.sin(spin * 1.2 + i * 1.4) * spread * box.scale * (finalSparkles ? 2.8 : 0.85);
          tctx.globalAlpha = 0.5 * strength * (0.4 + 0.6 * Math.abs(Math.sin(ms / 110 + i)));
          tctx.fillStyle = i % 3 === 0 ? '#fff4c8' : '#ffd56a';
          tctx.beginPath();
          tctx.arc(px, py, (1 + (i % 3) * 0.45) * Math.max(0.7, box.scale), 0, Math.PI * 2);
          tctx.fill();
        }
        tctx.restore();
      }
    };

    let started = false;
    let musicStarted = false;
    let resolveStart;
    const startGate = new Promise((resolve) => { resolveStart = resolve; });

    const layoutIdle = () => {
      if (!started) placeStar(FLIGHT[0].x, FLIGHT[0].y, 1);
    };
    layoutIdle();
    const ro = new ResizeObserver(layoutIdle);
    ro.observe(stage);
    ctx.cleanup(() => ro.disconnect());

    const begin = ({ gesture = false } = {}) => {
      if (started || signal.aborted) return;
      started = true;
      if (gesture) {
        try { ctx.audio.unlock(); } catch { /* sound can stay locked */ }
      }
      star.disabled = true;
      stage.classList.add('is-started');
      resolveStart();
    };

    ctx.listen(star, 'click', (e) => {
      e.stopPropagation();
      begin({ gesture: true });
    });
    ctx.listen(stage, 'click', (e) => {
      if (e.target instanceof Element && e.target.closest('.film-cta, .film-chrome')) return;
      begin({ gesture: true });
    });
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]') && e.target !== star) return;
      e.preventDefault();
      begin({ gesture: true });
    });
    later(() => begin(), reduced ? 700 : AUTO_START);

    await untilAbort(Promise.all([startGate, decodeImage(base), decodeImage(litLayer), decodeImage(star.querySelector('img'))]), signal);
    if (signal.aborted) throw abortError();

    stage.classList.add('is-pulsing');
    const startedAt = performance.now();

    await untilAbort(new Promise((resolve) => {
      const tick = (now) => {
        const ms = (now - startedAt) / speed;
        const [x, y, scale] = starAt(ms);
        const point = placeStar(x, y, scale);

        if (ms >= LIGHTING_AT && !musicStarted) {
          musicStarted = true;
          stage.classList.add('is-lighting');
          try {
            if (ctx.audio.isUnlocked()) ctx.audio.playMusic('carol', { fade: 0.85, then: 'theme', level: 1 });
          } catch { /* music is optional */ }
        }

        if (ms >= LIGHTING_AT) {
          const progress = easeInOutCubic((ms - LIGHTING_AT) / (END_AT - LIGHTING_AT));
          // The feather is 14% tall, so run past the bottom to reveal the lowest branches fully.
          litLayer.style.setProperty('--xt-reveal', `${(-14 + progress * 128).toFixed(2)}%`);
          litLayer.classList.add('is-on');
          // The lit plate carries its own star in the upper right. Keep the moving star until
          // that part of the lit plate is fully revealed, so the star never fades out early.
          if (progress > 0.42) star.classList.add('is-handed-over');
        }

        drawEffects(ms, point);
        stage.dataset.time = String(Math.round(ms));

        if (ms >= END_AT + HOLD) {
          raf = 0;
          resolve();
          return;
        }
        if (ms >= END_AT) {
          stage.classList.add('is-lit');
          litLayer.style.setProperty('--xt-reveal', '130%');
          paintCopy();
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }), signal);

    const tctx = trail.getContext('2d');
    if (tctx) tctx.clearRect(0, 0, trail.width, trail.height);
  },
};
