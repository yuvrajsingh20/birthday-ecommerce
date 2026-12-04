/**
 * Scene "fireworks" → the night panel (classic film: no WebGL). The same story as the 3D scene 8 (spec
 * §4.10), told in 2.5D paper on the same open box (the paper-box kit in ./cake.js): it is night (the
 * crickets come in), the box's west inner wall folds down, and a neel card panel stands up on it.
 * The cut cake, its first slice on the leaf plate, waits in front.
 *
 *   tap anywhere (the scene is one .fw-sky button; Enter / Space too): the tap is projected onto the
 *   panel (clamped inside it) and a burst of pinholes is pricked outward from there in a peony, ring or
 *   willow pattern, with a run of dry clicks (creak). Each hole flares warm (#FFE2A6), as if the lamp
 *   behind the card shines through, then cools to #C98A3C at 40 %. Without taps a burst goes up every
 *   1.6 s. After six bursts or 9 s, their first name is pricked in holes (sampled from Eczar 800 on a
 *   6 px grid, swept left to right; sparkle), then "Happy Birthday, {name}!" and "One more thing".
 *
 * Holes are drawn on one 2D canvas laid on the card (flat dots: no glow, no trails, no blur). Every
 * visible random choice (patterns, where an untapped burst goes) is seeded by the gift.
 * Reduced motion: the wall and the card are veiled into place; a burst's holes appear at once with a
 * 300 ms fade, without spreading.
 */
import { h, animate, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/fireworks.js';
import { addOn, pipedParts } from '../classic-extras.js';
import { haptic } from '../../core/haptics.js';
import { makeCanvas, paperCanvas } from '../../three/canvas-tex.js';
import { makeRandom, randomFor } from '../../three/random.js';
import { ensureFont } from '../../three/text.js';
import {
  createRoom, openBox, M4, EZ, PB, FONTS, norm3, tile, FLAVOURS,
  paintCakeArt, paintCandles, candleSpecs, pipingLayout, pattalCanvas, cakeFrame, warmBox, freeze, cardTile,
} from './cake.js';

register(strings);

const DEG = Math.PI / 180;
/** The night panel: a neel card standing on the open west panel, facing into the box (world units). */
const PANEL = Object.freeze({ x: -0.63, w: 0.84, h: 0.6 });
const WARM = [255, 226, 166];   // #FFE2A6: a hole as the light first comes through
const COOL = [201, 138, 60];    // #C98A3C: and once it has settled, at 40 %
const T = {
  firstAuto: 1.9,   // without taps: the first burst by itself...
  autoEvery: 1.6,   // ...then every 1.6 s
  bursts: 6,        // the name after six bursts...
  finaleAt: 9,      // ...or 9 s
  spread: 0.6,      // a burst pricks outward over 600 ms
  flare: 0.2,
  cool: 1.2,
  name: 1.2,        // the name is swept left to right over 1.2 s
  headline: 1.2,    // name -> headline -> button
  minTap: 0.05,
  minKey: 0.16,
};
const LIGHT_NIGHT = norm3(0.42, 0.52, 0.74);

/** Resolve with `p`, or reject with an AbortError as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); });
  });
}

/** The neel card's face: indigo paper with its cut edge. */
function cardCanvas() {
  return tile('nightcard', () => {
    const W = 512;
    const H = Math.round((W * PANEL.h) / PANEL.w);
    const { canvas, ctx } = makeCanvas(W, H);
    const paper = paperCanvas({ size: 256, base: PB.neel, mottle: 0.07, grain: 0.035, fibres: 90, fibreLight: 0.05, fibreDark: 0.06, specks: 0, rand: makeRandom(0x6e65) });
    ctx.fillStyle = ctx.createPattern(paper, 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = PB.cut;
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
    return canvas;
  });
}

/**
 * Holes for one burst around (cx, cy) (panel coordinates: u across 0..1, v down 0..PANEL.h/PANEL.w),
 * each with its delay (s) from the prick and its size (units).
 */
function burstHoles(kind, cx, cy, R, rand) {
  const out = [];
  const rot = rand.range(0, Math.PI * 2);
  if (kind === 'peony') {
    for (let i = 0; i < 12; i++) {
      const a = rot + (i / 12) * Math.PI * 2 + rand.range(-0.06, 0.06);
      [0.24, 0.44, 0.63, 0.82, 1].forEach((f, j) => {
        const d = R * f * rand.range(0.94, 1.05);
        out.push({ u: cx + Math.cos(a) * d, v: cy + Math.sin(a) * d, delay: f * T.spread, size: 0.0034 + j * 0.0005 });
      });
    }
  } else if (kind === 'ring') {
    const tilt = rand.range(0.62, 1);
    for (let i = 0; i < 48; i++) {
      const a = rot + (i / 48) * Math.PI * 2;
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * R * tilt;
      out.push({ u: cx + x * Math.cos(rot * 0.3) - y * Math.sin(rot * 0.3), v: cy + x * Math.sin(rot * 0.3) + y * Math.cos(rot * 0.3), delay: T.spread * rand.range(0.82, 1), size: 0.0042 });
    }
    for (let i = 0; i < 6; i++) {
      const a = rand.range(0, Math.PI * 2);
      const d = R * rand.range(0.08, 0.22);
      out.push({ u: cx + Math.cos(a) * d, v: cy + Math.sin(a) * d, delay: T.spread * 0.2, size: 0.0036 });
    }
  } else {
    // willow: ten arcs thrown out and drooping, eight holes each
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 9 - 0.5) * Math.PI * 1.5 + rand.range(-0.08, 0.08);
      const speed = R * rand.range(0.82, 1);
      for (let j = 1; j <= 8; j++) {
        const s = j / 8;
        out.push({ u: cx + Math.cos(a) * speed * s * 1.1, v: cy + Math.sin(a) * speed * s + R * 0.95 * s * s, delay: s * T.spread * 1.25, size: 0.0036 - s * 0.0008 });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ scene */

export default {
  id: 'fireworks',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift) {
    const F = FLAVOURS[gift.cake] || FLAVOURS.chocolate;
    warmBox([() => cardTile(F.card), cardCanvas]);
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reduced = prefersReducedMotion();
    const name = ctx.names.toFirst;
    const rand = randomFor(ctx.gift, 'classic-night');
    const L = LIGHT_NIGHT;
    if (!ctx.audio.currentMusic()) ctx.audio.playMusic('theme');
    if (ctx.audio.ambience) ctx.audio.ambience('crickets', { fade: 1.6 });
    ctx.cleanup(() => { if (ctx.audio.ambience && !signal.aborted) ctx.audio.ambience('fan', { fade: 1.6 }); });

    /* ---- DOM ---- */
    const eyebrow = h('p', { class: 'bx-caption__eyebrow fw-cap__eyebrow' });
    const title = h('h2', { class: 'bx-caption__title fw-cap__title' });
    const sub = h('p', { class: 'bx-caption__sub fw-cap__sub' });
    const cap = h('div', { class: 'bx-caption fw-cap' }, eyebrow, title, sub);
    const skyBtn = h('button', { class: 'fw-sky', type: 'button' });
    const anchor = h('span', { class: 'fw-anchor', attrs: { 'aria-hidden': 'true' } });
    stage.append(cap, skyBtn, anchor);
    let named = false;
    function render() {
      eyebrow.textContent = t('fireworks.eyebrow');
      eyebrow.hidden = named;
      title.textContent = named ? (name ? t('fireworks.headline', { name }) : t('fireworks.headlineAnon')) : t('fireworks.title');
      sub.textContent = named ? '' : t('fireworks.sub');
      sub.hidden = named;
      skyBtn.setAttribute('aria-label', t('fireworks.skyAria'));
    }
    render();
    ctx.onLang(render);
    cap.style.opacity = '0';

    /* ---- the room at night: the west wall about to fold down, the cake in front ---- */
    const shot = (W, H) => {
      const phone = W < 768;
      const capBottom = cap.offsetTop + Math.max(cap.offsetHeight, phone ? 120 : 140);
      const safe = phone
        ? { left: 6, right: W - 6, top: capBottom + 22, bottom: H - 104 }
        : { left: Math.max(W * 0.38, Math.min(W * 0.56, cap.offsetLeft + cap.offsetWidth + 28)), right: W - 40, top: 72, bottom: H - 72 };
      const y0 = PANEL.w / 2 + 0.02;
      const pts = [[PANEL.x, -y0, 0], [PANEL.x, y0, 0], [PANEL.x, -y0, PANEL.h + 0.03], [PANEL.x, y0, PANEL.h + 0.03], [0.1, 0, 0.3]];
      return { tilt: 60, yaw: 90, dist: 3.4, target: [-0.45, 0, 0.26], points: pts, safe, zoom: phone ? 1.02 : 0.94, kMax: phone ? 620 : 700 };
    };
    const room = createRoom(stage, ctx, { time: 'night', shot });
    const box = openBox(room, { walls: { N: 'open', E: 'open', S: 'open', W: 'up' }, L, order: ['W', 'N', 'S', 'E'], popup: name || '' });
    // the night: a flat dimming over the box and the card (the holes and the cake are painted for it)
    const night = room.sprite(h('div', { class: 'fw-night' }), 9);
    Object.assign(night.style, { left: '0', top: '0', width: '100%', height: '100%', backgroundColor: 'rgba(9,12,20,0.5)' });

    // the cake, as the earlier scenes left it, painted for the night
    const flavour = FLAVOURS[ctx.gift.cake] ? ctx.gift.cake : 'chocolate';
    const pipedText = addOn(ctx.gift, 'cake-name') ? pipedParts(ctx.gift, ctx.names.toFirst) : null;
    const specs = candleSpecs(ctx.gift.age);
    let leaves = null;
    let piped = null;
    const cakeLayers = {};
    const dim = (cv) => {
      const c2 = cv.getContext('2d');
      c2.save();
      c2.setTransform(1, 0, 0, 1, 0, 0);
      c2.globalCompositeOperation = 'source-atop';
      c2.fillStyle = 'rgba(10,13,22,0.5)';
      c2.fillRect(0, 0, cv.width, cv.height);
      c2.restore();
      return cv;
    };
    function paintCake(cam, parts = null) {
      const frame = cakeFrame(room.W);
      const art = paintCakeArt(cam, { flavour, L, piped, leaves, frame, parts });
      const cv = parts ? null : paintCandles(cam, { specs, L, trick: -1 }); // small and round enough to face whoever looks
      const list = [['body', art.body, 15], ['plate', art.plate, 16], ['slice', art.sliceOut, 17], ['candles', cv && cv.sprite, 18]];
      for (const [key, part, z] of list) {
        if (!part) continue;
        const el = part.canvas;
        dim(el);
        el.classList.add('bl-cake');
        if (cakeLayers[key]) { el.style.zIndex = String(z); cakeLayers[key].replaceWith(el); } else room.sprite(el, z);
        cakeLayers[key] = el;
        freeze(el, ctx, (img) => { if (cakeLayers[key] === el) cakeLayers[key] = img; });
      }
    }
    room.onLayout(paintCake);
    pattalCanvas().then((cv) => { if (signal.aborted) return; leaves = cv; if (room.cam) paintCake(room.cam, ['plate', 'sliceOut']); });
    if (pipedText) {
      ensureFont(`700 40px ${FONTS.hand}`, pipedText.full).then(() => {
        if (signal.aborted) return;
        piped = pipingLayout(pipedText);
        if (room.cam) paintCake(room.cam, ['body', 'sliceOut']);
      });
    }

    /* ---- the night card and its holes ---- */
    const hinge = (k) => M4.chain(M4.t(PANEL.x * k, (PANEL.w / 2) * k), M4.rz(-90 * DEG));
    const card = h('canvas', { class: 'fw-card' });
    const art = cardCanvas();
    card.width = art.width;
    card.height = art.height;
    card.getContext('2d').drawImage(art, 0, 0);
    const holesCv = h('canvas', { class: 'fw-holes' });
    const start = reduced ? -90 : 0;
    const cardPlane = room.plane({ el: card, w: PANEL.w, h: PANEL.h, z: 8, hinge, angle: start });
    const holesPlane = room.plane({ el: holesCv, w: PANEL.w, h: PANEL.h, z: 12, hinge, angle: start });
    card.style.visibility = reduced ? 'visible' : 'hidden';
    holesCv.style.visibility = reduced ? 'visible' : 'hidden';
    const ctx2 = holesCv.getContext('2d');
    const settled = document.createElement('canvas');
    const holes = [];     // every hole, in panel coordinates (u 0..1 across, v 0..ASPECT down)
    const live = [];      // holes still flaring or cooling
    const ASPECT = PANEL.h / PANEL.w;
    let clock = 0;
    let pxPerUnit = 1;
    let dpr = 1;
    function sizeHoles(cam) {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const W = Math.max(2, Math.round(PANEL.w * cam.k * dpr));
      const H = Math.max(2, Math.round(PANEL.h * cam.k * dpr));
      holesCv.width = W;
      holesCv.height = H;
      settled.width = W;
      settled.height = H;
      pxPerUnit = W / PANEL.w;
      const s2 = settled.getContext('2d');
      for (const ho of holes) if (ho.done) drawHole(s2, ho, 1e9);
      paintHoles();
    }
    const holeColor = (ho, now) => {
      const age = now - ho.born;
      if (age < 0) return null;
      if (reduced) {
        const a = Math.min(1, age / 0.3);
        const c = Math.min(1, Math.max(0, (age - 0.3) / T.cool));
        return { rgb: WARM.map((w, i) => w + (COOL[i] - w) * c), alpha: a * (1 - 0.6 * c), scale: 1 };
      }
      if (age < T.flare) return { rgb: WARM, alpha: 1, scale: 1.6 - 0.6 * (age / T.flare) };
      const c = Math.min(1, (age - T.flare) / T.cool);
      const e = c * c * (3 - 2 * c);
      return { rgb: WARM.map((w, i) => w + (COOL[i] - w) * e * (ho.name ? 0.6 : 1)), alpha: 1 - (ho.name ? 0.3 : 0.6) * e, scale: 1 };
    };
    function drawHole(g, ho, now) {
      const col = holeColor(ho, now);
      if (!col) return;
      const r = Math.max(0.7, ho.size * pxPerUnit * col.scale);
      g.fillStyle = `rgba(${col.rgb.map((v) => Math.round(v)).join(',')},${col.alpha.toFixed(3)})`;
      g.beginPath();
      g.arc(ho.u * pxPerUnit * PANEL.w, ho.v * pxPerUnit * PANEL.w, r, 0, Math.PI * 2);
      g.fill();
    }
    /** Live holes, batched: their state rounded to one of a few looks, one path (and one fill) per look. */
    const STEPS = 12;
    const looks = new Map();
    const lookOf = (col) => {
      const key = `${Math.round(col.alpha * STEPS)}|${Math.round(((col.rgb[1] - COOL[1]) / (WARM[1] - COOL[1])) * STEPS)}|${col.scale > 1.05 ? Math.round(col.scale * 5) : 5}`;
      if (!looks.has(key)) looks.set(key, `rgba(${col.rgb.map((v) => Math.round(v)).join(',')},${col.alpha.toFixed(3)})`);
      return key;
    };
    function paintHoles() {
      ctx2.clearRect(0, 0, holesCv.width, holesCv.height);
      ctx2.drawImage(settled, 0, 0);
      const batches = new Map();
      const unit = pxPerUnit * PANEL.w;
      for (const ho of live) {
        const col = holeColor(ho, clock);
        if (!col) continue;
        const key = lookOf(col);
        let list = batches.get(key);
        if (!list) { list = []; batches.set(key, list); }
        list.push(ho.u * unit, ho.v * unit, Math.max(0.7, ho.size * pxPerUnit * col.scale));
      }
      for (const [key, list] of batches) {
        ctx2.fillStyle = looks.get(key);
        ctx2.beginPath();
        for (let i = 0; i < list.length; i += 3) { ctx2.moveTo(list[i] + list[i + 2], list[i + 1]); ctx2.arc(list[i], list[i + 1], list[i + 2], 0, Math.PI * 2); }
        ctx2.fill();
      }
    }
    room.onLayout(sizeHoles);

    /* ---- pricking ---- */
    const KINDS = ['peony', 'ring', 'willow'];
    let bursts = 0;
    let kindAt = 0;
    function prick(list, { creak = true } = {}) {
      for (const ho of list) {
        if (ho.u < 0.015 || ho.u > 0.985 || ho.v < 0.015 || ho.v > ASPECT - 0.015) continue;
        ho.born = clock + (reduced ? 0 : ho.delay);
        holes.push(ho);
        live.push(ho);
      }
      if (creak) ctx.audio.sfx('creak', { duration: 0.5, tension: 0.9 });
      wake();
    }
    function burstAt(u, v) {
      // kept inside the card (a soft clamp: taps far off the card still land apart), so a burst fits on it
      const R = 0.145 * rand.range(0.9, 1.08);
      const soft = (x, lo, hi) => { const m = (lo + hi) / 2; const h2 = (hi - lo) / 2; return m + h2 * Math.tanh((x - m) / h2); };
      const cu = soft(u, 0.2, 0.8);
      const cv = soft(v, 0.19, ASPECT - 0.19);
      const kind = KINDS[kindAt++ % KINDS.length];
      prick(burstHoles(kind, cu, cv, R / PANEL.w, rand));
      bursts++;
      haptic('tick');
      if (phase === 'play' && bursts >= T.bursts) finale();
    }
    /** A screen point -> the card (u, v), from the card's own plane through the camera. */
    function toPanel(sx, sy) {
      const cam = room.cam;
      if (!cam) return [0.5, ASPECT / 2];
      const k = cam.k;
      const m = M4.chain(cam.B, hinge(k), M4.rx(-90 * DEG), M4.t(0, -PANEL.h * k));
      const p = cam.unproject(sx, sy, m);
      if (!p) return [0.5, ASPECT / 2];
      return [p[0] / (PANEL.w * k), p[1] / (PANEL.w * k)];
    }

    /* ---- the frame loop (visible time; sleeps when nothing moves) ---- */
    let raf = 0;
    let last = 0;
    let nextAuto = T.firstAuto;
    let phase = 'play'; // play -> finale -> after -> done
    let tapped = false;
    let lastUser = -1;
    let lastVia = 'pointer';
    const tasks = [];
    const at = (delay, fn) => { tasks.push({ due: clock + delay, fn }); wake(); };
    function frame(now) {
      raf = 0;
      if (signal.aborted) return;
      if (document.hidden) { last = 0; raf = requestAnimationFrame(frame); return; }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      clock += dt;
      for (let i = 0; i < tasks.length; i++) {
        if (tasks[i].due > clock) continue;
        const task = tasks.splice(i, 1)[0];
        i--;
        task.fn();
      }
      if (phase === 'play' && clock >= nextAuto) autoBurst();
      const s2 = settled.getContext('2d');
      for (let i = live.length - 1; i >= 0; i--) {
        const ho = live[i];
        if (clock - ho.born > T.flare + T.cool + (reduced ? 0.3 : 0)) {
          ho.done = true;
          drawHole(s2, ho, 1e9);
          live.splice(i, 1);
        }
      }
      paintHoles();
      // the loop sleeps once nothing is pricking, flaring or cooling, and nothing is due
      if (live.length || tasks.length || phase === 'play') raf = requestAnimationFrame(frame);
    }
    function wake() {
      if (signal.aborted) return;
      if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
    }
    ctx.cleanup(() => { cancelAnimationFrame(raf); raf = 0; });

    function autoBurst() {
      nextAuto = clock + T.autoEvery;
      burstAt(rand.range(0.24, 0.76), rand.range(0.2, ASPECT - 0.2));
    }
    function userBurst(u, v, via) {
      if (phase === 'done') return;
      if (lastUser >= 0 && clock - lastUser < (via === 'key' ? T.minKey : T.minTap)) return;
      lastUser = clock;
      lastVia = via;
      if (!tapped) { tapped = true; clearHint(); }
      burstAt(u, v);
      nextAuto = clock + T.autoEvery;
    }

    ctx.listen(skyBtn, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      ctx.audio.unlock();
      const r = stage.getBoundingClientRect();
      const [u, v] = toPanel(e.clientX - r.left, e.clientY - r.top);
      userBurst(u, v, 'pointer');
    });
    ctx.listen(skyBtn, 'click', (e) => {
      if (e.detail !== 0) return; // keyboard / assistive tech (pointer taps are handled above)
      ctx.audio.unlock();
      userBurst(rand.range(0.25, 0.75), rand.range(0.2, ASPECT - 0.2), 'key');
    });
    ctx.listen(document, 'keydown', (e) => {
      if (e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      ctx.audio.unlock();
      const cta = stage.querySelector('.film-cta');
      if (cta && !cta.disabled) { cta.click(); return; }
      userBurst(rand.range(0.25, 0.75), rand.range(0.2, ASPECT - 0.2), 'key');
    });

    let hintOff = null;
    const clearHint = () => { if (hintOff) { hintOff(); hintOff = null; } };
    ctx.cleanup(clearHint);

    /* ---- the finale: their name, pricked ---- */
    let go;
    const named$ = new Promise((resolve) => { go = resolve; });
    function finale() {
      if (phase !== 'play') return;
      phase = 'finale';
      clearHint();
      at(0.5, pickName);
    }
    async function pickName() {
      const W = 1000;
      const H = Math.round(W * ASPECT);
      const { canvas, ctx: g } = makeCanvas(W, H);
      const text = name || t('fireworks.headlineAnon');
      await ensureFont(`800 120px ${FONTS.display}`, text);
      if (signal.aborted) return;
      let size = 240;
      g.font = `800 ${size}px ${FONTS.display}`;
      while (size > 40 && (g.measureText(text).width > W * 0.8)) { size -= 6; g.font = `800 ${size}px ${FONTS.display}`; }
      size = Math.min(size, Math.round(H * 0.42));
      g.font = `800 ${size}px ${FONTS.display}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#fff';
      g.fillText(text, W / 2, H * 0.54);
      const data = g.getImageData(0, 0, W, H).data;
      // a 6 px grid on the card as it is shown, at most 400 holes
      const cssW = room.cam ? PANEL.w * room.cam.k : 340;
      let step = Math.max(6, Math.round((6 / cssW) * W));
      let pts = [];
      for (let tries = 0; tries < 6; tries++) {
        pts = [];
        for (let y = step / 2; y < H; y += step) {
          for (let x = step / 2; x < W; x += step) if (data[(Math.round(y) * W + Math.round(x)) * 4 + 3] > 128) pts.push([x, y]);
        }
        if (pts.length <= 400) break;
        step = Math.round(step * 1.12);
      }
      const xs = pts.map((p) => p[0]);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      // pricked by hand: each hole a touch off the grid and a touch bigger or smaller (seeded)
      const jr = randomFor(ctx.gift, 'classic-night-name');
      prick(pts.map(([x, y]) => ({
        u: (x + jr.range(-0.28, 0.28) * step) / W,
        v: ((y + jr.range(-0.28, 0.28) * step) / H) * ASPECT,
        delay: reduced ? 0 : ((x - x0) / Math.max(1, x1 - x0)) * T.name,
        size: 0.0048 * jr.range(0.82, 1.14),
        name: true,
      })), { creak: false });
      ctx.audio.sfx('sparkle');
      at(reduced ? 0.4 : T.name + T.headline, () => go());
    }
    at(T.finaleAt, finale);

    /* ---- opening: the west wall folds down, the card stands up on it ---- */
    if (reduced) {
      await ctx.veil(() => { box.set('W', true); }, PB.rooms.night);
    } else {
      await ctx.sleep(80);
      box.drop('W', { onLand: () => { ctx.audio.sfx('slap', { weight: 0.5 }); haptic('land'); } });
      await ctx.sleep(430);
      card.style.visibility = 'visible';
      holesCv.style.visibility = 'visible';
      for (const p of [cardPlane, holesPlane]) {
        const frames = [{ transform: p.transform(0) }, { transform: p.transform(-90) }];
        p.angle = -90;
        p.place();
        const a = p.el.animate(frames, { duration: 640, easing: EZ.hinge, fill: 'none' });
        if (p === cardPlane) a.finished.then(() => { if (!signal.aborted) cardPlane.freeze(); }, () => {});
      }
      ctx.audio.sfx('paper');
    }
    if (reduced) cardPlane.freeze();
    wake();
    later(1200, () => {
      animate(cap, [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EZ.enter });
      cap.style.opacity = '1';
    });
    later(2600, () => {
      if (!tapped && phase === 'play' && !hintOff) {
        const c = room.cam ? room.cam.proj(PANEL.x, 0, PANEL.h * 0.55) : null;
        if (c) Object.assign(anchor.style, { left: `${c.x}px`, top: `${c.y}px` });
        hintOff = ctx.gestureHint(anchor, 'tap');
      }
    });
    function later(ms, fn) {
      const id = setTimeout(() => { if (!signal.aborted) fn(); }, ms);
      ctx.cleanup(() => clearTimeout(id));
    }

    await untilAbort(named$, signal);
    phase = 'after';
    named = true;
    animate(cap, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' }).then(() => {
      if (signal.aborted) return;
      render();
      animate(cap, [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EZ.enter });
    });
    await ctx.sleep(reduced ? 300 : T.headline * 1000);
    const pressed = ctx.continueButton({ label: () => t('fireworks.next') });
    const cta = stage.querySelector('.film-cta');
    if (cta && (lastVia === 'key' || document.activeElement === skyBtn)) cta.focus({ preventScroll: true });
    await pressed;
    phase = 'done';
  },
};
