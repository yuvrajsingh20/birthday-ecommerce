/**
 * Classic scene 1, "The thread" (scene id: archery, verb: pull-and-release). Spec §4.3, told in paper
 * (§4.12 "Classic in paper"): the 3D film's story with CSS 3D paper (../classic-box.js), no WebGL.
 *
 * The closed box on the dark table, tied with red-and-white string; the bow's long tail runs over the
 * lid's front edge and ends in a kraft pull-tab. Pull the tab, in any direction: p = 1 − exp(−d / 120 px)
 * tautens the string, draws the bow's loops in, tips the box up to 3.5° onto its front edge and lifts the
 * lid a sliver (a creak and a haptic tick every 10 %). Let go below 0.35 and it springs back ("Pull a
 * little further"). At 0.35 or more the knot slips (twang), the string whips off out of the frame
 * (whoosh), the box rocks back (thud), the theme starts, and the lid hops off with one flip and lands
 * lining-up beside the box (slap, haptic). The camera tilts down onto its dabu lining: the title card,
 * "Happy Birthday" in Eczar 800 rag. With lid-secret, the sender's line is pasted under it on a rag slip.
 * The card waits for a tap.
 *
 * Input: drag the tab (.archery__bow: a real button, 56 px, touch-action none on it alone). Enter or
 * Space on the tab, a tap anywhere else, or nobody touching it for a while: it pulls itself to 0.7 and
 * lets go. Reduced motion: the string cross-fades to untied, then a veil, and the lid lies lining-up with
 * the title already on it (no whip, no tumble).
 *
 * Paid extras (classic rendering, spec §5.1): lid-secret (the slip under the title; Tiro italic; user text
 * set with textContent only); gold-foil-name and pet-name show on the box's label (classic-box.js).
 */
import { h, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/archery.js';
import { haptic } from '../../core/haptics.js';
import { secretLine } from '../classic-extras.js';
import { createPaperBox, lidSpot } from '../classic-box.js';
import { EASE } from '../../three/motion.js';
import { FONTS } from '../../box/label.js';
import { ensureFont } from '../../three/text.js';

register(strings);

const FIRE_AT = 0.35;
const PULL_PX = 120;          // p = 1 − exp(−d / PULL_PX)
const TAB_TRAVEL_PX = 150;    // the tab lags the finger: at most this far from its rest point
const SLOP = 10;              // px before a press becomes a pull
const AUTO_TO = 0.7;
const IDLE_PULL_MS = (() => { // untouched this long: it pulls itself (nobody gets stuck on the first screen)
  try {
    // dev harness only: ?idle=0 turns it off, ?idle=ms changes it (slow QA machines)
    if (location.pathname.startsWith('/dev/')) { const v = new URLSearchParams(location.search).get('idle'); if (v !== null) return Number(v) || 0; }
  } catch { /* no location */ }
  return 9000;
})();

/** The shots. Box space: the box stands at the origin; tilt and yaw in degrees. */
const SHOT_CLOSED = { tilt: 54, yaw: 28 };

/** Where the box goes on this stage, clear of the caption (stage px). */
function closedRect(stage, caption) {
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const c = caption.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const capBottom = c.bottom - s.top;
  if (W / H >= 1.25 && H < 560) {        // landscape phone: the caption on the left, the box on the right
    return { rect: { left: W * 0.44, top: 52, width: W * 0.5, height: H - 52 - 28 }, align: [0.55, 0.5], zoom: 1 };
  }
  if (W >= 768 && W / H >= 0.9) {        // desktop, tablet landscape: the box right of centre
    return { rect: { left: W * 0.4, top: 104, width: W * 0.5, height: H - 104 - 112 }, align: [0.5, 0.5], zoom: 1 };
  }
  const top = Math.max(110, capBottom + 30);
  return { rect: { left: 20, top, width: W - 40, height: Math.max(160, H - top - 150) }, align: [0.7, 0.4], zoom: 0.84 };
}
export default {
  id: 'archery',
  backdrop: 'none',
  chrome: 'dark',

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
    const frames = new Set();
    const onFrame = (fn) => { const id = requestAnimationFrame((t) => { frames.delete(id); if (!signal.aborted) fn(t); }); frames.add(id); return id; };
    ctx.cleanup(() => { for (const id of frames) cancelAnimationFrame(id); frames.clear(); });
    let titleShown = false;
    let atLid = false;
    let em = null;     // the title's width at 100 px: { line, word } (measured once the fonts are in)
    let emText = '';

    /* ---------------- the box */
    const W0 = stage.clientWidth;
    const H0 = stage.clientHeight;
    const spot = lidSpot(W0, H0);
    const box = createPaperBox({ gift: ctx.gift, lang: ctx.lang() });
    ctx.cleanup(() => box.dispose());
    const tabBtn = box.tab;
    tabBtn.classList.add('archery__bow');

    /* ---------------- DOM: caption, title card, the secret slip */
    const eyebrow = h('p', { class: 'bx-caption__eyebrow' });
    const hint = h('p', { class: 'bx-caption__title' });
    const caption = h('div', { class: 'bx-caption ar-caption', attrs: { 'aria-live': 'polite' } }, eyebrow, hint);
    const art = h('p', { class: 'ar-sr' });
    const title = h('h2', { class: 'ar-title' });
    const secret = secretLine(ctx.gift);
    const slipLabel = h('span', { class: 'ar-slip__label' });
    const slipText = secret ? h('p', { class: 'ar-slip__text', text: secret, attrs: { dir: 'auto' } }) : null;
    const slip = secret ? h('div', { class: 'ar-slip', attrs: { role: 'note' } }, slipLabel, slipText) : null;
    stage.append(box.el, art, caption);
    caption.style.opacity = '0';
    const captionAt = ctx.sleep(1200);
    captionAt.catch(() => {});
    let hintKey = 'archery.hint';
    const renderText = () => {
      eyebrow.textContent = ctx.t('archery.eyebrow');
      hint.textContent = ctx.t(hintKey);
      tabBtn.setAttribute('aria-label', ctx.t('archery.tabAria'));
      title.textContent = ctx.t('archery.title');
      art.textContent = ctx.t('archery.art');
      if (slip) {
        slip.setAttribute('aria-label', ctx.t('addon.lid-secret.aria'));
        const from = (ctx.names && ctx.names.fromFirst) || '';
        slipLabel.textContent = from ? ctx.t('box.from', { name: from }) : '';
        slipLabel.hidden = !from;
      }
    };
    renderText();
    ctx.onLang((l) => {
      renderText();
      box.setLang(l);
      refitTitle();
      // measured again once the face for the new words is in (Devanagari loads on first use)
      ensureFont(`800 100px ${FONTS.display}`, title.textContent).then(() => { if (!signal.aborted) refitTitle(); });
    });

    /* ---------------- the shots */
    const viewClosed = () => {
      const { rect, align, zoom } = closedRect(stage, caption);
      return box.frame({ ...SHOT_CLOSED, fit: 'closed', rect, align, zoom, focus: [0.05, 0.12, 0.5] });
    };
    const viewLid = () => box.lidShot();   // down onto the lining, square in the frame (classic-box.js)
    // framed at once (still invisible), so the pull-tab sits on the string from the first frame
    box.setView(viewClosed());

    /* ---------------- input (wired before the box is shown: an early Enter or tap is not lost) */
    let state = 'idle';            // idle | pulling | auto | released
    let p = 0;                     // the pull, 0..1
    let dir = { x: 0.42, y: 0.9 }; // the finger's direction from where it pressed (screen)
    let drag = null;
    let lastDecile = 0;
    let lastTick = 0;
    let resolveFire;
    const fired = new Promise((res) => { resolveFire = res; });
    const fire = () => {
      if (state === 'released') return;
      state = 'released';
      drag = null;
      tabBtn.classList.remove('is-pulling');
      resolveFire();
    };
    const apply = (value) => {
      const travel = TAB_TRAVEL_PX * value;
      box.setTie(value, { dx: dir.x * travel, dy: dir.y * travel });
      box.tip(reduced ? 0 : value);
      box.lidLift(reduced ? 0 : 0.025 * value);
    };
    // a creak and a haptic tick every 10 % of the pull
    const ticks = (value) => {
      const d = Math.floor(value * 10);
      const now = performance.now();
      if (d > lastDecile && now - lastTick > 55) {
        lastTick = now;
        ctx.audio.sfx('creak', { duration: 0.25, tension: value });
        haptic('tick');
      }
      lastDecile = d;
    };

    let hintToken = 0;
    const swapHint = (key) => {
      if (hintKey === key) return;
      const token = ++hintToken;
      hint.style.transition = 'opacity 140ms ease-in';
      hint.style.opacity = '0';
      ctx.sleep(150).then(() => {
        if (token !== hintToken || state === 'released') return;
        hintKey = key;
        hint.textContent = ctx.t(key);
        hint.style.transition = 'opacity 240ms ease-out';
        hint.style.opacity = '1';
      }).catch(() => {});
    };
    let hintReset = null;
    const showFurther = () => {
      swapHint('archery.further');
      if (hintReset) clearTimeout(hintReset);
      hintReset = setTimeout(() => { hintReset = null; if (state === 'idle') swapHint('archery.hint'); }, 2600);
    };
    ctx.cleanup(() => { if (hintReset) clearTimeout(hintReset); });

    let ring = null;
    const dropRing = () => { if (ring) { ring(); ring = null; } };
    const showRing = () => { if (!ring && state === 'idle') ring = ctx.gestureHint(tabBtn, 'drag'); };

    const warmAudio = () => {
      try {
        ctx.audio.unlock();
        const pr = ctx.audio.preload('theme');
        if (pr && pr.catch) pr.catch(() => {});
      } catch { /* sound is a bonus */ }
    };
    if (ctx.audio.isUnlocked && ctx.audio.isUnlocked()) warmAudio();

    let idleTimer = null;
    const armIdle = (ms = IDLE_PULL_MS) => {
      if (idleTimer) clearTimeout(idleTimer);
      if (!ms) return;
      idleTimer = setTimeout(() => { idleTimer = null; if (state === 'idle') autoPull(); }, ms);
    };
    ctx.cleanup(() => { if (idleTimer) clearTimeout(idleTimer); });

    /** A tween on rAF (the string is an svg path: its shape is drawn per frame). */
    function tweenFrames(ms, fn) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        const step = (now) => {
          const u = Math.min(1, (now - t0) / ms);
          fn(u);
          if (u < 1) onFrame(step); else resolve();
        };
        onFrame(step);
      });
    }

    /** Keyboard, a tap, or nobody touching it: the string pulls to 0.7 over 700 ms and lets go. */
    async function autoPull() {
      if (state !== 'idle') return;
      state = 'auto';
      warmAudio();
      dropRing();
      if (reduced) { p = AUTO_TO; fire(); return; }
      dir = { x: 0.42, y: 0.9 };
      const p0 = p;
      try {
        await guard(tweenFrames(700, (u) => { p = p0 + (AUTO_TO - p0) * EASE.inOutCubic(u); apply(p); ticks(p); }));
        await ctx.sleep(120);
      } catch { return; }
      fire();
    }

    /** Let go short of FIRE_AT: the string springs back (a little overshoot, then still). */
    let springToken = 0;
    function springBack() {
      const token = ++springToken;
      const p0 = p;
      ctx.audio.sfx('creak', { duration: 0.3, tension: Math.max(0.1, p0 * 0.5) });
      tweenFrames(reduced ? 1 : 460, (u) => {
        if (token !== springToken || state !== 'idle') return;
        const e = u >= 1 ? 1 : 1 - Math.exp(-7 * u) * Math.cos(9 * u);
        p = Math.max(0, p0 * (1 - e));
        apply(p);
      });
    }

    ctx.listen(tabBtn, 'pointerdown', (e) => {
      if (state !== 'idle' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      warmAudio();
      try { tabBtn.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
      springToken++;
    });
    ctx.listen(tabBtn, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || (state !== 'idle' && state !== 'pulling')) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      const d = Math.hypot(dx, dy);
      if (!drag.moved) {
        if (d < SLOP) return;
        drag.moved = true;
        state = 'pulling';
        tabBtn.classList.add('is-pulling');
        dropRing();
        if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
        if (hintKey !== 'archery.hint') swapHint('archery.hint');
      }
      dir = { x: dx / (d || 1), y: dy / (d || 1) };
      p = 1 - Math.exp(-d / PULL_PX);
      apply(p);
      ticks(p);
    });
    const endDrag = (e, cancelled) => {
      if (!drag || e.pointerId !== drag.id) return;
      const wasDrag = drag.moved;
      drag = null;
      if (!wasDrag) { if (!cancelled && state === 'idle') autoPull(); return; }   // a tap on the tab
      if (state !== 'pulling') return;
      tabBtn.classList.remove('is-pulling');
      if (!cancelled && p >= FIRE_AT) { fire(); return; }
      state = 'idle';
      lastDecile = 0;
      springBack();
      if (!cancelled) showFurther();
      armIdle();
    };
    ctx.listen(tabBtn, 'pointerup', (e) => endDrag(e, false));
    ctx.listen(tabBtn, 'pointercancel', (e) => endDrag(e, true));
    ctx.listen(tabBtn, 'lostpointercapture', (e) => endDrag(e, true));
    ctx.listen(tabBtn, 'contextmenu', (e) => e.preventDefault());
    // keyboard and assistive tech arrive as clicks without a pointer (detail 0)
    ctx.listen(tabBtn, 'click', (e) => { if (e.detail === 0) autoPull(); });
    // a tap anywhere else on the stage
    ctx.listen(stage, 'click', (e) => { if (state === 'idle' && !tabBtn.contains(e.target)) autoPull(); });
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (state !== 'idle') return;
      const active = document.activeElement;
      if (active === tabBtn) return;                                                 // its click handles it
      if (active && active !== document.body && !stage.contains(active)) return;     // e.g. the mute button
      e.preventDefault();
      autoPull();
    });
    armIdle();

    // the box, once its paper is in: framed again (the caption's fonts may have changed its size), then up
    // out of the dark
    await guard(box.ready);
    if (!atLid && state !== 'pulling') box.setView(viewClosed());
    animateIn(box.el, 520);

    // the stage changes size (a phone turned, a window resized): frame again, put the DOM back on the box
    ctx.listen(window, 'resize', () => {
      box.setView(atLid ? viewLid() : viewClosed());
      if (titleShown) placeTitle();
    });

    // the caption at 1.2 s (from the scene's start), then the gesture ring on the tab
    captionAt.then(() => {
      if (state === 'released' || state === 'auto') return;
      caption.style.transition = 'opacity 320ms cubic-bezier(0.2, 0.7, 0.2, 1)';
      caption.style.opacity = '1';
      showRing();
      ctx.sleep(4400).then(dropRing).catch(() => {});
    }).catch(() => {});

    /* ---------------- the release */
    await guard(fired);
    const r0 = performance.now();
    const at = (ms) => ctx.sleep(Math.max(0, r0 + ms - performance.now()));
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    dropRing();
    caption.style.transition = 'opacity 200ms ease-in';
    caption.style.opacity = '0';
    const tapP = ctx.tapAnywhere({ delay: reduced ? 900 : 2600 });
    tapP.catch(() => {});   // Back before it is awaited: the rejection is the scene's own (handled by the player)
    ctx.audio.sfx('twang');
    ctx.sleep(200).then(startMusic).catch(() => {});

    if (reduced) {
      await guard(box.untie({ fade: true }));
      await ctx.veil(async () => {
        box.tip(0);
        box.setLid('off', { to: spot });
        atLid = true;
        box.setView(viewLid());
        showTitle(false);
      }, '#21150E');
      await tapP;
      return;
    }

    // 1. the knot slips and the string whips off out of the frame
    ctx.sleep(60).then(() => ctx.audio.sfx('whoosh', { duration: 0.35 })).catch(() => {});
    box.untie();
    // 2. the box rocks back onto its base
    await at(250);
    box.rockBack({ onThud: () => ctx.audio.sfx('thud') });
    // 3. the lid hops off with one flip and lands lining-up beside the box
    await at(520);
    const landed = box.lidOff({ to: spot, onLand: () => { ctx.audio.sfx('slap', { weight: 0.8 }); haptic('land'); } });
    // 4. the camera tilts down onto the lid's lining, 120 ms after it lands
    await at(520 + 900 + 120);
    atLid = true;
    const lidView = viewLid();
    const moved = box.setView(lidView, { duration: 1000 });
    // 5. the title, printed on the lining, as the camera settles: 740 ms into the move (95 % of the way),
    //    placed for where the camera stops (nothing follows it frame by frame); then the secret
    await guard(moved.started || Promise.resolve());
    await ctx.sleep(740);
    showTitle(true, lidView);
    if (slip) {
      await ctx.sleep(280);
      slip.classList.add('is-in');
      ctx.audio.sfx('paper');
    }
    await guard(Promise.all([landed, moved]));
    placeTitle();
    // their words are read at their own pace: the card waits for the tap
    await tapP;

    /* ================================================================ helpers */
    function startMusic() {
      try {
        const pr = ctx.audio.playMusic('theme');
        if (pr && pr.catch) pr.catch(() => {});
      } catch { /* ignore */ }
    }

    function showTitle(animated, view = null) {
      stage.append(title);
      if (slip) stage.append(slip);
      titleShown = true;
      fitTitle(view);
      placeTitle(view);
      if (animated) title.classList.add('is-in');
      else { title.classList.add('is-on'); if (slip) slip.classList.add('is-on'); }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!signal.aborted) refitTitle(); }).catch(() => {});
    }
    /* "Happy Birthday" printed on the lining: centred on the lid's projected lining, sized from it. With
       a secret, the title keeps to one line in the back half, so the slip has the front half. */
    function fitTitle(view = null) {
      if (!titleShown) return;
      const q = box.lidRect(view);
      if (!q) return;
      const w = Math.round(q.w * 0.84);
      title.style.width = `${w}px`;
      // as large as the lining allows, and never so large that a word must break: with a secret, one line
      const text = title.textContent;
      if (!em || emText !== text) {
        const c = document.createElement('canvas').getContext('2d');
        c.font = `800 100px ${FONTS.display}`;
        em = { line: c.measureText(text).width || 1, word: Math.max(1, ...text.split(/\s+/).map((word) => c.measureText(word).width)) };
        emText = text;
      }
      let size = Math.min(84, q.w * 0.15);
      size = Math.min(size, ((w * 100) / (slip ? em.line : em.word)) * 0.97);
      title.style.whiteSpace = slip ? 'nowrap' : '';
      if (slip) slip.style.width = `${Math.round(Math.min(q.w * 0.76, 420))}px`;
      title.style.fontSize = `${Math.round(Math.max(14, size))}px`;
    }
    function refitTitle() { em = null; fitTitle(); placeTitle(); }
    function placeTitle(view = null) {
      const q = box.lidRect(view);
      if (!q) return;
      const ty = slip ? q.y - q.h * 0.2 : q.y;
      title.style.transform = `translate3d(${q.x.toFixed(1)}px, ${ty.toFixed(1)}px, 0) translate(-50%, -50%)`;
      if (slip) slip.style.transform = `translate3d(${q.x.toFixed(1)}px, ${(q.y + q.h * 0.2).toFixed(1)}px, 0) translate(-50%, -50%) rotate(-1deg)`;
    }
  },
};

/** The box comes up out of the dark (it was laid out invisible, so nothing jumps). */
function animateIn(el, ms) {
  if (!el.animate) { el.style.opacity = '1'; return; }
  const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'forwards' });
  a.finished.then(() => { el.style.opacity = '1'; a.cancel(); }).catch(() => { el.style.opacity = '1'; });
}

