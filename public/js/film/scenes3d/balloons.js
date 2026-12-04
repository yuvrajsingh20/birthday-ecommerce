/**
 * Scene 4 · balloons, on the box's north panel (DESIGN §4.6). Verb: pop.
 *
 * The inner north wall folds away behind the cake (it falls as an inverted pendulum and lands with a
 * slap); folded flat against it, one card balloon per reason springs up on its kraft accordion spring,
 * the arch bobbing in the ceiling fan's draft (the only idle motion in the film). Tap a balloon (a DOM
 * .bx-hit.bl-balloon anchored over it): it swells 6 %, splits along its seam with a pop, the halves
 * tumble onto the panel and stay there, and the rag chit that peeked out of the seam flutters down in
 * front of its spring, lands and opens on its crease. A rag slip with the reason (Tiro, ink) is set
 * beside the chit (screens under 380 px: in the lower third, with a 1 px ink leader to the chit).
 * After the last pop the camera pulls back, the slips stack as a list in the lower half, the outro
 * appears, then "Keep going".
 *   foil-balloons: silver foil letters of the first name (or one foil banner) and gold numbers for the
 *   age rise from behind the box's front-left corner as the wall lands, inflate one by one with a
 *   crinkle, and sway on threads tied to the corner. They stay for the finale.
 *
 * Test hooks kept from the classic scene: .bl-balloon (one per unpopped balloon; a popped one leaves
 * the DOM), then .film-cta. Enter/Space on a balloon pops it; Enter/Space anywhere else pops the next.
 * A tap that comes before the balloons stand is kept and pops that balloon as soon as it is up.
 * Reduced motion: the wall is veiled open, nothing bobs, a popped balloon fades (250 ms) and its halves
 * and opened chit are already lying on the panel; the camera cuts.
 */
import { h, prefersReducedMotion, animate, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { haptic } from '../../core/haptics.js';
import { randomFor } from '../../three/random.js';
import { registerScene } from '../../box/film-world.js';
import { createBalloons, BALLOON } from '../../box/parts/balloons.js';
import { createFoilBalloons } from '../../box/parts/foil-balloons.js';
import classicStrings from '../../i18n/scenes/balloons.js';
import strings from '../../i18n/scenes3d/balloons.js';

register(classicStrings);
register(strings);

// The add-on bundle is written by another package: register it when it's there (film lines only).
let addOnsP = null;
function addOnStrings() {
  if (!addOnsP) addOnsP = import('../../i18n/addons.js').then((m) => { if (m && m.default) register(m.default); }).catch(() => {});
  return addOnsP;
}
addOnStrings();

const MAX = 5;
const PORTRAIT = 0.9;   // width / height below which the portrait composition is used (matches the CSS)
const NARROW = 380;     // below this width the slip sits in the lower third with a leader line
// §4.6 starts at centre (0, 0.32, -0.62), radius 0.72, direction (0.1, 0.75, 0.78), the cake in the
// foreground. Tuned: on a phone the frame's width is what binds, so the arch is framed a little closer.
const SHOT = {
  portrait: { center: [0, 0.2, -0.42], radius: 0.56, dir: [0.1, 0.85, 0.72] },
  wide: { center: [0, 0.3, -0.6], radius: 0.66, dir: [0.1, 0.75, 0.78] },
};
// after the last pop: pulled back over the whole panel (halves, open chits, springs), text below
const END = {
  portrait: { center: [0, 0.18, -0.46], radius: 0.74, dir: [0.1, 0.85, 0.7] },
  wide: { center: [0, 0.22, -0.5], radius: 0.86, dir: [0.1, 0.8, 0.72] },
};
const FOIL_HOLD = 1050; // ms the camera stays on the foil after the last one starts to rise (it rises in 950)
const TIME = { drop: 1100, landWait: 900, stagger: 90, foilAfter: 400, foilSpan: 1500, caption: 2400, hint: 3000, rehint: 7000 };

const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';
/**
 * Shadow casters moved on this frame. Called from inside frame callbacks (a part's update, a wall's
 * landing), so it must not wake the loop: stage.start() during a frame schedules a second RAF chain.
 * The loop is awake anyway while anything moves (update() returns true).
 */
const shadowMoved = (fw) => { const sm = fw.scope && fw.scope.renderer && fw.scope.renderer.shadowMap; if (sm) sm.needsUpdate = true; };
const isPortrait = (size) => size.w / Math.max(1, size.h) < PORTRAIT;
const DEVANAGARI = new RegExp('[\\u0900-\\u097F]');
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));

/* ------------------------------------------------------------------ the parts, once per film world */
const built = new WeakMap(); // fw -> Promise<{ bl, foil }>
const foilWanted = (gift) => !!(gift.addOns && gift.addOns['foil-balloons'] && (firstName(gift.recipient) || gift.age));

async function foilFor(fw, gift) {
  if (!foilWanted(gift)) return null;
  if (fw.parts['foil-balloons']) return fw.parts['foil-balloons'];
  const foil = await createFoilBalloons(fw.THREE, fw.kit, {
    name: firstName(gift.recipient),
    age: gift.age,
    tier: fw.scope.tier,
    rand: randomFor(gift, 'foil-balloons'),
    onShadow: () => shadowMoved(fw),
  });
  if (fw.parts['foil-balloons']) { foil.dispose(); return fw.parts['foil-balloons']; }
  fw.keep('foil-balloons', foil);
  return foil;
}

function partsFor(fw, gift) {
  let p = built.get(fw);
  if (p) return p;
  p = (async () => {
    const reasons = (gift.reasons || []).slice(0, MAX);
    const bl = createBalloons(fw.THREE, fw.kit, {
      count: reasons.length,
      texts: reasons,
      panel: fw.box.panel(2, 2),
      board: fw.box.board,
      rand: randomFor(gift, 'balloons'),
      tier: fw.scope.tier,
      onShadow: () => shadowMoved(fw),
    });
    fw.keep('balloons', bl);
    bl.ready().then(() => fw.wake()).catch(() => {}); // the chits repaint once their face has loaded
    let foil = null;
    try { foil = await foilFor(fw, gift); } catch (err) { console.error('[balloons] foil balloons failed', err); }
    return { bl, foil };
  })();
  built.set(fw, p);
  p.catch(() => built.delete(fw));
  return p;
}

/** A bare north panel (no reasons): rag with a 1 cm dabu border print, so the open cross still reads. */
function bareBorder(fw) {
  const T = fw.THREE;
  const object = new T.Group();
  object.name = 'balloons-bare';
  object.position.z = -fw.box.board / 2 - 0.0005;
  object.rotation.x = -Math.PI / 2;
  const deck = new T.Group();
  deck.rotation.y = Math.PI;
  object.add(deck);
  const w = 0.872 - 0.03;
  const d = 0.5 - 0.03;
  const b = 0.1;
  const shape = new T.Shape();
  shape.moveTo(-w / 2, -d / 2); shape.lineTo(w / 2, -d / 2); shape.lineTo(w / 2, d / 2); shape.lineTo(-w / 2, d / 2); shape.closePath();
  const hole = new T.Path();
  hole.moveTo(-w / 2 + b, -d / 2 + b); hole.lineTo(-w / 2 + b, d / 2 - b); hole.lineTo(w / 2 - b, d / 2 - b); hole.lineTo(w / 2 - b, -d / 2 + b); hole.closePath();
  shape.holes.push(hole);
  const geo = new T.ShapeGeometry(shape, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -0.25);
  const mesh = new T.Mesh(geo, fw.kit.dabu);
  mesh.receiveShadow = true;
  deck.add(mesh);
  fw.box.panel(2, 2).add(object);
  return { object, update: () => false, dispose() { geo.dispose(); object.removeFromParent(); } };
}

/** The finished state: the north wall open, every balloon popped, halves on the panel, chits open. */
async function settle(fw, gift) {
  const { bl, foil } = await partsFor(fw, gift);
  fw.box.walls[2][2].rotation.x = Math.PI / 2;
  bl.object.visible = true;
  bl.setCalm(fw.reduced);
  bl.settleAll();
  bl.setBreeze(0);
  if (foil) { foil.settle(); foil.setBreeze(0); }
  fw.shadowDirty();
  fw.renderOnce();
}
/** No reasons: the wall opens bare (paid foil balloons still float at the corner). */
async function settleBare(fw, gift) {
  fw.box.walls[2][2].rotation.x = Math.PI / 2;
  if (!fw.parts['balloons-bare'] && !fw.parts.balloons) fw.keep('balloons-bare', bareBorder(fw));
  const foil = await foilFor(fw, gift);
  if (foil) { foil.settle(); foil.setBreeze(0); }
  fw.shadowDirty();
  fw.renderOnce();
}
registerScene('balloons', { settle, settleBare, plays: (gift) => (gift.reasons || []).length > 0 });

/* ------------------------------------------------------------------ the scene */
export default {
  id: 'balloons',
  backdrop: 'none',
  chrome: 'dark',

  shouldPlay(gift) {
    return gift.reasons.length > 0;
  },

  preload(gift, ctx) {
    addOnStrings();
    // Only when the previous scene is a 3D one (the world is up): the balloons fold flat against the
    // north wall now (out of sight), and their shaders compile before the wall falls, not on it.
    if (!document.querySelector('.film.has-3d')) return;
    ctx.world().then((fw) => partsFor(fw, ctx.gift || gift).then(({ bl, foil }) => {
      if (fw.isDone('balloons')) return;
      bl.flatten();
      bl.object.visible = true;
      if (foil) foil.settle();
      const p = fw.precompile();
      bl.object.visible = false;
      if (foil) foil.hide();
      return p;
    })).catch(() => {});
  },

  async play(stage, ctx) {
    const reduced = prefersReducedMotion();
    const gift = ctx.gift;
    const reasons = gift.reasons.slice(0, MAX);
    const total = reasons.length;
    if (!total) return;

    const fw = await ctx.world();
    await fw.catchUp('balloons');
    fw.ensureState({ lidOff: true, open: [0, 1], inner: [] });
    const s = await ctx.three();
    addOnStrings();
    const T = fw.THREE;
    const { bl, foil } = await partsFor(fw, gift);
    if (ctx.signal.aborted) throw abortError();
    stage.classList.add('bl3');

    /* ---------- a fresh start: the wall stands, the balloons lie folded flat against it */
    const wall = fw.box.walls[2][2];
    if (wall.rotation.x > 0.01) wall.rotation.x = 0;
    bl.setCalm(reduced);
    bl.flatten();
    bl.object.visible = false;
    bl.setBreeze(reduced ? 0 : 1);
    if (foil) { foil.hide(); foil.setBreeze(reduced ? 0 : 1); }
    fw.world.setTime('lamp');
    fw.world.setWindow(0);
    ctx.audio.ambience('fan');
    fw.shadowDirty();

    /* ---------- DOM: caption, the balloons' buttons, the slips */
    const title = h('h2', { class: 'bx-caption__title' });
    const sub = h('p', { class: 'bx-caption__sub' });
    const caption = h('div', { class: 'bx-caption bl3-caption' }, title, sub);
    const art = h('p', { class: 'bl3-sr' });
    const hitsEl = h('div', { class: 'bl3-hits' });
    const btns = reasons.map(() => h('button', { class: ['bx-hit', 'bl-balloon'], type: 'button' }));
    hitsEl.append(...btns);
    const slipsEl = h('div', { class: 'bl3-slips', attrs: { role: 'list' } });
    const leader = h('span', { class: 'bl3-leader', attrs: { 'aria-hidden': 'true' } });
    leader.hidden = true;
    stage.append(art, caption, hitsEl, slipsEl, leader);
    btns.forEach((b, i) => s.anchor(b, bl.hits[i], { size: BALLOON.radius * 2, minPx: 56 }));

    const slips = []; // { el, label, n, i }
    let live = null;
    let listMode = false;
    let outro = false;
    const foilVars = { name: firstName(gift.recipient), age: gift.age || '' };
    const render = () => {
      title.textContent = outro ? ctx.t('balloons3d.outro', { n: total }) : ctx.t('balloons.title');
      sub.textContent = ctx.t('balloons3d.sub', { n: total });
      sub.hidden = outro;
      btns.forEach((b, i) => b.setAttribute('aria-label', ctx.t('balloons.popAria', { n: i + 1 })));
      for (const r of slips) r.label.textContent = ctx.t('balloons3d.label', { n: r.n });
      slipsEl.setAttribute('aria-label', ctx.t('balloons3d.list'));
      art.textContent = ctx.t('balloons3d.art', { n: total }) + (foil && foil.count ? ` ${ctx.t('balloons3d.foil', foilVars)}` : '');
      placeLive();
    };

    /* ---------- framing: the subject fits the room the text leaves */
    const rel = (el) => { const r = el.getBoundingClientRect(); const sr = stage.getBoundingClientRect(); return { top: r.top - sr.top, bottom: r.bottom - sr.top, left: r.left - sr.left, right: r.right - sr.left }; };
    const captionBottom = () => (caption.isConnected ? rel(caption).bottom : 0);
    const listTop = () => (slipsEl.isConnected && listMode ? rel(slipsEl).top : Infinity);
    const safe = (which) => (size) => {
      const W = size.w;
      const H = size.h;
      if (isPortrait(size)) {
        const top = Math.round(Math.max(captionBottom() + 10, H * 0.15));
        if (which === 'end') return { top, bottom: Math.round(Math.max(H * 0.42, H - listTop() + 12)), left: 6, right: 6 };
        return { top, bottom: Math.round(W < NARROW ? H * 0.34 : H * 0.05), left: 6, right: 6 };
      }
      if (which === 'end') return { top: Math.round(H * 0.06), bottom: Math.round(H * 0.08), left: Math.round(Math.min(W * 0.44, 640)), right: Math.round(W * 0.03) };
      if (which === 'foil') return { top: Math.round(H * 0.1), bottom: Math.round(H * 0.08), left: Math.round(Math.min(W * 0.3, 440)), right: Math.round(W * 0.06) };
      return { top: Math.round(H * 0.07), bottom: Math.round(H * 0.07), left: Math.round(Math.min(W * 0.34, 500)), right: Math.round(W * 0.03) };
    };
    const shotFor = (which, size = s.size) => {
      const c = which === 'end' ? END : SHOT;
      const p = isPortrait(size) ? c.portrait : c.wide;
      const center = new T.Vector3(...p.center);
      // the foil floats off the front-left corner: keep it wholly out of a phone's pulled-back frame
      if (which === 'end' && foil && foil.count && isPortrait(size)) center.x += 0.14;
      return { center, radius: p.radius, dir: new T.Vector3(...p.dir), safe: safe(which) };
    };
    // the foil cluster at the box's front-left corner (no frame can hold it and the arch at once)
    const foilShot = () => {
      const b = foil.bounds();
      const c = b.center.clone();
      c.y -= 0.08;
      const r = b.radius + 0.06;
      // low, from the front: the foil stands against the dark room, its threads running down to the corner
      return { center: c, radius: r, dir: new T.Vector3(0.16, 0.3, 0.94), safe: safe('foil') };
    };
    let which = 'arch';
    let portrait = isPortrait(s.size);
    s.onResize((size) => {
      if (isPortrait(size) === portrait) return;
      portrait = isPortrait(size);
      fw.frame(which === 'foil' && foil ? foilShot() : shotFor(which, size), { duration: 700 });
    });

    /* ---------- the slip beside its chit (or in the lower third, with a leader) */
    const pos = {};
    function drawLeader(x1, y1, x2, y2) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 6) { leader.hidden = true; return; }
      leader.hidden = false;
      leader.style.height = `${len.toFixed(1)}px`;
      leader.style.transform = `translate(${x1.toFixed(1)}px, ${y1.toFixed(1)}px) rotate(${(Math.atan2(dy, dx) * 180 / Math.PI - 90).toFixed(2)}deg)`;
    }
    function placeLive() {
      if (!live || listMode) return false;
      const size = s.size;
      const anchor = bl.chitAnchors[live.i];
      s.toScreen(anchor, pos);
      const el = live.el;
      if (size.w < NARROW) {
        const r = rel(el);
        drawLeader(pos.x, pos.y, clampN(pos.x, r.left + 14, r.right - 14), r.top + 2);
        return false;
      }
      leader.hidden = true;
      const w = el.offsetWidth;
      const hgt = el.offsetHeight;
      const ppu = s.pixelsPerUnit(anchor);
      const half = ppu * BALLOON.chit.w * 0.5;
      const gap = half + 10;
      const top = captionBottom() + 8;
      let x;
      let y;
      if (pos.x + gap + w <= size.w - 12) { x = pos.x + gap; y = pos.y - hgt / 2; } // beside, to the right
      else if (pos.x - gap - w >= 12) { x = pos.x - gap - w; y = pos.y - hgt / 2; } // beside, to the left
      else { x = clampN(pos.x - w / 2, 12, size.w - w - 12); y = pos.y + ppu * BALLOON.chit.h * 0.45 + 8; } // below it
      x = clampN(x, 12, Math.max(12, size.w - w - 12));
      y = clampN(y, top, Math.max(top, size.h - hgt - 12));
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      return false;
    }
    s.onFrame(() => placeLive());
    s.onResize(() => placeLive());

    render();
    ctx.onLang(render);

    /* ---------- gesture hint after a quiet while */
    let hintTimer = 0;
    let hintOff = null;
    let ended = false;
    const popped = new Array(total).fill(false);
    const clearHint = () => { clearTimeout(hintTimer); hintTimer = 0; if (hintOff) { hintOff(); hintOff = null; } };
    const armHint = (ms) => {
      clearHint();
      hintTimer = setTimeout(() => {
        const b = btns.find((x, j) => !popped[j]);
        if (!ended && !ctx.signal.aborted && b && b.isConnected) hintOff = ctx.gestureHint(b, 'tap');
      }, ms);
    };
    ctx.cleanup(clearHint);

    /* ---------- popping (concurrent pops are fine; a pop never blocks the next tap) */
    let standingResolve = null;
    const standing = new Promise((r) => { standingResolve = r; });
    let order = 0;
    let finished = 0;
    let lastVia = 'pointer';
    let resolveAll = null;
    const allPopped = new Promise((r) => { resolveAll = r; });

    function showSlip(i, n) {
      const label = h('span', { class: 'bx-slip__label' });
      const text = h('p', { class: ['bx-slip__text', DEVANAGARI.test(reasons[i]) && 'is-deva'], text: reasons[i] });
      const el = h('div', { class: 'bx-slip bl3-slip', attrs: { role: 'listitem' } }, label, text);
      label.textContent = ctx.t('balloons3d.label', { n });
      const rec = { el, label, n, i };
      slips.push(rec);
      // keep the DOM (and the final list) in the order they were found
      const after = slips.filter((r) => r.n > n).map((r) => r.el).find((x) => x.isConnected);
      slipsEl.insertBefore(el, after || null);
      if (live) {
        const old = live.el;
        old.classList.remove('is-live');
        old.classList.add('is-past');
      }
      live = rec;
      el.classList.add('is-live');
      placeLive();
    }

    async function runPop(i, n) {
      await standing;
      const wait = bl.upIn(i);
      if (wait > 0 && Number.isFinite(wait)) await ctx.sleep(wait);
      const res = bl.pop(i, { reduced });
      if (res) {
        if (reduced) {
          ctx.audio.sfx('pop', { pitch: 0.92 + 0.07 * (n - 1) });
          haptic('pop');
          fw.shadowDirty();
          await ctx.sleep(BALLOON.fadeMs);
        } else {
          await ctx.sleep(BALLOON.swellMs);
          ctx.audio.sfx('pop', { pitch: 0.92 + 0.07 * (n - 1) });
          haptic('pop');
          fw.shadowDirty();
          if (foil) foil.nudge(0.4);
          await ctx.sleep(Math.max(0, res.chit.unfoldsIn - BALLOON.swellMs));
          ctx.audio.sfx('paper');
          await ctx.sleep(BALLOON.unfoldMs);
        }
      }
      showSlip(i, n);
      finished++;
      if (finished >= total) resolveAll();
    }

    function requestPop(i, via) {
      if (popped[i] || ended) return;
      popped[i] = true;
      lastVia = via;
      const n = ++order;
      clearHint();
      const btn = btns[i];
      const hadFocus = document.activeElement === btn;
      const next = btns.find((b, j) => !popped[j]);
      // keyboard users keep their place: focus moves on before this button leaves
      if ((hadFocus || via === 'key') && next) { try { next.focus({ preventScroll: true }); } catch { /* ignore */ } } else if (hadFocus) btn.blur();
      btn.remove();
      if (next) armHint(TIME.rehint);
      runPop(i, n).catch(() => {});
    }

    btns.forEach((b, i) => {
      // pop on press for mouse and touch (it feels instant); click covers keyboard and assistive tech
      ctx.listen(b, 'pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        requestPop(i, 'pointer');
      });
      ctx.listen(b, 'click', (e) => requestPop(i, e.detail === 0 ? 'key' : 'pointer'));
    });
    // Enter / Space anywhere (not on another control) pops the next balloon
    ctx.listen(document, 'keydown', (e) => {
      if (ended || e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      const j = popped.findIndex((p) => !p);
      if (j < 0) return;
      e.preventDefault();
      requestPop(j, 'key');
    });

    /* ---------- 1. the camera leans toward the north wall */
    fw.frame(shotFor('arch'), { duration: 1400 });

    /* ---------- 2. the wall folds away behind the cake; the balloons spring up */
    let foilTimes = [];
    const raiseFoil = () => {
      if (!foil || !foil.count) return;
      foilTimes = foil.rise({ stagger: Math.min(380, TIME.foilSpan / foil.count), at: TIME.foilAfter });
      // a crinkle as each one fills
      (async () => {
        let t = 0;
        for (const at of foilTimes) {
          await ctx.sleep(Math.max(0, at - t));
          t = at;
          ctx.audio.sfx('paper');
        }
      })().catch(() => {});
    };
    const t0 = performance.now();
    if (reduced) {
      // no travel: a veil opens the wall; with foil, a cut to it and a cut back to the arch
      const withFoil = !!(foil && foil.count);
      await ctx.sleep(300);
      await ctx.veil(() => {
        wall.rotation.x = Math.PI / 2;
        bl.object.visible = true;
        bl.standAll({ calm: true });
        if (foil) foil.settle();
        if (withFoil) { which = 'foil'; fw.frame(foilShot(), { cut: true }); }
        fw.shadowDirty();
        fw.renderOnce();
      }, fw.roomColor());
      standingResolve();
      if (withFoil) {
        await ctx.sleep(1800);
        which = 'arch';
        fw.frame(shotFor('arch'), { cut: true });
      }
      armHint(TIME.hint);
    } else {
      await ctx.sleep(TIME.drop);
      bl.object.visible = true;
      let landedResolve = null;
      const landed = new Promise((r) => { landedResolve = r; });
      fw.box.drop(2, {
        order: [2],
        gravity: 26,
        damping: 0.6,
        onLand: () => {
          ctx.audio.sfx('slap', { weight: 0.5 });
          haptic('land');
          fw.rig.shake(0.003);
          shadowMoved(fw);
          landedResolve();
        },
      }).then(() => landedResolve());
      // progression never waits on the GPU: a slow device still gets its balloons after a while
      await Promise.race([landed, ctx.sleep(TIME.landWait)]);
      bl.standAll({ stagger: TIME.stagger });
      standingResolve();
      raiseFoil();
      if (foil && foil.count) {
        // the camera leans toward the corner while the foil rises and fills, then back to the arch
        which = 'foil';
        fw.frame(foilShot(), { duration: 1000 });
        const back = Math.max(...foilTimes, 0) + FOIL_HOLD;
        (async () => {
          await ctx.sleep(back);
          if (which === 'foil') { which = 'arch'; fw.frame(shotFor('arch'), { duration: 1200 }); }
          await ctx.sleep(1200);
          if (!popped.some(Boolean)) armHint(TIME.hint);
        })().catch(() => {});
      } else if (!popped.some(Boolean)) armHint(TIME.hint);
    }

    /* ---------- 3. the caption */
    const capAt = TIME.caption - (performance.now() - t0);
    if (capAt > 0) await ctx.sleep(reduced ? 0 : capAt);
    caption.classList.add('is-in');

    /* ---------- 4. pops, until the last chit lies open */
    const aborted = new Promise((_, reject) => {
      const fail = () => reject(abortError());
      if (ctx.signal.aborted) { fail(); return; }
      ctx.signal.addEventListener('abort', fail, { once: true });
      ctx.cleanup(() => ctx.signal.removeEventListener('abort', fail));
    });
    aborted.catch(() => {});
    await Promise.race([allPopped, aborted]);
    ended = true;
    clearHint();
    await ctx.sleep(reduced ? 300 : 700);

    /* ---------- 5. pull back; the slips become a list; the outro; Keep going */
    await animate(caption, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' });
    outro = true;
    listMode = true;
    leader.hidden = true;
    render();
    // wide screens: the list hangs from under the title (the CSS reads this)
    stage.style.setProperty('--bl3-list-top', `${Math.round(captionBottom() + 18)}px`);
    for (const r of slips) { r.el.style.transform = ''; r.el.classList.remove('is-live', 'is-past'); }
    slipsEl.classList.add('is-list');
    animate(caption, [{ opacity: 0, translate: '0 2px' }, { opacity: 1, translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    slips.slice().sort((a, b) => a.n - b.n).forEach((r, k) => {
      animate(r.el, [{ opacity: 0, translate: '0 2px' }, { opacity: 1, translate: '0 0' }], { duration: 320, delay: k * 90, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' });
    });
    which = 'end';
    fw.frame(shotFor('end'), { duration: 1200 });
    ctx.audio.sfx('success');
    await ctx.sleep(reduced ? 300 : 1200);
    const pressed = ctx.continueButton({ label: () => ctx.t('balloons.next') });
    if (lastVia === 'key') {
      const cta = stage.querySelector('.film-cta');
      if (cta) { try { cta.focus({ preventScroll: true }); } catch { /* ignore */ } }
    }
    await pressed;

    // the panel keeps everything just as it lies; the loop may sleep once the foil has settled
    bl.settleAll();
    bl.setBreeze(0);
    if (foil) foil.setBreeze(0);
    fw.shadowDirty();
    fw.markDone('balloons');
  },
};

/** For look-dev and tests: the scene's building blocks. */
export const internals = { partsFor, settle, settleBare, SHOT, END };
