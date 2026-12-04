/**
 * Scene "balloons" (classic film: no WebGL). The same story as the 3D scene 4 (spec §4.6), told in 2.5D
 * paper on the same open box as the cake scene (the paper-box kit in ./cake.js): the back (north) inner
 * wall folds down behind the cake, and one card balloon per reason springs up from it on a folded kraft
 * spring, in an arch. Each balloon is two shallow card domes (sindoor, haldi, rag, kraft, pattal) with a
 * kraft knot tab, and a folded rag chit with the reason's first words peeks out of its seam.
 *
 *   tap a balloon (.bl-balloon, 56 px at least; Enter / Space pops the next one): it swells 6 %, then
 *   splits along the seam (pop): the front dome tips toward the viewer and the back one falls back; both
 *   land on the panel and stay. The chit flutters down in front of its spring, lands and opens on its one
 *   fold (paper), and a rag slip "Reason no. {n}" with the reason (Tiro 20, ink) is laid on the pile,
 *   tied to its chit by a hairline. The neighbours wobble on their springs.
 *   After the last pop the slips are laid out as a list, "Every one of them is true", and "Keep going".
 *
 * At rest only the balloons move: they bob gently on their springs (they never float up).
 * Reduced motion: no bobbing, falling or splitting; the wall is veiled open; a popped balloon fades
 * (250 ms) and its chit is already open beside its spring, with its slip.
 *
 * Paid extra (spec §5.1 "Classic"): foil-balloons. Their first name in silver foil letters (one foil
 * banner for a non-Latin or longer name) and the age in gold numbers, painted 2D by classic-extras.js,
 * stand behind the paper balloons on their ribbons, swaying a little, as the wall lands.
 *
 * Every visible random choice (where the halves and chits land, the slips' tilt) is seeded by the gift
 * (three/random.js randomFor), so the preview and the recipient's film match.
 */
import { h, animate, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/balloons.js';
import { addOn, foilRow, paintFoilBalloons, pipedParts, seedOf } from '../classic-extras.js';
import { haptic } from '../../core/haptics.js';
import { makeCanvas } from '../../three/canvas-tex.js';
import { randomFor } from '../../three/random.js';
import { ensureFont, wrapLines } from '../../three/text.js';
import {
  createRoom, openBox, M4, EZ, PB, FONTS, tone, ragTile, LIGHT_FRONT, FLAVOURS,
  paintCakeArt, paintCandles, candleSpecs, pipingLayout, pattalCanvas, cakeFrame, warmBox, freeze, cardTile,
} from './cake.js';

register(strings);

const DEG = Math.PI / 180;
const MAX_BALLOONS = 5;
const COLORS = [PB.sindoor, PB.haldi, PB.rag, PB.kraft, PB.pattal];
const R = 0.1;                       // a balloon's radius (units; 1 = 10 cm)
const UNIT_W = 0.28;                 // a balloon's standing card (spring + balloon + chit)
const HEAD = 2 * R + 0.1;            // the balloon with its knot tab below and the chit above
const CHIT = { w: 0.14, h: 0.075 };  // one leaf of a folded chit (the north panel lies open from y -0.5 to -0.75)

/** First words for a chit's cover: the first word or two, at most ~13 graphemes (box/parts/balloons.js chitCover). */
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s) => (SEG ? Array.from(SEG.segment(s), (x) => x.segment) : Array.from(s));
function chitCover(text, max = 13) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  let out = '';
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (graphemes(next).length > max) break;
    out = next;
  }
  if (!out) out = graphemes(words[0]).slice(0, max - 1).join('');
  return out.length < String(text).trim().length ? `${out}…` : out;
}

/** Where everything stands and lands on the north panel (world units). */
function layoutBalloons(n, rand) {
  const span = n === 1 ? 0 : Math.min(0.78, 0.2 * (n - 1));
  return Array.from({ length: n }, (_, i) => {
    const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const arch = 1 - u * u;
    const x = (u * span) / 2 + rand.range(-0.006, 0.006);
    const side = rand.sign();
    return {
      i, x,
      y: -0.69 + 0.012 * arch,
      rest: 0.2 + 0.1 * arch + rand.range(-0.006, 0.006),
      color: COLORS[i % COLORS.length],
      chit: { x: x + rand.range(-0.02, 0.02), y: -0.585 + rand.range(-0.012, 0.008), yaw: rand.range(-16, 16), drift: rand.range(-0.03, 0.03) },
      front: { x: x + side * rand.range(0.03, 0.08), y: -0.64 + rand.range(-0.01, 0.02), spin: rand.range(-40, 40), flip: rand.chance(0.45) },
      back: { x: x - side * rand.range(0.0, 0.06), y: -0.8 - rand.range(0.0, 0.05), spin: rand.range(-50, 50) },
      bob: [rand.range(2.3, 3.1), -rand.range(0, 3)],
      tilt: rand.range(-1.8, 1.8),
    };
  });
}

/* ------------------------------------------------------------------ paper art (our own, no user text) */

/** The folded kraft spring: ten folds of a ribbon, faces alternately in light and in shade. */
function springSvg(rest) {
  const W = UNIT_W * 1000;
  const H = rest * 1000;
  const n = 10;
  const step = H / n;
  const w = 30;
  const amp = 15;
  let polys = '';
  for (let k = 0; k < n; k++) {
    const y0 = H - k * step;
    const y1 = y0 - step;
    const xa = W / 2 + (k % 2 ? amp : -amp);
    const xb = W / 2 + (k % 2 ? -amp : amp);
    const lit = k % 2 === 0;
    polys += `<path d="M${xa - w / 2} ${y0}L${xa + w / 2} ${y0}L${xb + w / 2} ${y1}L${xb - w / 2} ${y1}Z" fill="${lit ? PB.kraft : tone(PB.kraft, 0.7)}"/>`;
    if (lit) polys += `<path d="M${xa - w / 2} ${y0}L${xb - w / 2} ${y1}" stroke="${PB.cut}" stroke-width="2.2"/>`;
  }
  // the foot glued to the panel and the knot tab on top
  const foot = `<path d="M${W / 2 - 24} ${H}L${W / 2 + 24} ${H}L${W / 2 + 20} ${H - 9}L${W / 2 - 20} ${H - 9}Z" fill="${tone(PB.kraft, 0.85)}"/>`;
  const knot = `<path d="M${W / 2 - 17} 22L${W / 2 + 17} 22L${W / 2 + 12} -4L${W / 2 - 12} -4Z" fill="${tone(PB.kraft, 0.92)}"/><circle cx="${W / 2}" cy="9" r="4.5" fill="${tone(PB.kraft, 0.5)}"/>`;
  return `<svg class="bl-spring" viewBox="0 -6 ${W} ${H + 6}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${polys}${foot}${knot}</svg>`;
}

/** The balloon seen face on: the front dome in flat facets (lit, shade, a highlight), the seam, the cut edge. */
function balloonSvg(color) {
  const W = UNIT_W * 1000;
  const cx = W / 2;
  const cy = R * 1000 + 70;
  const r = R * 1000;
  const lit = color;
  const shade = tone(color, 0.78);
  const seam = tone(color, color === PB.rag ? 0.72 : 0.6);
  const hi = tone(color, color === PB.rag ? 1.03 : 1.1);
  return `<svg class="bl-art" viewBox="0 0 ${W} ${HEAD * 1000}" aria-hidden="true" focusable="false">
    <g class="bl-chit"><path d="M${cx - 64} 8L${cx + 66} 3L${cx + 68} 96L${cx - 66} 100Z" fill="${PB.rag}"/>
      <path d="M${cx - 64} 8L${cx + 66} 3" stroke="${PB.cut}" stroke-width="2"/>
      <text class="bl-chit__text" x="${cx}" y="46" text-anchor="middle" transform="rotate(-2 ${cx} 46)"></text></g>
    <circle cx="${cx}" cy="${cy}" r="${r + 2.5}" fill="${PB.cut}"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${shade}"/>
    <circle cx="${cx - r * 0.07}" cy="${cy - r * 0.09}" r="${r * 0.9}" fill="${lit}"/>
    <path d="M${cx - r * 0.72} ${cy - r * 0.42}A${r * 0.84} ${r * 0.84} 0 0 1 ${cx + r * 0.2} ${cy - r * 0.86}A${r * 1.1} ${r * 1.1} 0 0 0 ${cx - r * 0.72} ${cy - r * 0.42}Z" fill="${hi}" opacity="0.5"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="none" stroke="${seam}" stroke-width="3"/>
  </svg>`;
}

/** One dome after the split: its outside (the card's colour, in two flat facets) or its inside (paler). */
function domeFace(color, inside) {
  const el = h('div', { class: ['bl-dome', inside ? 'is-inside' : 'is-outside'] });
  el.style.backgroundColor = inside ? tone(color, color === PB.rag ? 0.86 : 0.74) : tone(color, 0.84);
  el.style.borderColor = PB.cut;
  if (!inside) {
    const lit = h('span', { class: 'bl-dome__lit' });
    lit.style.backgroundColor = color;
    el.appendChild(lit);
  }
  return el;
}

/** The chit's paper: the inside spread (the whole reason across the fold) and its cover (the first words). */
function paintChit(text, cover, scale) {
  const W = Math.round(CHIT.w * 1000 * scale);
  const H = Math.round(CHIT.h * 1000 * scale);
  const sheet = makeCanvas(W, H * 2);
  const c = sheet.ctx;
  c.fillStyle = c.createPattern(ragTile(), 'repeat');
  c.fillRect(0, 0, W, H * 2);
  c.fillStyle = PB.ink;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  let size = Math.round(H * 0.34);
  let lines = [];
  for (; size >= Math.round(H * 0.16); size -= 1) {
    c.font = `400 ${size}px ${FONTS.letter}`;
    lines = wrapLines(c, text, W * 0.84);
    if (lines.length <= 4 && lines.length * size * 1.3 <= H * 1.7) break;
  }
  lines = lines.slice(0, 4);
  const lh = size * (/[ऀ-ॿ]/.test(text) ? 1.32 : 1.18);
  const top = H - (lh * lines.length) / 2 + size * 0.8;
  lines.forEach((line, i) => c.fillText(line, W / 2, top + i * lh));
  // the crease across the middle
  c.fillStyle = 'rgba(34,26,22,0.12)';
  c.fillRect(0, H - 1, W, 2);
  const leaf = (y0) => {
    const { canvas, ctx } = makeCanvas(W, H);
    ctx.drawImage(sheet.canvas, 0, y0, W, H, 0, 0, W, H);
    return canvas;
  };
  const coverCv = makeCanvas(W, H);
  const k = coverCv.ctx;
  k.fillStyle = k.createPattern(ragTile(), 'repeat');
  k.fillRect(0, 0, W, H);
  k.fillStyle = PB.ink;
  k.textAlign = 'center';
  let cs = Math.round(H * 0.36);
  for (; cs > H * 0.18; cs -= 1) { k.font = `400 ${cs}px ${FONTS.letter}`; if (k.measureText(cover).width <= W * 0.86) break; }
  k.fillText(cover, W / 2, H * 0.62);
  return { top: leaf(0), bottom: leaf(H), cover: coverCv.canvas };
}

/** Resolve with `p`, or reject with an AbortError as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); });
  });
}

const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ scene */

export default {
  id: 'balloons',
  backdrop: 'none',
  chrome: 'dark',

  shouldPlay(gift) {
    return gift.reasons.length > 0;
  },

  /** The box's paper and the foil-balloons art, painted while the scene before this one plays. */
  preload(gift, ctx) {
    const F = FLAVOURS[gift.cake] || FLAVOURS.chocolate;
    warmBox([() => cardTile(F.card)]);
    if (!addOn(gift, 'foil-balloons') || !ctx || !ctx.names) return;
    paintFoilBalloons({ name: ctx.names.toFirst, age: gift.age, seed: seedOf(gift, 'foil-balloons') }).catch(() => {});
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reasons = ctx.gift.reasons.slice(0, MAX_BALLOONS);
    const total = reasons.length;
    if (!total) return;
    const reduced = prefersReducedMotion();
    const rand = randomFor(ctx.gift, 'classic-balloons');
    const L = LIGHT_FRONT;
    const spots = layoutBalloons(total, rand);
    const slipTilt = reasons.map(() => rand.range(-1.4, 1.4));

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return id;
    };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });
    if (ctx.audio.ambience) ctx.audio.ambience('fan', { fade: 1.2 });

    /* ---- DOM: caption, balloon buttons, the slips ---- */
    const title = h('h2', { class: 'bx-caption__title bl-cap__title' });
    const sub = h('p', { class: 'bx-caption__sub bl-cap__sub' });
    const cap = h('div', { class: 'bx-caption bl-cap' }, title, sub);
    const buttons = h('div', { class: 'bl-buttons' });
    const slips = h('div', { class: 'bl-slips', attrs: { role: 'list' } });
    const leader = h('div', { class: 'bl-leader', attrs: { 'aria-hidden': 'true' } });
    stage.append(cap, buttons, leader, slips);
    let outro = false;
    let leaderFor = null; // the newest slip and its balloon: a hairline ties the slip to its chit
    const render = () => {
      title.textContent = outro ? t('balloons.outro', { n: total }) : t('balloons.title');
      sub.textContent = outro ? '' : t('balloons.sub', { n: total });
      sub.hidden = outro;
      for (const b of balloons) b.btn.setAttribute('aria-label', t('balloons.popAria', { n: b.i + 1 }));
      for (const s of slipList) s.label.textContent = t('balloons.label', { n: s.n });
      slips.setAttribute('aria-label', t('balloons.list'));
    };

    /* ---- the room: the open box seen from the front, the back wall about to fold down ---- */
    const foil = addOn(ctx.gift, 'foil-balloons') && (ctx.names.toFirst || ctx.gift.age)
      ? foilRow({ name: ctx.names.toFirst, age: ctx.gift.age, seed: seedOf(ctx.gift, 'foil-balloons') })
      : null;
    const FOIL_Y = -1.08;
    const shot = (W, H) => {
      const phone = W < 768;
      const capBottom = cap.offsetTop + Math.max(cap.offsetHeight, phone ? 92 : 120);
      const safe = phone
        ? { left: 4, right: W - 4, top: capBottom + 14, bottom: Math.max(capBottom + 280, H * 0.7) }
        : { left: Math.max(W * 0.4, Math.min(W * 0.56, cap.offsetLeft + cap.offsetWidth + 28)), right: W - 40, top: 70, bottom: H - 60 };
      const pts = [[-0.5, -1.5, 0], [0.5, -1.5, 0], [-0.5, phone ? -0.3 : 0.1, 0], [0.5, phone ? -0.3 : 0.1, 0], [-0.45, -0.69, 0.56], [0.45, -0.69, 0.56]];
      if (foil) pts.push([-0.5, FOIL_Y, 0.78], [0.5, FOIL_Y, 0.78]);
      return { tilt: 50, yaw: phone ? 0 : 12, dist: 3.6, target: [0, -0.62, 0.18], points: pts, safe, zoom: phone ? 1.04 : 0.95, kMax: phone ? 600 : 640, align: phone ? 'top' : 'center' };
    };
    title.textContent = t('balloons.title');
    sub.textContent = t('balloons.sub', { n: total });
    const room = createRoom(stage, ctx, { time: 'lamp', shot });
    const box = openBox(room, { walls: { N: 'up', E: 'up', S: 'up', W: 'up' }, L, order: ['N', 'W', 'E', 'S'], popup: ctx.names.toFirst || '' });
    box.walls.S.setZ(20);

    // the cake in front, as the cake scene left it: cut, the first slice on its leaf plate
    const flavour = FLAVOURS[ctx.gift.cake] ? ctx.gift.cake : 'chocolate';
    const pipedText = addOn(ctx.gift, 'cake-name') ? pipedParts(ctx.gift, ctx.names.toFirst) : null;
    const specs = candleSpecs(ctx.gift.age);
    let leaves = null;
    let piped = null;
    const cakeLayers = {};
    function paintCake(cam, parts = null) {
      const frame = cakeFrame(room.W);
      const art = paintCakeArt(cam, { flavour, L, piped, leaves, frame, parts });
      const cv = parts ? null : paintCandles(cam, { specs, L, trick: -1 }); // small and round enough to face whoever looks
      const list = [['body', art.body, 15], ['plate', art.plate, 16], ['slice', art.sliceOut, 17], ['candles', cv && cv.sprite, 18]];
      for (const [key, part, z] of list) {
        if (!part) continue;
        const el = part.canvas;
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

    // foil balloons: their row stands behind the paper ones, swaying on its ribbons
    let foilPlane = null;
    if (foil) {
      const wrap = h('div', { class: 'bl-foil' }, foil.el);
      foil.el.style.opacity = '0';
      foilPlane = room.plane({ el: wrap, w: 1, h: 0.36, z: 2, pose: (k) => M4.chain(M4.t(-0.5 * k, FOIL_Y * k, 0.78 * k), M4.rx(-90 * DEG)) });
      foil.ready.then((ok) => {
        if (!ok || signal.aborted) return;
        const ar = parseFloat(foil.el.style.getPropertyValue('--cx-foil-ar')) || 4;
        foilPlane.h = Math.min(0.5, 1 / ar);
        foilPlane.place();
      });
      if (document.fonts) ctx.listen(document.fonts, 'loadingdone', () => foil.refresh());
    }

    /* ---- the balloons: one standing card per reason on the north panel ---- */
    const balloons = spots.map((sp, i) => {
      const unitH = sp.rest + HEAD;
      const el = h('div', { class: 'bl-unit' });
      el.innerHTML = springSvg(sp.rest); // our own art
      const head = h('div', { class: 'bl-head' });
      const wob = h('div', { class: 'bl-wob' });
      wob.innerHTML = balloonSvg(sp.color); // our own art; the chit's words go in below as text
      const chitText = wob.querySelector('.bl-chit__text');
      chitText.textContent = chitCover(reasons[i], 12);
      head.appendChild(wob);
      el.appendChild(head);
      const spring = el.querySelector('.bl-spring');
      Object.assign(spring.style, { height: `${((sp.rest + 0.006) / unitH) * 100}%` });
      Object.assign(head.style, { height: `${(HEAD / unitH) * 100}%`, bottom: `${((sp.rest - 0.018) / unitH) * 100}%` });
      head.style.setProperty('--bob-d', `${sp.bob[0].toFixed(2)}s`);
      head.style.setProperty('--bob-delay', `${sp.bob[1].toFixed(2)}s`);
      wob.style.transform = `rotate(${sp.tilt.toFixed(2)}deg)`;
      const arch = total === 1 ? 1 : 1 - ((i / (total - 1)) * 2 - 1) ** 2;
      const plane = room.plane({ el, w: UNIT_W, h: unitH, z: 8 + Math.round(arch * 3), hinge: (k) => M4.t((sp.x - UNIT_W / 2) * k, sp.y * k), angle: reduced ? -90 : -4 });
      el.style.visibility = 'hidden';
      const btn = h('button', { class: 'bl-balloon', type: 'button' });
      buttons.appendChild(btn);
      return { ...sp, el, head, wob, spring, plane, btn, text: reasons[i], up: false, popped: false };
    });
    room.onLayout((cam) => {
      for (const b of balloons) {
        const c = cam.proj(b.x, b.y, b.rest + R);
        const size = Math.max(56, 2 * R * cam.k * c.s * 1.06);
        Object.assign(b.btn.style, { left: `${(c.x - size / 2).toFixed(1)}px`, top: `${(c.y - size / 2).toFixed(1)}px`, width: `${size.toFixed(1)}px`, height: `${size.toFixed(1)}px` });
      }
      stage.style.setProperty('--bl-cap-bottom', `${Math.round(cap.offsetTop + cap.offsetHeight)}px`);
      placeLeader();
    });
    const remaining = balloons.slice();
    const slipList = [];
    /** The chits' first words: as large as fits their paper (124 of 130 units), never squashed. */
    function fitChits() {
      for (const b of balloons) {
        const tx = b.wob.querySelector('.bl-chit__text');
        tx.style.fontSize = '';
        let fs = 25;
        try {
          const w = tx.getComputedTextLength();
          if (w > 124) fs = Math.max(14, Math.floor((25 * 124) / w));
        } catch { /* not laid out yet */ }
        tx.style.fontSize = `${fs}px`;
      }
    }
    requestAnimationFrame(() => { if (!signal.aborted) fitChits(); });
    if (document.fonts) {
      ctx.listen(document.fonts, 'loadingdone', fitChits);
      document.fonts.ready.then(() => { if (!signal.aborted) fitChits(); }, () => {});
    }
    render();
    ctx.onLang(() => render());
    animate(cap, [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 120, easing: EZ.enter });

    /* ---- the slips: laid on a pile as they come, spread out as a list at the end ---- */
    function placeLeader() {
      if (!leaderFor || !room.cam) { leader.style.opacity = '0'; return; }
      const { slip, b } = leaderFor;
      const sr = stage.getBoundingClientRect();
      const r = slip.el.getBoundingClientRect();
      const end = room.cam.proj(b.chit.x, b.chit.y, 0);
      const phone = room.W < 768;
      const start = phone ? { x: r.left - sr.left + r.width / 2, y: r.top - sr.top } : { x: r.right - sr.left, y: r.top - sr.top + r.height / 2 };
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const len = Math.hypot(dx, dy);
      Object.assign(leader.style, { left: `${start.x}px`, top: `${start.y}px`, width: `${len.toFixed(1)}px`, transform: `rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`, opacity: '1' });
    }
    function addSlip(b, n) {
      const label = h('span', { class: 'bl-slip__label' });
      const text = h('p', { class: 'bl-slip__text', text: b.text });
      const el = h('article', { class: 'bl-slip', attrs: { role: 'listitem' } }, label, text);
      el.style.setProperty('--tilt', `${slipTilt[n - 1].toFixed(2)}deg`);
      const slip = { el, label, n, b };
      slipList.push(slip);
      label.textContent = t('balloons.label', { n });
      for (const s of slipList) s.el.style.setProperty('--age', String(slipList.length - slipList.indexOf(s) - 1));
      slips.appendChild(el);
      slips.classList.add('has-slips');
      if (!reduced) animate(el, [{ opacity: 0, transform: 'translateY(4px) rotate(var(--tilt))' }, { opacity: 1, transform: 'translateY(0) rotate(var(--tilt))' }], { duration: 320, easing: EZ.enter, fill: 'none' });
      leaderFor = { slip, b };
      leader.classList.remove('is-in');
      requestAnimationFrame(() => { if (signal.aborted) return; placeLeader(); leader.classList.add('is-in'); });
    }

    /* ---- popping ---- */
    let popped = 0;
    let done = false;
    let lastVia = 'pointer';
    let resolveAll;
    const allPopped = new Promise((r) => { resolveAll = r; });

    /** A dome half: a two-faced disc plane that tumbles from the balloon onto the panel. */
    function half(b, which) {
      const land = which === 'front' ? b.front : b.back;
      const el = h('div', { class: 'bl-half' });
      const out = domeFace(b.color, false);
      const ins = domeFace(b.color, true);
      // the face toward the viewer first: the front dome shows its outside, the back one its inside
      if (which === 'front') el.append(out, ins); else el.append(ins, out);
      // which face ends up: the front dome tips toward the viewer (outside down, unless it flips over);
      // the back one falls back (inside up)
      const endA = which === 'front' ? (land.flip ? -270 : -90) : 90;
      const zc = b.rest + R;
      const pose = (tt, k) => {
        const e = tt;
        const x = lerp(b.x, land.x, smooth(Math.min(1, e * 1.1)));
        const y = lerp(b.y + (which === 'front' ? 0.012 : -0.012), land.y, smooth(Math.min(1, e * 1.1)));
        const z = Math.max(0.004, zc * (1 - e * e) + 0.004 * e * e + 0.03 * 4 * e * (1 - e));
        const a = endA * smooth(Math.min(1, e * 1.05));
        return M4.chain(M4.t(x * k, y * k, z * k), M4.rz(land.spin * e * DEG), M4.rx((-90 + a) * DEG), M4.t(-R * k, -R * k));
      };
      const p = room.plane({ el, w: 2 * R, h: 2 * R, z: which === 'front' ? 13 : 4, pose: (k) => pose(1, k) });
      el.style.transformStyle = 'preserve-3d';
      if (reduced) return Promise.resolve();
      const N = 7;
      const frames = [];
      for (let j = 0; j <= N; j++) frames.push({ transform: room.css(pose(j / N, room.cam.k)), offset: (j / N) * 0.82 });
      // a small bounce on landing
      const land1 = pose(1, room.cam.k);
      const bump = (deg, dz) => room.css(M4.mul(M4.t(0, 0, dz * room.cam.k), M4.mul(land1, M4.chain(M4.t(R * room.cam.k, R * room.cam.k), M4.rx(deg * DEG), M4.t(-R * room.cam.k, -R * room.cam.k)))));
      frames.push({ transform: bump(which === 'front' ? 7 : -7, 0.008), offset: 0.9 }, { transform: bump(0, 0), offset: 1 });
      return p.el.animate(frames, { duration: which === 'front' ? 640 : 700, easing: 'linear', fill: 'none' }).finished.catch(() => {});
    }

    /** The chit: a folded rag slip that flutters down in front of the spring, lands and opens on its fold. */
    /**
     * A chit's paper (the reason across its fold, the first words on its cover), painted and encoded as
     * images in idle time once the balloons stand, so a pop only lays out three ready images.
     */
    function prepareChit(b) {
      if (b.chitArt || signal.aborted || !room.cam) return;
      const scale = Math.max(0.8, Math.min(3, (room.cam.k * Math.min(2, window.devicePixelRatio || 1) * 1.6) / 1000));
      const art = paintChit(b.text, chitCover(b.text), scale);
      b.chitArt = { canvases: art, urls: null };
      const keys = ['bottom', 'top', 'cover'];
      Promise.all(keys.map((k) => new Promise((resolve) => { if (art[k].toBlob) art[k].toBlob(resolve, 'image/png'); else resolve(null); }))).then((blobs) => {
        if (signal.aborted || blobs.some((x) => !x)) return;
        const urls = blobs.map((x) => URL.createObjectURL(x));
        ctx.cleanup(() => { for (const u of urls) URL.revokeObjectURL(u); });
        b.chitArt.urls = Object.fromEntries(keys.map((k, i) => [k, urls[i]]));
      });
    }
    function leafEl(b, key, cls) {
      const art = b.chitArt;
      if (art && art.urls) {
        const img = new Image();
        img.className = cls;
        img.alt = '';
        img.draggable = false;
        img.src = art.urls[key];
        return img;
      }
      const src = art.canvases[key];
      const cv = h('canvas', { class: cls });
      cv.width = src.width;
      cv.height = src.height;
      cv.getContext('2d').drawImage(src, 0, 0);
      return cv;
    }
    function chit(b) {
      prepareChit(b);
      const el = h('div', { class: 'bl-chitp' });
      const a = leafEl(b, 'bottom', 'bl-leaf bl-leaf--a');
      const leafB = h('div', { class: 'bl-leaf bl-leaf--b' });
      const bFront = leafEl(b, 'top', 'bl-leaf__face');
      const bBack = leafEl(b, 'cover', 'bl-leaf__face is-back');
      leafB.append(bFront, bBack);
      el.append(a, leafB);
      const c = b.chit;
      const z0 = b.rest + 2 * R + 0.07;
      const pose = (tt, k) => {
        const e = smooth(tt);
        const x = lerp(b.x, c.x, e) + Math.sin(tt * Math.PI * 2) * c.drift;
        const y = lerp(b.y + 0.004, c.y, e);
        const z = lerp(z0, 0.003, Math.min(1, tt * tt * 1.15 + tt * 0.2));
        const yaw = c.yaw * tt + Math.sin(tt * Math.PI * 3) * 16 * (1 - tt);
        const tip = lerp(-90, 0, Math.min(1, smooth(tt * 1.08)));
        return M4.chain(M4.t(x * k, y * k, z * k), M4.rz(yaw * DEG), M4.rx(tip * DEG), M4.t((-CHIT.w / 2) * k, 0));
      };
      const p = room.plane({ el, w: CHIT.w, h: CHIT.h, z: 14, pose: (k) => pose(1, k) });
      el.style.transformStyle = 'preserve-3d';
      if (reduced) { leafB.style.transform = 'rotateX(0deg)'; return Promise.resolve(); }
      leafB.style.transform = 'rotateX(-178deg)'; // folded over onto the lower leaf, its cover up
      const N = 8;
      const frames = [];
      for (let j = 0; j <= N; j++) frames.push({ transform: room.css(pose(j / N, room.cam.k)) });
      return p.el.animate(frames, { duration: 760, easing: 'linear', fill: 'none' }).finished.catch(() => {}).then(async () => {
        if (signal.aborted) return;
        ctx.audio.sfx('paper');
        await animate(leafB, [{ transform: 'rotateX(-178deg)' }, { transform: 'rotateX(0deg)' }], { duration: 400, easing: EZ.hinge });
      });
    }

    function wobble(b, amount) {
      if (reduced || b.popped || !b.up) return;
      const a = 4 * amount;
      animate(b.wob, [
        { transform: `rotate(${b.tilt}deg)` },
        { transform: `rotate(${b.tilt + a}deg) translateY(-1%)`, offset: 0.2 },
        { transform: `rotate(${b.tilt - a * 0.6}deg)`, offset: 0.45 },
        { transform: `rotate(${b.tilt + a * 0.3}deg)`, offset: 0.7 },
        { transform: `rotate(${b.tilt}deg)` },
      ], { duration: 700, easing: 'ease-out', fill: 'none' });
    }

    async function pop(b, via) {
      if (b.popped || done) return;
      if (!b.up) { b.queued = via; return; }
      b.popped = true;
      lastVia = via;
      const n = ++popped;
      remaining.splice(remaining.indexOf(b), 1);
      const isLast = remaining.length === 0;
      // keyboard users keep their place
      const hadFocus = document.activeElement === b.btn;
      const next = remaining.find((x) => x.up);
      if ((hadFocus || via === 'key') && next) next.btn.focus({ preventScroll: true });
      else if (hadFocus) b.btn.blur();
      b.btn.remove();
      clearHint();
      if (!isLast) armHint(7000);
      if (reduced) {
        await animate(b.head, [{ opacity: 1 }, { opacity: 0 }], { duration: 250, essential: true });
        ctx.audio.sfx('pop', { pitch: 0.95 });
        b.head.style.visibility = 'hidden';
        half(b, 'front');
        half(b, 'back');
        chit(b);
        addSlip(b, n);
        if (isLast) resolveAll();
        return;
      }
      await animate(b.wob, [{ transform: `rotate(${b.tilt}deg) scale(1)` }, { transform: `rotate(${b.tilt}deg) scale(1.06)` }], { duration: 60, easing: 'ease-in', fill: 'none' });
      if (signal.aborted) return;
      b.head.style.visibility = 'hidden';
      ctx.audio.sfx('pop', { pitch: 0.9 + 0.06 * (n - 1) });
      haptic('pop');
      // the spring, lighter now, gives a little hop
      animate(b.spring, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.06)', offset: 0.3 }, { transform: 'scaleY(0.98)', offset: 0.65 }, { transform: 'scaleY(1)' }], { duration: 520, easing: 'ease-out', fill: 'none' });
      for (const o of balloons) if (o !== b) wobble(o, Math.max(0, 1 - Math.abs(o.i - b.i) * 0.45) * 0.9);
      half(b, 'front');
      half(b, 'back');
      chit(b);
      later(() => addSlip(b, n), 620);
      if (isLast) later(() => resolveAll(), 640);
    }

    for (const b of balloons) {
      ctx.listen(b.btn, 'pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        pop(b, 'pointer');
      });
      ctx.listen(b.btn, 'click', (e) => pop(b, e.detail === 0 ? 'key' : 'pointer'));
    }
    // Enter / Space anywhere (not on another control) pops the next balloon
    ctx.listen(document, 'keydown', (e) => {
      if (done || e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      const b = remaining.find((x) => x.up && !x.queued) || remaining.find((x) => !x.queued);
      if (!b) return;
      e.preventDefault();
      pop(b, 'key');
    });

    /* ---- gesture hint ---- */
    let hintOff = null;
    let hintTimer = 0;
    const clearHint = () => { clearTimeout(hintTimer); if (hintOff) { hintOff(); hintOff = null; } };
    const armHint = (ms) => {
      clearTimeout(hintTimer);
      hintTimer = later(() => {
        const b = remaining.find((x) => x.up);
        if (done || hintOff || !b) return;
        hintOff = ctx.gestureHint(b.btn, 'tap');
      }, ms);
    };
    ctx.cleanup(clearHint);

    /* ---- opening: the back wall folds down, the balloons spring up, the foil rises behind them ---- */
    function standUp(b, delay) {
      later(() => {
        b.el.style.visibility = 'visible';
        b.up = true;
        if (b.queued) later(() => pop(b, b.queued), reduced ? 0 : 420);
        if (reduced) return;
        const frames = [-4, -100, -86, -91, -90].map((a, j) => ({ transform: b.plane.transform(a), offset: [0, 0.55, 0.75, 0.9, 1][j] }));
        b.plane.angle = -90;
        b.plane.place();
        b.plane.el.animate(frames, { duration: 460, easing: EZ.lift, fill: 'none' });
      }, delay);
    }
    if (reduced) {
      await ctx.veil(() => { box.set('N', true); }, PB.rooms.lamp);
      for (const b of balloons) standUp(b, 0);
      if (foil) foil.ready.then((ok) => { if (ok) foil.el.style.opacity = '1'; });
    } else {
      await ctx.sleep(60);
      box.drop('N', { onLand: () => { ctx.audio.sfx('slap', { weight: 0.5 }); haptic('land'); } });
      await ctx.sleep(430);
      balloons.forEach((b, j) => standUp(b, j * 90));
      if (foil) {
        foil.ready.then((ok) => {
          if (!ok || signal.aborted) return;
          animate(foil.el, [{ opacity: 0, transform: 'translateY(18%) scaleY(0.2)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 300, easing: EZ.lift });
          later(() => ctx.audio.sfx('paper'), 360);
        });
      }
    }
    armHint(3000);
    {
      const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 120));
      const queue = balloons.slice();
      const next = () => { const b = queue.shift(); if (!b || signal.aborted) return; idle(() => { try { prepareChit(b); } catch { /* painted at the pop */ } next(); }); };
      later(next, reduced ? 200 : 1400);
    }

    /* ---- the end: the slips laid out as a list, the outro, keep going ---- */
    await untilAbort(allPopped, signal);
    done = true;
    clearHint();
    await ctx.sleep(reduced ? 200 : 700);
    leaderFor = null;
    placeLeader(); // the hairline fades out: the list needs no pointer
    // FLIP: from the pile to the list
    const first = slipList.map((s) => s.el.getBoundingClientRect());
    slips.classList.add('is-list');
    stage.classList.add('bl-ended');
    const last = slipList.map((s) => s.el.getBoundingClientRect());
    if (!reduced) {
      slipList.forEach((s, j) => {
        const dx = first[j].left - last[j].left;
        const dy = first[j].top - last[j].top;
        animate(s.el, [{ transform: `translate(${dx}px, ${dy}px) rotate(var(--tilt))` }, { transform: 'translate(0, 0) rotate(var(--tilt))' }], { duration: 520, delay: j * 70, easing: EZ.settle, fill: 'none' });
      });
    }
    outro = true;
    animate(cap, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' }).then(() => {
      if (signal.aborted) return;
      render();
      animate(cap, [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EZ.enter });
    });
    ctx.audio.sfx('chime', { notes: 2 });
    await ctx.sleep(reduced ? 300 : 900);
    const pressed = ctx.continueButton({ label: () => t('balloons.next') });
    if (lastVia === 'key') {
      const cta = stage.querySelector('.film-cta');
      if (cta) cta.focus({ preventScroll: true });
    }
    await pressed;
  },
};
