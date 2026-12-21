/**
 * Scene "xtree": the Christmas opening, following the approved lighting sequence.
 *
 *   1. A dark evergreen stands in the snow under a purple night sky, with the golden star on its tip.
 *   2. The star detaches and rises toward the upper right, trailing gold.
 *   3. The tree lights section by section, from the top to the bottom.
 *   4. The fully lit tree glows, then the film continues to the Merry Christmas greeting.
 *
 * The twelve frames are crops of the approved storyboard.
 * The sequence starts by itself. A tap on the star starts it at once.
 * On the /christmas landing hero, the finished tree stays on screen. The already-lit hero
 * (gift.lit) shows the finished tree immediately.
 * Reduced motion: the frames change without long crossfades.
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
const frameSrc = (i) => `/img/christmas/tree/frame-${String(i + 1).padStart(2, '0')}.jpg`;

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

function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, reject);
  });
}

function loadFrame(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Recolour the evergreen foliage for the rose and snow looks, leaving sky, snow and lights alone. */
function recolour(data, look) {
  if (look === 'classic') return;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // The foliage is teal, so green and blue are both well above red.
    const teal = g > r + 6 && b > r + 4 && b < g * 1.6 && g > 14 && r < 150;
    const darkFoliage = look === 'snow' && g > r + 2 && b >= r && b < g * 1.8 && g > 6 && r < 150;
    if (!teal && !darkFoliage) continue;
    const weight = look === 'snow'
      ? 1
      : Math.min(1, Math.max(0, Math.max(g - r, b - r) - 4) / 22);
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    let nr;
    let ng;
    let nb;
    if (look === 'rose') {
      nr = Math.min(255, lum * 1.55 + 28);
      ng = lum * 0.48 + 8;
      nb = lum * 0.82 + 22;
    } else {
      const pale = Math.min(255, lum * 1.35 + 92);
      nr = pale * 0.92;
      ng = pale * 0.98;
      nb = Math.min(255, pale * 1.05);
    }
    data[i] = r + (nr - r) * weight;
    data[i + 1] = g + (ng - g) * weight;
    data[i + 2] = b + (nb - b) * weight;
  }
}

const ART_W = 624;
const ART_H = 702;
const FRAME_H = 1240;
// Leave sky above the storyboard artwork so the star in the upper right stays clear of the top controls.
const ART_TOP = 175;

/** Match the canvas to the stage so a wide screen is filled by the same sky and snow. */
function frameSize(stage) {
  const box = stage?.getBoundingClientRect();
  const width = box?.width || window.innerWidth || ART_W;
  const height = box?.height || window.innerHeight || FRAME_H;
  const aspect = width / Math.max(1, height);
  return {
    width: Math.max(ART_W, Math.min(2400, Math.round(FRAME_H * aspect))),
    height: FRAME_H,
  };
}

function pixelAt(pixels, x, y) {
  const i = (y * ART_W + x) * 4;
  return [pixels[i], pixels[i + 1], pixels[i + 2]];
}

function smoothLine(colours, radius) {
  return colours.map((_, index) => {
    let r = 0; let g = 0; let b = 0; let n = 0;
    for (let k = Math.max(0, index - radius); k <= Math.min(colours.length - 1, index + radius); k++) {
      r += colours[k][0]; g += colours[k][1]; b += colours[k][2]; n++;
    }
    return [r / n, g / n, b / n];
  });
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Continue the storyboard sky above the artwork, the snow below it, and the scene
 * beside it on wide screens. Each extension starts from the colour at the artwork edge,
 * so the join stays continuous and the star in the upper right stays whole.
 */
function extendScene(source, target, frameW) {
  const ctx = target.getContext('2d');
  const sctx = source.getContext('2d');
  const pixels = sctx.getImageData(0, 0, ART_W, ART_H).data;
  const artLeft = Math.round((frameW - ART_W) / 2);

  // The last rows of each storyboard crop are darker than the snow above them.
  // Continue the snow from a little higher up so the foreground stays even.
  const bottomEdge = smoothLine(Array.from({ length: ART_W }, (_, x) => {
    const a = pixelAt(pixels, x, ART_H - 22);
    const b = pixelAt(pixels, x, ART_H - 30);
    const c = pixelAt(pixels, x, ART_H - 38);
    return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  }), 40);
  const bottomSoft = smoothLine(bottomEdge, 220);
  const topEdge = Array.from({ length: ART_W }, (_, x) => pixelAt(pixels, x, 0));
  const topSoft = smoothLine(topEdge, 70);
  const skyTone = (() => {
    const samples = topEdge.filter((c) => c[0] < 90 && c[2] > c[0]);
    const list = samples.length ? samples : topEdge;
    return list.reduce((sum, c) => sum.map((v, ch) => v + c[ch] / list.length), [0, 0, 0]);
  })();
  const snowTone = (() => {
    const list = bottomEdge.filter((c) => c[0] + c[1] + c[2] > 90);
    const source = list.length ? list : bottomEdge;
    return source.reduce((sum, c) => sum.map((v, ch) => v + c[ch] / source.length), [0, 0, 0]);
  })();
  const leftEdge = smoothLine(Array.from({ length: ART_H }, (_, y) => {
    const a = pixelAt(pixels, 1, y);
    const b = pixelAt(pixels, 4, y);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  }), 6);
  const rightEdge = smoothLine(Array.from({ length: ART_H }, (_, y) => {
    const a = pixelAt(pixels, ART_W - 2, y);
    const b = pixelAt(pixels, ART_W - 5, y);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  }), 6);
  const leftSoft = smoothLine(leftEdge, 150);
  const rightSoft = smoothLine(rightEdge, 150);

  const image = ctx.createImageData(frameW, FRAME_H);
  const out = image.data;
  const bottomEnd = ART_TOP + ART_H;

  const colourAt = (x, y) => {
    const ax = x - artLeft;
    const insideX = ax >= 0 && ax < ART_W;
    const insideY = y >= ART_TOP && y < bottomEnd;

    if (insideX && insideY) {
      const sy = y - ART_TOP;
      const c = pixelAt(pixels, ax, sy);
      let colour = c;
      // On wide screens, ease the outer edges of the artwork into the side extension.
      if (frameW > ART_W + 20) {
        const edgeDistance = Math.min(ax, ART_W - 1 - ax);
        const fadeWidth = 150;
        if (edgeDistance < fadeWidth) {
          const side = ax < ART_W / 2 ? leftSoft[sy] : rightSoft[sy];
          const t = 1 - edgeDistance / fadeWidth;
          colour = mix(colour, side, t * t * (3 - 2 * t));
        }
      }
      // Ease the lowest rows of the artwork into the snow that continues below it.
      const bottomFade = 64;
      const fromBottom = ART_H - 1 - sy;
      if (fromBottom < bottomFade) {
        const t = 1 - fromBottom / bottomFade;
        const eased = t * t * (3 - 2 * t);
        colour = mix(colour, bottomSoft[ax], eased);
      }
      return colour;
    }

    const clampedX = Math.max(0, Math.min(ART_W - 1, ax));

    if (y < ART_TOP) {
      const corner = insideX ? 0 : Math.min(1, (ax < 0 ? -ax : ax - ART_W + 1) / 80);
      const cornerSky = mix(insideX ? topEdge[clampedX] : (ax < 0 ? topEdge[24] : topEdge[ART_W - 25]), skyTone, corner);
      const exact = cornerSky;
      const soft = insideX ? topSoft[clampedX] : skyTone;
      const distance = ART_TOP - y;
      // Begin with the exact colour at the top of the artwork, then spread the star glow into the night sky.
      const edge = mix(exact, soft, Math.min(1, distance / 40));
      const t = Math.min(1, distance / 90);
      const eased = t * t * (3 - 2 * t);
      const night = [skyTone[0] * 0.9, skyTone[1] * 0.86, skyTone[2] * 0.93];
      return mix(edge, night, eased * 0.75);
    }

    if (y >= bottomEnd) {
      let edge;
      let soft;
      if (insideX) {
        edge = bottomEdge[clampedX];
        soft = bottomSoft[clampedX];
      } else if (ax < 0) {
        edge = bottomEdge[0];
        soft = bottomSoft[0];
      } else {
        edge = bottomEdge[ART_W - 1];
        soft = bottomSoft[ART_W - 1];
      }
      const distance = y - bottomEnd + 1;
      const span = Math.max(1, FRAME_H - bottomEnd);
      const t = Math.min(1, distance / span);
      // Match the snow at the join, then settle into an even snowy foreground without vertical stripes.
      const smoothed = mix(edge, soft, Math.min(1, distance / 50));
      const even = mix(smoothed, snowTone, Math.min(1, distance / 140) * 0.9);
      const roll = Math.sin((x / frameW) * Math.PI * 2.1 + 0.7) * 0.025 + Math.sin((x / frameW) * Math.PI * 4.3 + 1.1) * 0.012;
      const foreground = [even[0] * 0.94, even[1] * 0.92, even[2] * 0.96];
      const c = mix(even, foreground, t * 0.45);
      const shade = 1 + roll * Math.min(1, distance / 100);
      return [c[0] * shade, c[1] * shade, c[2] * shade];
    }

    const sy = y - ART_TOP;
    const edge = ax < 0 ? leftEdge[sy] : rightEdge[sy];
    const soft = ax < 0 ? leftSoft[sy] : rightSoft[sy];
    const distance = ax < 0 ? -ax + 1 : ax - ART_W + 1;
    // Start from the colour at the artwork edge, then spread it into the surrounding sky and snow.
    const soften = Math.min(1, distance / 70);
    const side = mix(edge, soft, soften * soften * (3 - 2 * soften));
    const far = Math.min(1, Math.max(0, distance - 40) / 220);
    return mix(side, soft, far * 0.8);
  };

  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < frameW; x++) {
      const c = colourAt(x, y);
      const o = (y * frameW + x) * 4;
      out[o] = c[0];
      out[o + 1] = c[1];
      out[o + 2] = c[2];
      out[o + 3] = 255;
    }
  }
  // Soften the horizontal joins with the artwork so the added sky and snow meet it evenly.
  const joined = new Uint8ClampedArray(out);
  const softenJoin = (join, radius) => {
    for (let y = Math.max(0, join - radius); y <= Math.min(FRAME_H - 1, join + radius); y++) {
      const closeness = 1 - Math.abs(y - join) / (radius + 1);
      const strength = closeness * 0.72;
      for (let x = 0; x < frameW; x++) {
        for (let ch = 0; ch < 3; ch++) {
          let sum = 0;
          let n = 0;
          for (let k = -8; k <= 8; k++) {
            const yy = Math.max(0, Math.min(FRAME_H - 1, y + k));
            sum += joined[(yy * frameW + x) * 4 + ch];
            n++;
          }
          const o = (y * frameW + x) * 4 + ch;
          out[o] = joined[o] * (1 - strength) + (sum / n) * strength;
        }
      }
    }
  };
  softenJoin(ART_TOP, 36);
  softenJoin(bottomEnd, 32);

  // Blend every edge of the artwork into one continuous background built from the
  // sky and snow of this frame, so wide screens and the areas above and below the
  // artwork meet it without a visible rectangle.
  const rowTone = [];
  for (let y = 0; y < ART_H; y++) {
    const samples = [];
    for (let x = 0; x < 110; x += 3) {
      samples.push(pixelAt(pixels, x, y), pixelAt(pixels, ART_W - 1 - x, y));
    }
    samples.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
    rowTone.push(samples[Math.floor(samples.length * 0.72)]);
  }
  const rowSoft = smoothLine(rowTone, 70);
  // Near the top of the artwork, follow the sky colour of the top rows closely.
  const topRows = smoothLine(rowTone, 6);
  const smooth = (t) => {
    const v = Math.max(0, Math.min(1, t));
    return v * v * (3 - 2 * v);
  };
  const backgroundAt = (x, y) => {
    const sy = Math.max(0, Math.min(ART_H - 1, y - ART_TOP));
    let tone = rowSoft[sy];
    const topWeight = 1 - smooth(sy / 180);
    tone = mix(tone, topRows[sy], topWeight);
    if (y < ART_TOP) {
      const t = smooth((ART_TOP - y) / ART_TOP);
      tone = mix(tone, [tone[0] * 0.82, tone[1] * 0.78, tone[2] * 0.9], t);
    } else if (y >= bottomEnd) {
      const t = smooth((y - bottomEnd) / Math.max(1, FRAME_H - bottomEnd));
      tone = mix(tone, [tone[0] * 0.9, tone[1] * 0.88, tone[2] * 0.94], t * 0.7);
    }
    return tone;
  };
  const sideFade = frameW > ART_W + 20 ? Math.min(150, (frameW - ART_W) / 2 + 70) : 18;
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < frameW; x++) {
      const ax = x - artLeft;
      const sy = y - ART_TOP;
      const o = (y * frameW + x) * 4;
      const bg = backgroundAt(x, y);
      let alpha = 1;
      if (ax < 0 || ax >= ART_W || sy < 0 || sy >= ART_H) {
        alpha = 0;
      } else {
        const fromSide = Math.min(ax, ART_W - 1 - ax) / sideFade;
        // Blend the top of the artwork into the sky above it.
        const fromTop = sy / 80;
        const fromBottom = (ART_H - 1 - sy) / 36;
        alpha = smooth(Math.min(fromSide, fromTop, fromBottom));
        // Keep the golden star and its glow in the upper right fully visible.
        if (sy < 130 && ax > 390) {
          const i = (sy * ART_W + ax) * 4;
          const gold = Math.min(1, Math.max(0, (pixels[i] - 70) / 90)) * Math.min(1, Math.max(0, (pixels[i + 1] - 35) / 70));
          alpha = Math.max(alpha, gold);
        }
      }
      if (alpha >= 1) continue;
      out[o] = out[o] * alpha + bg[0] * (1 - alpha);
      out[o + 1] = out[o + 1] * alpha + bg[1] * (1 - alpha);
      out[o + 2] = out[o + 2] * alpha + bg[2] * (1 - alpha);
      out[o + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);

  // A few small stars in the extended sky and beside the scene.
  let seed = 17;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const count = 28 + Math.round((frameW - ART_W) / 18);
  for (let i = 0; i < count; i++) {
    const x = rand() * frameW;
    const inSide = x < artLeft - 8 || x > artLeft + ART_W + 8;
    if (!inSide) continue;
    const y = 20 + rand() * (ART_H * 0.62);
    const r = 0.6 + rand() * 1.3;
    ctx.fillStyle = `rgba(255, 244, 225, ${0.25 + rand() * 0.55})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The storyboard panels have rounded corners. Replace the leftover corner curve with the sky beside it. */
function cleanCorners(sctx) {
  const image = sctx.getImageData(0, 0, ART_W, ART_H);
  const data = image.data;
  const reach = 150;
  const at = (x, y) => (y * ART_W + x) * 4;
  for (let y = 0; y < reach; y++) {
    for (const side of ['left', 'right']) {
      const sourceX = side === 'left' ? 170 : ART_W - 171;
      const si = at(sourceX, y);
      for (let k = 0; k < reach; k++) {
        const x = side === 'left' ? k : ART_W - 1 - k;
        const dx = reach - k;
        const dy = reach - y;
        if (dx * dx + dy * dy < (reach - 70) * (reach - 70)) continue;
        // Blend toward the interior so the curved panel edge disappears without a hard patch.
        const distance = Math.sqrt(dx * dx + dy * dy);
        const weight = Math.min(1, Math.max(0, (distance - (reach - 70)) / 55));
        const i = at(x, y);
        // Keep the golden star and its glow intact where they reach toward the corner.
        const bright = data[i] > 90 && data[i + 1] > 60;
        if (bright) continue;
        for (let ch = 0; ch < 3; ch++) data[i + ch] = data[i + ch] * (1 - weight) + data[si + ch] * weight;
      }
    }
  }
  sctx.putImageData(image, 0, 0);
}

function paintFrames(look, frames, signal, stage) {
  const sources = [];
  const draw = () => {
    if (signal.aborted) return;
    const { width } = frameSize(stage);
    sources.forEach((source, i) => {
      if (!source) return;
      if (frames[i].width !== width) frames[i].width = width;
      if (frames[i].height !== FRAME_H) frames[i].height = FRAME_H;
      extendScene(source, frames[i], width);
    });
  };
  for (let i = 0; i < FRAME_COUNT; i++) {
    loadFrame(frameSrc(i)).then((img) => {
      if (!img || signal.aborted) return;
      const source = document.createElement('canvas');
      source.width = ART_W;
      source.height = ART_H;
      const sctx = source.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(img, 0, 0, ART_W, ART_H);
      if (look !== 'classic') {
        const pixels = sctx.getImageData(0, 0, ART_W, ART_H);
        recolour(pixels.data, look);
        sctx.putImageData(pixels, 0, 0);
      }
      sources[i] = source;
      draw();
    });
  }
  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(draw, 120);
  };
  window.addEventListener('resize', onResize);
  signal.addEventListener('abort', () => {
    clearTimeout(resizeTimer);
    window.removeEventListener('resize', onResize);
  }, { once: true });
}

export default {
  id: 'xtree',
  backdrop: 'none',
  chrome: 'dark',

  preload() {
    for (let i = 0; i < FRAME_COUNT; i++) {
      const img = new Image();
      img.src = frameSrc(i);
    }
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const look = TREES[ctx.gift.tree] ? ctx.gift.tree : 'classic';
    const bare = () => stage.closest('.film')?.dataset.bare === '1';

    const makeLayer = (className, i) => h('canvas', {
      class: [className, i === 0 && 'is-on'],
      attrs: { 'aria-hidden': 'true', width: '624', height: '702' },
    });
    const frames = Array.from({ length: FRAME_COUNT }, (_, i) => makeLayer('xt-frame', i));
    const art = h('div', { class: 'xt-art' }, ...frames);
    const picture = h('div', {
      class: ['xt-picture', `is-${look}`],
      attrs: { role: 'img', 'aria-label': ctx.t('xtree.art') },
    }, art);
    paintFrames(look, frames, signal, stage);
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

    const show = (index) => {
      frames.forEach((frame, i) => frame.classList.toggle('is-on', i === index));
      stage.dataset.frame = String(index + 1);
      if (index > 0) star.disabled = true;
    };

    if (ctx.gift.lit) {
      show(FRAME_COUNT - 1);
      star.disabled = true;
      stage.classList.add('is-lit');
      await untilAbort(new Promise(() => {}), signal);
      return;
    }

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

    await untilAbort(started, signal);
    star.disabled = true;
    stage.classList.add('is-rising');

    if (!reduced) {
      try { ctx.audio.sfx('whoosh', { duration: 1.2 }); } catch { /* optional */ }
    }

    const timers = [];
    ctx.cleanup(() => timers.forEach(clearTimeout));
    const scale = reduced ? 0.45 : 1;
    for (const [index, at] of TIMELINE) {
      if (index === 0) continue;
      timers.push(setTimeout(() => {
        show(index);
        if (index === 4) {
          stage.classList.add('is-lighting');
          try {
            if (ctx.audio.isUnlocked()) ctx.audio.playMusic('carol', { fade: 0.85, then: 'theme', level: 1 });
          } catch { /* music is optional */ }
        }
      }, at * scale));
    }

    await ctx.sleep(TIMELINE[TIMELINE.length - 1][1] * scale + 250);
    show(FRAME_COUNT - 1);
    stage.classList.add('is-lit');
    try { ctx.audio.sfx('light'); } catch { /* optional */ }
    await ctx.sleep(reduced ? 500 : 1400);

    if (bare()) {
      // The landing-page hero keeps the finished tree. Continue opens the rest of the film.
      await ctx.continueButton({ label: () => ctx.t('xtree.next') });
    }
  },
};
