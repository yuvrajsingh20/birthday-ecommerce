/**
 * Scene "xtree": the Christmas opening, following the approved lighting sequence.
 *
 *   1. A dark evergreen stands in the snow under a purple night sky, with the golden star on its tip.
 *   2. The star detaches and rises toward the upper right, trailing gold.
 *   3. The tree lights section by section, from the top to the bottom.
 *   4. The fully lit tree glows, then the film continues to the Merry Christmas greeting.
 *
 * Two plates per tree (the dark opening and the fully lit tree, sharing one sky) plus a small star
 * sprite. The star flies on a continuous path; the lights come on under a top-to-bottom mask.
 * The sequence starts by itself. A tap on the star starts it at once.
 * On the /christmas landing hero, the finished tree stays on screen. The already-lit hero
 * (gift.lit) shows the finished tree immediately.
 * Reduced motion: the same sequence plays faster.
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

const FRAME_COUNT = 12;
const ART_W = 2400;
const ART_H = 1240;
const STAR_SIZE = 176;
const STAR_SRC = '/img/christmas/tree/wide/star.webp';
const frameSrc = (i, look = 'classic') => `/img/christmas/tree/wide/${look}/frame-${String(i + 1).padStart(2, '0')}.jpg`;
const baseSrc = (look) => `/img/christmas/tree/wide/${look}/base.webp`;
const litSrc = (look) => `/img/christmas/tree/wide/${look}/lit.webp`;

/** When each beat appears, in milliseconds after the sequence starts. */
const TIMELINE = [
  [0, 0],
  [1, 700],
  [2, 1400],
  [3, 2100],
  [4, 2900],
  [5, 3500],
  [6, 4100],
  [7, 4700],
  [8, 5300],
  [9, 5900],
  [10, 6500],
  [11, 7200],
];

const LIGHTING_AT = 2900;
const END_AT = 7200;
const HOLD = 1400;

// Centres and relative sizes of the flying star. The last flight point lands on the lit-tree star.
const FLIGHT = [
  { at: 0, x: 1214, y: 356, scale: 1 },
  { at: 700, x: 1215, y: 360, scale: 1 },
  { at: 1400, x: 1220, y: 316, scale: 0.98 },
  { at: 2100, x: 1243, y: 228, scale: 0.96 },
  { at: 2900, x: 1410, y: 203, scale: 0.72 },
];

const UPPER = [
  { at: 2900, x: 1410, y: 203, scale: 0.72 },
  { at: 4700, x: 1388, y: 202, scale: 0.72 },
  { at: 7200, x: 1410, y: 203, scale: 0.72 },
];

function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, reject);
  });
}

function decodeFrame(img) {
  if (img.decode) return img.decode().catch(() => {});
  if (img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
}

function loadImage(src) {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  return decodeFrame(img).then(() => (img.naturalWidth > 0 ? img : null));
}

async function loadBitmap(src) {
  const img = await loadImage(src);
  if (!img) return null;
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(img); } catch { /* draw the image element */ }
  }
  return img;
}

function frameIndexAt(ms) {
  let index = 0;
  for (const [i, at] of TIMELINE) {
    if (ms >= at) index = i;
  }
  return index;
}

function clamp01(t) {
  return Math.min(1, Math.max(0, t));
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

function easeOutQuad(t) {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x);
}

/** Catmull-Rom interpolation through points of [time, ...values]. */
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
  if (ms <= LIGHTING_AT) {
    const pathT = easeInOutCubic(ms / LIGHTING_AT) * LIGHTING_AT;
    return catmull(FLIGHT.map((p) => [p.at, p.x, p.y, p.scale]), pathT);
  }
  const pathT = LIGHTING_AT + easeOutQuad((ms - LIGHTING_AT) / (END_AT - LIGHTING_AT)) * (END_AT - LIGHTING_AT);
  return catmull(UPPER.map((p) => [p.at, p.x, p.y, p.scale]), pathT);
}

function createRenderer(canvas, assets) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const maskCanvas = document.createElement('canvas');
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return null;

  const resize = () => {
    const cssW = Math.max(1, canvas.clientWidth);
    const cssH = Math.max(1, canvas.clientHeight);
    const rawDpr = window.devicePixelRatio || 1;
    const targetDpr = Math.min(rawDpr, 3);
    const maxPixels = 1920 * 1080 * 1.5;
    let scale = targetDpr;
    if (cssW * cssH * scale * scale > maxPixels) {
      scale = Math.sqrt(maxPixels / (cssW * cssH));
    }
    const w = Math.max(1, Math.round(cssW * scale));
    const h = Math.max(1, Math.round(cssH * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (maskCanvas.width !== w || maskCanvas.height !== h) {
      maskCanvas.width = w;
      maskCanvas.height = h;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    maskCtx.imageSmoothingEnabled = true;
    maskCtx.imageSmoothingQuality = 'high';
  };

  const cover = () => {
    const scale = Math.max(canvas.width / ART_W, canvas.height / ART_H);
    const dw = ART_W * scale;
    const dh = ART_H * scale;
    return { scale, dx: (canvas.width - dw) / 2, dy: (canvas.height - dh) / 2, dw, dh };
  };

  const drawCover = (target, img, box) => {
    target.drawImage(img, box.dx, box.dy, box.dw, box.dh);
  };

  const drawStar = (box, ms, alpha = 1) => {
    if (!assets.star || alpha <= 0.01) return;
    const [x, y, starScale] = starAt(ms);
    const size = STAR_SIZE * box.scale * starScale;
    const sx = box.dx + x * box.scale - size / 2;
    const sy = box.dy + y * box.scale - size / 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(assets.star, sx, sy, size, size);
    ctx.restore();
  };

  const drawSparkles = (box, ms) => {
    if (ms <= 80 || ms >= 1700) return;
    const [x, y] = starAt(ms);
    const cx = box.dx + x * box.scale;
    const cy = box.dy + y * box.scale;
    const gather = ms < 700 ? ms / 700 : 1 - (ms - 700) / 1000;
    const strength = clamp01(gather);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i += 1) {
      const spin = ms / 420 + i * 0.7;
      const radius = (18 + (i % 5) * 11) * box.scale * (0.55 + 0.45 * strength);
      const px = cx + Math.cos(spin + i) * radius;
      const py = cy + Math.sin(spin * 1.15 + i * 1.3) * radius * 0.82;
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(ms / 90 + i));
      ctx.globalAlpha = 0.55 * strength * twinkle;
      ctx.fillStyle = i % 3 === 0 ? '#fff4c8' : '#ffd56a';
      ctx.beginPath();
      ctx.arc(px, py, (1.1 + (i % 3) * 0.5) * box.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const drawTrail = (box, ms) => {
    if (ms < 700 || ms > LIGHTING_AT + 280) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const fade = clamp01((LIGHTING_AT + 280 - ms) / 500);
    for (let i = 14; i >= 1; i -= 1) {
      const t = ms - i * 32;
      if (t < 640) continue;
      const [x, y] = starAt(t);
      const [nx, ny] = starAt(Math.min(ms, t + 32));
      ctx.globalAlpha = 0.55 * fade * (1 - i / 15);
      ctx.strokeStyle = i < 5 ? '#ffe7a0' : '#ffbf4a';
      ctx.lineWidth = (10 - i * 0.45) * box.scale;
      ctx.beginPath();
      ctx.moveTo(box.dx + x * box.scale, box.dy + y * box.scale);
      ctx.lineTo(box.dx + nx * box.scale, box.dy + ny * box.scale);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawTwinkles = (box, revealY, bandHeight) => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lights = [
      [1208, 318], [1148, 392], [1274, 404], [1096, 478], [1318, 492],
      [1048, 568], [1356, 582], [1122, 654], [1290, 668], [1204, 742],
    ];
    for (let i = 0; i < lights.length; i += 1) {
      const ly = box.dy + lights[i][1] * box.scale;
      const dist = Math.abs(ly - revealY);
      if (dist > bandHeight) continue;
      const pulse = 1 - dist / bandHeight;
      ctx.globalAlpha = 0.22 * pulse;
      const glow = ctx.createRadialGradient(
        box.dx + lights[i][0] * box.scale, ly, 0,
        box.dx + lights[i][0] * box.scale, ly, 16 * box.scale,
      );
      glow.addColorStop(0, 'rgba(255, 214, 120, 0.9)');
      glow.addColorStop(1, 'rgba(255, 180, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(box.dx + lights[i][0] * box.scale, ly, 16 * box.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const revealLit = (box, progress) => {
    if (!assets.lit || progress <= 0) return 0;
    if (progress >= 1) {
      drawCover(ctx, assets.lit, box);
      return box.dy + box.dh;
    }
    const bandHeight = box.dh * 0.22;
    const revealY = box.dy + progress * (box.dh + bandHeight);
    maskCtx.setTransform(1, 0, 0, 1, 0, 0);
    maskCtx.globalCompositeOperation = 'source-over';
    maskCtx.globalAlpha = 1;
    maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    drawCover(maskCtx, assets.lit, box);
    maskCtx.globalCompositeOperation = 'destination-in';
    const grad = maskCtx.createLinearGradient(0, revealY - bandHeight, 0, revealY);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    maskCtx.fillStyle = grad;
    maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    ctx.drawImage(maskCanvas, 0, 0);
    return revealY;
  };

  const draw = (ms) => {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const box = cover();
    if (!assets.base) return;

    if (ms >= END_AT && assets.lit) {
      drawCover(ctx, assets.lit, box);
      return;
    }

    drawCover(ctx, assets.base, box);

    let revealY = 0;
    let bandHeight = box.dh * 0.22;
    if (ms >= LIGHTING_AT && assets.lit) {
      const progress = clamp01((ms - LIGHTING_AT) / (END_AT - LIGHTING_AT));
      revealY = revealLit(box, progress);
      if (progress > 0 && progress < 1) drawTwinkles(box, revealY, bandHeight);
    }

    const starCovered = assets.lit && ms >= LIGHTING_AT && revealY > box.dy + 280 * box.scale;
    if (!starCovered) {
      drawTrail(box, ms);
      drawStar(box, Math.min(ms, END_AT));
      drawSparkles(box, ms);
    }
  };

  return { draw };
}

export default {
  id: 'xtree',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift) {
    const look = TREES[gift?.tree] ? gift.tree : 'classic';
    for (const src of [baseSrc(look), litSrc(look), STAR_SRC, gift?.lit ? litSrc(look) : frameSrc(0, look)]) {
      const img = new Image();
      img.src = src;
    }
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const look = TREES[ctx.gift.tree] ? ctx.gift.tree : 'classic';
    const bare = () => stage.closest('.film')?.dataset.bare === '1';
    const lit = Boolean(ctx.gift.lit);

    const makeLayer = (className, src, on) => h('img', {
      class: [className, on ? 'is-on' : ''],
      attrs: {
        'aria-hidden': 'true',
        src,
        alt: '',
        draggable: 'false',
        decoding: 'async',
        width: '2400',
        height: '1240',
      },
    });
    const poster = makeLayer('xt-frame xt-poster', lit ? litSrc(look) : frameSrc(0, look), true);
    const canvas = h('canvas', {
      class: 'xt-frame xt-canvas',
      attrs: { 'aria-hidden': 'true', width: String(ART_W), height: String(ART_H) },
    });

    const fallbackFrames = lit ? [] : Array.from({ length: FRAME_COUNT }, (_, i) => makeLayer('xt-frame xt-fallback', '', false));
    for (const frame of fallbackFrames) frame.removeAttribute('src');
    const finalFrame = lit ? poster : makeLayer('xt-frame xt-final', litSrc(look), false);
    const layers = lit ? [poster] : [poster, ...fallbackFrames, canvas, finalFrame];
    const art = h('div', { class: 'xt-art' }, ...layers);
    const picture = h('div', {
      class: ['xt-picture', `is-${look}`],
      attrs: { role: 'img', 'aria-label': ctx.t('xtree.art') },
    }, art);
    const star = h('button', {
      class: 'xt-star xt-star--hit',
      type: 'button',
      attrs: { 'aria-label': ctx.t('xtree.starAria') },
    });
    stage.classList.add('xt-rise', 'xt-frames');
    stage.append(picture, star);
    ctx.onLang(() => {
      picture.setAttribute('aria-label', ctx.t('xtree.art'));
      star.setAttribute('aria-label', ctx.t('xtree.starAria'));
    });

    let raf = 0;
    ctx.cleanup(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    });

    if (lit) {
      star.disabled = true;
      stage.dataset.frame = String(FRAME_COUNT);
      stage.classList.add('is-lit');
      await untilAbort(new Promise(() => {}), signal);
      return;
    }

    const posterReady = decodeFrame(poster);
    const assets = { base: null, lit: null, star: null };
    const baseReady = loadBitmap(baseSrc(look)).then((img) => { assets.base = img; return img; });
    const starReady = loadBitmap(STAR_SRC).then((img) => { assets.star = img; return img; });
    const litReady = loadBitmap(litSrc(look)).then((img) => { assets.lit = img; return img; });
    let preview = null;
    let idleRaf = 0;
    const paintIdle = () => {
      if (!assets.base || begun) { idleRaf = 0; return; }
      if (!preview) preview = createRenderer(canvas, assets);
      if (!preview) { idleRaf = 0; return; }
      preview.draw(0);
      if (canvas.clientWidth > 8 && canvas.clientHeight > 8) {
        stage.classList.add('is-canvas');
        canvas.classList.add('is-on');
        poster.classList.remove('is-on');
      }
      idleRaf = requestAnimationFrame(paintIdle);
    };
    ctx.cleanup(() => {
      if (idleRaf) cancelAnimationFrame(idleRaf);
      idleRaf = 0;
    });
    baseReady.then(() => { if (!idleRaf && !begun) paintIdle(); });
    starReady.then(() => { if (!idleRaf && !begun) paintIdle(); });

    let startResolve;
    const started = new Promise((r) => { startResolve = r; });
    let begun = false;
    const begin = () => {
      if (begun) return;
      begun = true;
      try { ctx.audio.unlock(); } catch { /* sound can stay locked until a gesture */ }
      startResolve();
    };
    ctx.listen(star, 'click', begin);
    const autoTimer = setTimeout(begin, reduced ? 300 : 1100);
    ctx.cleanup(() => clearTimeout(autoTimer));

    await untilAbort(Promise.all([started, posterReady]), signal);

    const base = await untilAbort(baseReady, signal);
    await untilAbort(starReady, signal);
    star.disabled = true;
    stage.classList.add('is-rising');

    if (!reduced) {
      try { ctx.audio.sfx('whoosh', { duration: 1.2 }); } catch { /* optional */ }
    }

    const scale = reduced ? 0.45 : 1;
    const timers = [];
    ctx.cleanup(() => timers.forEach(clearTimeout));
    let musicStarted = false;
    const startMusic = () => {
      if (musicStarted) return;
      musicStarted = true;
      stage.classList.add('is-lighting');
      try {
        if (ctx.audio.isUnlocked()) ctx.audio.playMusic('carol', { fade: 0.85, then: 'theme', level: 1 });
      } catch { /* music is optional */ }
    };

    const showStill = (index) => {
      fallbackFrames.forEach((frame, i) => frame.classList.toggle('is-on', i === index || i === index - 1));
      if (index > 0) poster.classList.remove('is-on');
      stage.dataset.frame = String(index + 1);
    };

    if (idleRaf) cancelAnimationFrame(idleRaf);
    idleRaf = 0;
    const renderer = base ? createRenderer(canvas, assets) : null;
    if (renderer) {
      stage.classList.add('is-canvas');
      canvas.classList.add('is-on');
      poster.classList.remove('is-on');
      const startedAt = performance.now();
      const duration = END_AT + HOLD;
      let paused = 0;
      let pauseAt = 0;
      renderer.draw(0);

      await untilAbort(new Promise((resolve) => {
        const tick = (now) => {
          if (!assets.lit && (now - startedAt - paused) / scale >= LIGHTING_AT) {
            if (!pauseAt) pauseAt = now;
            renderer.draw(LIGHTING_AT - 1);
            raf = requestAnimationFrame(tick);
            return;
          }
          if (pauseAt) {
            paused += now - pauseAt;
            pauseAt = 0;
          }
          const ms = (now - startedAt - paused) / scale;
          renderer.draw(Math.min(ms, END_AT));
          stage.dataset.frame = String(frameIndexAt(Math.min(ms, END_AT)) + 1);
          stage.dataset.time = String(Math.round(Math.min(ms, duration)));
          if (ms >= LIGHTING_AT) startMusic();
          if (ms >= duration) {
            raf = 0;
            resolve();
            return;
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }), signal);

      await untilAbort(litReady, signal);
      startMusic();
      renderer.draw(END_AT);
      stage.dataset.frame = String(FRAME_COUNT);
      stage.classList.add('is-lit');
      try { ctx.audio.sfx('light'); } catch { /* optional */ }
      if (bare()) {
        await ctx.continueButton({ label: () => ctx.t('xtree.next') });
      }
      return;
    }

    fallbackFrames.forEach((frame, i) => { frame.src = frameSrc(i, look); });
    const fallbackReady = Promise.all(fallbackFrames.map((frame) => decodeFrame(frame)));
    await untilAbort(fallbackReady, signal);
    for (const [index, at] of TIMELINE) {
      if (index === 0) continue;
      timers.push(setTimeout(() => {
        showStill(index);
        if (index === 4) startMusic();
      }, at * scale));
    }

    await ctx.sleep(END_AT * scale + 250);
    finalFrame.classList.add('is-on');
    showStill(FRAME_COUNT - 1);
    stage.classList.add('is-lit');
    try { ctx.audio.sfx('light'); } catch { /* optional */ }
    await ctx.sleep(reduced ? 500 : HOLD);

    if (bare()) {
      await ctx.continueButton({ label: () => ctx.t('xtree.next') });
    }
  },
};
