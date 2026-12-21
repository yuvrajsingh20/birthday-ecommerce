/**
 * Scene "xtree": the Christmas opening, following the approved lighting sequence.
 *
 *   1. A dark evergreen stands in the snow under a purple night sky, with the golden star on its tip.
 *   2. The star detaches and rises toward the upper right, trailing gold.
 *   3. The tree lights section by section, from the top to the bottom.
 *   4. The fully lit tree glows, then the film continues to the Merry Christmas greeting.
 *
 * The twelve frames are crops of the approved storyboard.
 * The sequence is drawn on a canvas from those frames and from separate star layers,
 * so the star moves continuously along its path and the lights brighten gradually.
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
// Full-screen frames, prepared ahead of time from the storyboard crops.
const frameSrc = (i, look = 'classic') => `/img/christmas/tree/wide/${look}/frame-${String(i + 1).padStart(2, '0')}.jpg`;
const layerSrc = (name) => `/img/christmas/tree/wide/layers/${name}.webp`;

/** When each frame appears, in milliseconds after the sequence starts. */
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

// Centres and relative sizes of the flying star in keyframes 1 to 5.
const FLIGHT = [
  { frame: 1, at: 0, x: 1214, y: 356, scale: 1 },
  { frame: 2, at: 700, x: 1215, y: 360, scale: 1 },
  { frame: 3, at: 1400, x: 1220, y: 316, scale: 0.98 },
  { frame: 4, at: 2100, x: 1243, y: 228, scale: 0.96 },
  { frame: 5, at: 2900, x: 1362, y: 206, scale: 0.70 },
];

// Centres of the upper-right star while the tree lights.
const UPPER = {
  5: [1374.7, 199.4],
  6: [1375.1, 201.5],
  7: [1375.2, 200.5],
  8: [1381.2, 201.5],
  9: [1393.4, 202.4],
  10: [1403.4, 202.4],
  11: [1404.9, 202.5],
  12: [1410.2, 203.4],
};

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

function frameIndexAt(ms) {
  let index = 0;
  for (const [i, at] of TIMELINE) {
    if (ms >= at) index = i;
  }
  return index;
}

function smooth(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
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

function loadLayers(look) {
  const names = {};
  for (let i = 1; i <= FRAME_COUNT; i += 1) {
    names[`key${i}`] = layerSrc(`${look}-key-${String(i).padStart(2, '0')}`);
  }
  for (let i = 1; i <= 5; i += 1) {
    names[`bg${i}`] = layerSrc(`${look}-bg-${String(i).padStart(2, '0')}`);
    names[`light${i}`] = layerSrc(`light-${String(i).padStart(2, '0')}`);
  }
  for (let i = 5; i <= 12; i += 1) {
    names[`lightbg${i}`] = layerSrc(`${look}-lightbg-${String(i).padStart(2, '0')}`);
    names[`upper${i}`] = layerSrc(`upper-${String(i).padStart(2, '0')}`);
  }
  const entries = Object.entries(names);
  return Promise.all(entries.map(([, src]) => loadImage(src))).then((images) => {
    const layers = {};
    let complete = true;
    entries.forEach(([name], i) => {
      if (images[i]) layers[name] = images[i];
      else complete = false;
    });
    return complete ? layers : null;
  });
}

function createRenderer(canvas, layers) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const flightPoints = FLIGHT.map((p) => [p.at, p.x, p.y, p.scale]);
  const upperPoints = Object.entries(UPPER).map(([frame, [x, y]]) => [TIMELINE[Number(frame) - 1][1], x, y]);

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };

  // Map the 2400x1240 artwork onto the canvas the same way object-fit: cover does.
  const place = () => {
    const scale = Math.max(canvas.width / ART_W, canvas.height / ART_H);
    const ox = (canvas.width - ART_W * scale) / 2;
    const oy = (canvas.height - ART_H * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
  };

  const drawFull = (img, alpha = 1) => {
    if (alpha <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(img, 0, 0, ART_W, ART_H);
    ctx.globalAlpha = 1;
  };

  const drawLight = (img, alpha, dx = 0, dy = 0, scale = 1, cx = 0, cy = 0) => {
    if (alpha <= 0.001) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(cx + dx, cy + dy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    ctx.drawImage(img, 0, 0, ART_W, ART_H);
    ctx.restore();
  };

  const drawFlight = (ms) => {
    const [x, y, scale] = catmull(flightPoints, ms);
    let k = 0;
    while (k < FLIGHT.length - 2 && FLIGHT[k + 1].at <= ms) k += 1;
    const a = FLIGHT[k];
    const b = FLIGHT[k + 1];
    const blend = smooth((ms - a.at) / (b.at - a.at));

    const put = (point, alpha) => {
      drawLight(
        layers[`light${point.frame}`],
        alpha,
        x - point.x,
        y - point.y,
        scale / point.scale,
        point.x,
        point.y,
      );
    };

    if (ms <= 700) {
      // The star stays on the tip while its sparkles gather, so the two approved frames can blend.
      drawFull(layers.key1);
      drawFull(layers.key2, blend);
      return;
    }

    drawFull(layers[`bg${a.frame}`]);
    drawFull(layers[`bg${b.frame}`], blend);

    // Move both neighbouring star layers onto the current star position, so the star
    // stays single while its appearance changes from one approved frame to the next.
    put(a, 1 - blend);
    put(b, blend);
  };

  const drawLighting = (ms) => {
    let k = 4;
    while (k < TIMELINE.length - 2 && TIMELINE[k + 1][1] <= ms) k += 1;
    const ia = TIMELINE[k][0] + 1;
    const ib = TIMELINE[k + 1][0] + 1;
    const ta = TIMELINE[k][1];
    const tb = TIMELINE[k + 1][1];
    const blend = smooth((ms - ta) / (tb - ta));
    const [x, y] = catmull(upperPoints, ms);

    drawFull(layers[`lightbg${ia}`]);
    drawFull(layers[`lightbg${ib}`], blend);
    drawLight(layers[`upper${ia}`], 1 - blend, x - UPPER[ia][0], y - UPPER[ia][1]);
    drawLight(layers[`upper${ib}`], blend, x - UPPER[ib][0], y - UPPER[ib][1]);
  };

  const draw = (ms) => {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    place();
    if (ms <= 0) drawFull(layers.key1);
    else if (ms < LIGHTING_AT) drawFlight(ms);
    else if (ms < END_AT) drawLighting(ms);
    else drawFull(layers.key12);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  return { draw };
}

export default {
  id: 'xtree',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift) {
    const look = TREES[gift?.tree] ? gift.tree : 'classic';
    const img = new Image();
    img.src = frameSrc(0, look);
    const last = new Image();
    last.src = frameSrc(FRAME_COUNT - 1, look);
    if (gift?.lit) return;
    for (const name of [`${look}-key-01`, `${look}-bg-04`, 'light-04']) {
      const layer = new Image();
      layer.src = layerSrc(name);
    }
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const look = TREES[ctx.gift.tree] ? ctx.gift.tree : 'classic';
    const bare = () => stage.closest('.film')?.dataset.bare === '1';
    const lit = Boolean(ctx.gift.lit);

    const makeLayer = (className, i) => h('img', {
      class: [className, (i === 0 && !lit) || (lit && i === FRAME_COUNT - 1) ? 'is-on' : ''],
      attrs: {
        'aria-hidden': 'true',
        src: frameSrc(i, look),
        alt: '',
        draggable: 'false',
        decoding: 'async',
        width: '2400',
        height: '1240',
      },
    });
    const poster = makeLayer('xt-frame xt-poster', lit ? FRAME_COUNT - 1 : 0);
    const canvas = h('canvas', {
      class: 'xt-frame xt-canvas',
      attrs: { 'aria-hidden': 'true', width: String(ART_W), height: String(ART_H) },
    });

    // The still frames are only used if the canvas layers cannot load.
    const fallbackFrames = lit ? [] : Array.from({ length: FRAME_COUNT }, (_, i) => makeLayer('xt-frame xt-fallback', i));
    for (const frame of fallbackFrames) frame.removeAttribute('src');
    const finalFrame = lit ? poster : makeLayer('xt-frame xt-final', FRAME_COUNT - 1);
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
    const layersReady = loadLayers(look);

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
    const loaded = await untilAbort(layersReady, signal);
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

    const renderer = loaded ? createRenderer(canvas, loaded) : null;
    if (renderer) {
      stage.classList.add('is-canvas');
      canvas.classList.add('is-on');
      poster.classList.remove('is-on');
      const startedAt = performance.now();
      const duration = END_AT + HOLD;
      renderer.draw(0);

      await untilAbort(new Promise((resolve) => {
        const tick = (now) => {
          const ms = (now - startedAt) / scale;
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

      startMusic();
      renderer.draw(END_AT);
      finalFrame.classList.add('is-on');
      stage.dataset.frame = String(FRAME_COUNT);
      stage.classList.add('is-lit');
      try { ctx.audio.sfx('light'); } catch { /* optional */ }
      if (bare()) {
        await ctx.continueButton({ label: () => ctx.t('xtree.next') });
      }
      return;
    }

    // Fallback: show the approved frames one after another.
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
    showStill(FRAME_COUNT - 1);
    stage.classList.add('is-lit');
    try { ctx.audio.sfx('light'); } catch { /* optional */ }
    await ctx.sleep(reduced ? 500 : HOLD);

    if (bare()) {
      // The landing-page hero keeps the finished tree. Continue opens the rest of the film.
      await ctx.continueButton({ label: () => ctx.t('xtree.next') });
    }
  },
};
