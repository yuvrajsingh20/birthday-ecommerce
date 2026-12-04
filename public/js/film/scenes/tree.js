/**
 * Classic scene 2, "The bloom" (scene id: tree, verb: watch-bloom-tap). Spec §4.4, told in paper (§4.12
 * "Classic in paper"): the 3D film's story with CSS 3D paper (../classic-box.js), no WebGL.
 *
 * The lidless box (its lid lying lining-up beside it, where scene 1 left it) seen from a higher 3/4 view:
 * the camera rises from the lid to the box. The four outer kraft walls fall outward in a 90 ms cascade,
 * showing their dabu insides (a slap on each landing), then the four jaali walls fall slowly (about 1.2 s)
 * while their lattice's shadow sweeps across the floor; the recipient's first name, die-cut from sindoor
 * card, stands up on the far middle panel as it lands (a V-fold). A rag strip at the lower left (a deckle
 * top across the foot of the screen on phones): "It's officially your day", "Happy Birthday, {name}" and the
 * age line. A chime; then a tap goes on. An early tap snaps everything to the open box.
 *
 * Timeline (ms from the box being shown): camera 0–1200 · outer walls 1200 (land 1.8–2.1 s) · jaali walls 2300 (land
 * 3.5–3.9 s, name up) · strip 3900 · tap hint 2 s later. Reduced motion: a cross-fade (veil) from the
 * lidless box to the open box with the name standing; the strip; the tap.
 */
import { h, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/tree.js';
import { haptic } from '../../core/haptics.js';
import { ensureFont } from '../../three/text.js';
import { FONTS } from '../../box/label.js';
import { createPaperBox, lidSpot } from '../classic-box.js';

register(strings);

const SHOT_OPEN = { tilt: 41, yaw: 26 };
const TL = { camera: 1200, outer: 1200, jaali: 2300, strip: 3900, tap: 2000 };

/** Where the open box goes on this stage, clear of the strip (stage px). */
function openRect(stage, strip) {
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const sr = strip.getBoundingClientRect();
  const st = stage.getBoundingClientRect();
  const stripTop = sr.top - st.top;
  const stripRight = sr.right - st.left;
  if (W / H >= 1.25 && H < 560) {        // landscape phone: the strip lower left, the box to its right
    return { rect: { left: Math.min(W * 0.5, stripRight + 8), top: 48, width: W - Math.min(W * 0.5, stripRight + 8) - 12, height: H - 48 - 12 }, align: [0.5, 0.5], zoom: 1.04 };
  }
  if (W >= 768 && W / H >= 0.9) {        // desktop: the open box above the strip and right of its edge, off-centre
    return { rect: { left: W * 0.2, top: 70, width: W * 0.77, height: Math.max(240, stripTop - 70 - 12) }, align: [0.62, 0.5], zoom: 1 };
  }
  // phones: the strip owns the foot of the screen; the arm tips may bleed off the sides
  return { rect: { left: 6, top: 70, width: W - 12, height: Math.max(180, stripTop - 70 - 6) }, align: [0.5, 0.55], zoom: 1.1 };
}

export default {
  id: 'tree',
  backdrop: 'none',
  chrome: 'dark',

  preload() {
    // the name card is cut from the name in Eczar 800 (a canvas): have the face in by then
    ensureFont(`800 120px ${FONTS.display}`, 'Aa अ').catch(() => {});
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const guard = (p) => new Promise((resolve, reject) => {
      if (signal.aborted) { reject(abortError()); return; }
      const onAbort = () => reject(abortError());
      signal.addEventListener('abort', onAbort, { once: true });
      Promise.resolve(p).then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
        (e) => { signal.removeEventListener('abort', onAbort); reject(e); });
    });

    /* ---------------- the box, as scene 1 left it: untied, the lid lying lining-up beside it */
    const name = ctx.names.toFirst;
    const spot = lidSpot(stage.clientWidth, stage.clientHeight);
    const box = createPaperBox({ gift: ctx.gift, lang: ctx.lang(), popup: name, tie: false, lid: spot });
    ctx.cleanup(() => box.dispose());

    /* ---------------- DOM: the strip waits (laid out, invisible) so the shot can keep clear of it */
    const eyebrow = h('p', { class: 'tr-strip__eyebrow' });
    const title = h('h2', { class: 'tr-strip__title' });
    const sub = h('p', { class: 'tr-strip__sub' });
    const strip = h('div', { class: 'tr-strip' }, eyebrow, title, sub);
    const art = h('p', { class: 'tr-sr' });
    stage.append(box.el, art, strip);
    const renderText = () => {
      eyebrow.textContent = ctx.t('tree.eyebrow');
      title.textContent = name ? ctx.t('tree.title', { name }) : ctx.t('tree.titleNoName');
      sub.textContent = ctx.gift.age ? ctx.t('tree.age', { n: ctx.gift.age }) : ctx.t('tree.noAge');
      art.textContent = ctx.t('tree.art');
    };
    renderText();

    const viewOpen = () => {
      const { rect, align, zoom } = openRect(stage, strip);
      return box.frame({ ...SHOT_OPEN, fit: 'open', rect, align, zoom, focus: [0, -0.1, 0.2] });
    };
    ctx.onLang((l) => { renderText(); box.setLang(l); });
    ctx.listen(window, 'resize', () => box.setView(viewOpen()));

    /* ---------------- an early tap (or Enter/Space) snaps to the open box */
    let resolveFF;
    const ff = new Promise((res) => { resolveFF = res; });
    let fastForwarded = false;
    const early = () => { if (!fastForwarded) { fastForwarded = true; resolveFF(); } };
    const offClick = ctx.listen(stage, 'click', early);
    const offKey = ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
      const el = e.target;
      if (el && el.closest && el.closest('button, a, input, textarea, select')) return;
      e.preventDefault();
      early();
    });
    const stopEarly = () => { offClick(); offKey(); };

    try { const pr = ctx.audio.playMusic('theme'); if (pr && pr.catch) pr.catch(() => {}); } catch { /* sound is a bonus */ }
    await guard(box.ready);

    const showStrip = () => {
      if (strip.classList.contains('is-in')) return;
      strip.classList.add('is-in');
      ctx.audio.sfx('chime', { notes: 2 });
    };
    const openNow = () => {
      box.finish();
      box.setOpen(0, 1);
      box.setOpen(1, 1);
      box.setView(viewOpen());
    };

    if (reduced) {
      box.setView(box.lidShot());
      box.el.style.opacity = '1';
      await ctx.sleep(500);
      await ctx.veil(async () => { openNow(); }, '#21150E');
      stopEarly();
      showStrip();
      await ctx.tapAnywhere({ delay: TL.tap });
      return;
    }

    /* ---------------- the opening (its clock starts as the box is shown: the camera move comes first) */
    const t0 = performance.now();
    const at = (ms) => Promise.race([ctx.sleep(Math.max(0, t0 + ms - performance.now())), ff]);
    // 0–1.2 s: the camera rises from the lid (where scene 1 ended) to the whole box
    box.setView(box.lidShot());
    fadeIn(box.el, 420);
    const camMove = box.setView(viewOpen(), { duration: TL.camera, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });
    let quiet = false;
    box.onPaper(() => { if (!quiet) ctx.audio.sfx('paper'); });

    await at(TL.outer);
    let outer = Promise.resolve();
    let middle = Promise.resolve();
    if (!fastForwarded) {
      outer = box.openLayer(0, {
        onLand: (side, layer, n) => {
          if (quiet) return;
          ctx.audio.sfx('slap', { weight: 0.8 });
          if (n === 1 || n === 4) haptic('land');
        },
      });
    }
    await at(TL.jaali);
    if (!fastForwarded) {
      ctx.audio.sfx('creak', { duration: 1.0, tension: 0.3 });
      box.latticeSweep(1350, { delay: 120 });
      middle = box.openLayer(1, { onLand: () => { if (!quiet) ctx.audio.sfx('slap', { weight: 0.4 }); } });
    }
    // the walls land (each fall is a fixed set of keyframes); the strip no earlier than 3.9 s
    await guard(Promise.race([Promise.all([outer, middle, camMove]), ff]));
    await at(TL.strip);

    if (fastForwarded) {
      // snap to the finished state (whatever was still falling lands now, silently)
      quiet = true;
      openNow();
      ctx.audio.sfx('slap', { weight: 0.6 });
    }
    stopEarly();
    showStrip();
    await ctx.tapAnywhere({ delay: fastForwarded ? 700 : TL.tap });
  },
};

/** The box comes up out of the dark (it was laid out invisible, so nothing jumps). */
function fadeIn(el, ms) {
  if (!el.animate) { el.style.opacity = '1'; return; }
  const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'forwards' });
  a.finished.then(() => { el.style.opacity = '1'; a.cancel(); }).catch(() => { el.style.opacity = '1'; });
}
