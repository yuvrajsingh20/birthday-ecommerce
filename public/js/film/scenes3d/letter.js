/**
 * Scene 6 · letter in 3D → "The inland letter" (DESIGN §4.8). Verb: open.
 *
 * The box's inner south wall folds toward the viewer and lands with a slap. On it, a kraft pocket glued to
 * the panel holds a folded inland letter (box/parts/inland.js): inland blue, a printed hairline frame,
 * perforated strips along three edges, and "To: {name}" in ballpoint on the address side. No seal, no
 * postal marks. Tap the letter (the .bx-hit <button> anchored over it, the first wide button of the scene),
 * or Enter / Space anywhere: it slides out of the pocket, the three strips tear away one after another and
 * drop to the panel, the sheet opens on its two folds and rises to face the viewer. There it hands over to
 * a DOM sheet laid exactly over its projected rect, on the same paper, so a long letter scrolls, selects and
 * zooms natively: "Dear {name}," (the pet name with pet-name), the letter in Tiro 19 px ballpoint blue,
 * revealed line by line with the classic scene's logic (480 ms a line, at most 7 s; a tap shows the rest),
 * the sign-off and the signature. The music is ducked to 0.6 while it is read. Continue comes after the
 * reveal; then the DOM sheet fades and the 3D sheet, now carrying a canvas copy of the words, settles back
 * onto the panel, where the finale finds it.
 *   rose-petals: the paper is the flecked handmade kind, and at the first tear six dried petals slip out
 *   of the torn edge and settle on the panel (one InstancedMesh, createFlutter, fixed steps).
 *
 * The verb never waits for the GPU: the caption and the open button are live the moment the scene shows,
 * and a tap that comes before the wall is down is kept. Test hooks (the classic scene's): a <button> inside
 * .scene--letter (the open button is the first one wider than 40 px), then .film-cta.
 * Reduced motion: the wall is veiled down; opening is a veil to the open DOM sheet with every word shown;
 * the petals and strips are already lying where they fell; the camera cuts.
 *
 * settle(fw, gift): the south inner wall open, the letter lying open on it with its words, the torn
 * strips, the petals if bought (also when the scene never played).
 */
import { h, prefersReducedMotion, animate, abortError, clamp } from '../../core/dom.js';
import { register, t as tNow, onLangChange } from '../../core/i18n.js';
import { haptic } from '../../core/haptics.js';
import { randomFor } from '../../three/random.js';
import { registerScene } from '../../box/film-world.js';
import { createInland, mountInland, boxFloorAt } from '../../box/parts/inland.js';
import classicStrings from '../../i18n/scenes/letter.js';
import strings from '../../i18n/scenes3d/letter.js';
import addOnStrings from '../../i18n/addons.js';

register(classicStrings);
register(strings);
register(addOnStrings);

const MOUNT = Object.freeze({ layer: 2, side: 0 });
const HALF_PI = Math.PI / 2;
const DEVANAGARI = /[ऀ-ॿ]/;

/** Timings in ms. The reading ones are the classic scene's; the opening is §4.8's. */
const T = {
  hint: 1200,        // scene start -> "Tear it open" and the tap ring
  landWait: 1100,    // the wall's slap, at most this long after it starts to fall
  tears: [600, 950, 1300],
  unfold: 1700,
  rise: 2800,
  riseDur: 700,
  handover: 220,     // the DOM sheet fades in over the risen 3D sheet
  greet: 140,
  firstLine: 720,
  line: 480,
  maxReveal: 7000,
  minLine: 150,
  fastLine: 70,
  sign: 460,
  signStagger: 300,
  cta: 560,
  out: 220,          // the DOM sheet fades out
  lower: 600,        // the 3D sheet settles back onto the panel
};

/*
 * Shots. §4.8 starts at centre (0, 0.18, 0.72), radius 0.55, direction (0.05, 0.85, 0.52). Tuned per screen
 * so the letter, the precious thing, is big: on a phone held upright the frame's width binds, so the intro
 * is tight on the pocket; once it opens the camera eases back to take in the open sheet, its strips and the
 * petals. Centres are given on the panel (deck coordinates of box/parts/inland.js: x along the hinge,
 * y up, z from the hinge toward the viewer) and turned into the world once the wall lies open.
 */
const DIR = [0.05, 0.85, 0.52];
const SHOTS = {
  intro: { portrait: { at: [0.05, 0.01, 0.135], radius: 0.25 }, wide: { at: [0, 0.01, 0.15], radius: 0.29 } },
  open: { portrait: { at: [0, 0.02, 0.27], radius: 0.4 }, wide: { at: [0, 0.02, 0.27], radius: 0.4 } },
};
const PORTRAIT = 0.9; // width / height below which the portrait composition is used (matches the CSS)
/** Dev harness only: ?lt3slow=N plays the opening N times slower (look-dev on slow software rendering). */
const SLOW = (() => {
  try {
    if (location.pathname.startsWith('/dev/')) { const v = Number(new URLSearchParams(location.search).get('lt3slow')); if (v > 1) return Math.min(20, v); }
  } catch { /* no location */ }
  return 1;
})();
const isPortrait = (size) => size.w / Math.max(1, size.h) < PORTRAIT;

const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';
/** The pet name ('' unless pet-name was bought). Raw user text: textContent / fillText only. */
function petName(gift) {
  const v = gift && gift.addOns ? gift.addOns['pet-name'] : null;
  return typeof v === 'string' ? v.trim() : '';
}
const wantsPetals = (gift) => !!(gift && gift.addOns && gift.addOns['rose-petals']);
/** Tidy the letter's whitespace without touching its words (as the classic scene does). */
function tidyLetter(text) {
  return String(text || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Everything written on the sheet, in the UI language: { greeting, body, signoff, signature, fallback }. */
function wordsFor(gift, t) {
  const to = firstName(gift.recipient);
  const from = firstName(gift.sender);
  const pet = petName(gift);
  const own = tidyLetter(gift.letter);
  return {
    greeting: pet ? t('addon.pet-name.dear', { pet }) : to ? t('letter.greeting', { name: to }) : t('letter.greetingAnon'),
    body: own || (to ? t('letter.fallback', { name: to }) : t('letter.fallbackAnon')),
    signoff: t('letter.signoff'),
    signature: from ? t('letter.signature', { from }) : t('letter.signatureAnon'),
    fallback: !own,
  };
}

/**
 * Shadow casters moved on this frame. Called from inside frame callbacks (the part's update), so it must
 * not wake the loop: stage.start() during a frame would start a second RAF chain.
 */
const shadowMoved = (fw) => { const sm = fw.scope && fw.scope.renderer && fw.scope.renderer.shadowMap; if (sm) sm.needsUpdate = true; };

/* ------------------------------------------------------------------ the part, once per film world */
const built = new WeakMap(); // fw -> Promise<part>
function partsFor(fw, gift) {
  let p = built.get(fw);
  if (p) return p;
  p = (async () => {
    const part = await createInland(fw.THREE, fw.kit, {
      to: String(gift.recipient || '').trim(),
      toPrefix: tNow('letter3d.toWord'),
      petals: wantsPetals(gift),
      rand: randomFor(gift, 'inland'),
      tier: fw.scope.tier,
      scope: fw.scope,
      floorAt: boxFloorAt(fw.box, { side: MOUNT.side }),
      onShadow: () => shadowMoved(fw),
    });
    mountInland(fw.THREE, fw.box, part, MOUNT);
    // the words on it that are ours, not the sender's ("To:", "Dear …,", the sign-off) follow the language
    // for as long as the letter is in the world (the finale shows it too)
    const off = onLangChange(() => {
      part.setTo(String(gift.recipient || '').trim(), { prefix: tNow('letter3d.toWord') }).catch(() => {});
      if (part.written) { const w = wordsFor(gift, tNow); part.setText(w.body, w).catch(() => {}); }
    });
    const dispose = part.dispose;
    part.dispose = () => { off(); dispose(); };
    fw.keep('inland', part);
    part.paperURL().catch(() => null); // the DOM sheet's paper, made while nobody waits for it
    return part;
  })();
  built.set(fw, p);
  p.catch(() => built.delete(fw));
  return p;
}

/** The finished state: the south inner wall open, the letter lying open with its words, strips, petals. */
async function settle(fw, gift) {
  const part = await partsFor(fw, gift);
  fw.box.walls[MOUNT.layer][MOUNT.side].rotation.x = HALF_PI;
  part.settleOpen();
  const w = wordsFor(gift, tNow);
  // the canvas copy (fonts may take a moment: the next scene doesn't wait for it)
  part.setText(w.body, w).then(() => { part.shrink(); fw.renderOnce(); }).catch(() => {});
  fw.shadowDirty();
  fw.renderOnce();
}
registerScene('letter', { settle });

/* ------------------------------------------------------------------ framing */
/** A point on the open panel (deck coordinates) in the world, whatever the wall's angle right now. */
function onPanel(fw, part, at) {
  const T3 = fw.THREE;
  const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
  const was = hinge.rotation.x;
  hinge.rotation.x = HALF_PI;
  hinge.updateWorldMatrix(true, true);
  const v = part.object.localToWorld(new T3.Vector3(...at));
  hinge.rotation.x = was;
  hinge.updateWorldMatrix(true, true);
  return v;
}

/** Resolve with `p`, or reject as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(p).then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, (err) => { signal.removeEventListener('abort', onAbort); reject(err); });
  });
}

/* ------------------------------------------------------------------ the scene */
export default {
  id: 'letter',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    // Only when the previous scene is a 3D one (the world is up): the pocket and the folded letter go onto
    // the south wall's inner face now (out of sight while it stands), and their shaders compile now.
    if (!document.querySelector('.film.has-3d')) return;
    ctx.world().then((fw) => partsFor(fw, ctx.gift || gift).then((part) => {
      if (fw.isDone('letter')) return null;
      part.forCompile(true);
      const done = fw.precompile();
      part.forCompile(false);
      return done;
    })).catch(() => {});
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reduced = prefersReducedMotion();
    const gift = ctx.gift;
    // was the previous scene drawn in 3D (the canvas showing, the camera somewhere in this room)?
    const prev3d = !!document.querySelector('.film.has-3d');
    stage.classList.add('lt3');

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, Math.max(0, ms));
      timers.add(id);
      return id;
    };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---- DOM first: the verb never waits for the GPU ---- */
    // The caption is printed on a rag strip (world.css .bx-strip): whatever part of the open box lies
    // behind it, the words never sit on lit card (a tight shot of the panel has the box all round it).
    const title = h('h2', { class: 'bx-strip__title' });
    const sub = h('p', { class: 'lt3-sub' });
    const hintText = h('span', { class: 'lt3-hint__text' });
    const hint = h('p', { class: 'lt3-hint', attrs: { 'aria-hidden': 'true' } }, h('span', { class: 'lt3-hint__dot' }), hintText);
    const caption = h('div', { class: 'bx-strip lt3-caption' }, title, sub, hint);
    const art = h('p', { class: 'lt3-sr' });
    const openBtn = h('button', { class: ['bx-hit', 'lt3-open', 'is-waiting'], type: 'button' });
    const greet = h('p', { class: 'lt3-greet' });
    const body = h('div', { class: 'lt3-body', attrs: { dir: 'auto' } });
    const signoff = h('p', { class: 'lt3-signoff' });
    const signature = h('p', { class: 'lt3-signature' });
    const content = h('div', { class: 'lt3-content' }, greet, body, h('div', { class: 'lt3-sign' }, signoff, signature));
    const scroller = h('div', { class: 'lt3-scroll' }, content);
    const sheet = h('article', { class: 'lt3-sheet' }, scroller);
    const safeProbe = h('span', { class: 'lt3-safe', attrs: { 'aria-hidden': 'true' } });
    sheet.hidden = true;
    // the open button is the first button of the scene (the test hook clicks the first wide one)
    stage.append(art, caption, openBtn, sheet, safeProbe);

    let phase = 'closed'; // closed -> opening -> reading -> done
    let part = null;
    let words = wordsFor(gift, t);
    const render = () => {
      title.textContent = ctx.names.toFirst ? t('letter.title', { name: ctx.names.toFirst }) : t('letter.titleAnon');
      sub.textContent = ctx.names.fromFirst ? t('letter.sub', { from: ctx.names.fromFirst }) : t('letter.subAnon');
      hintText.textContent = t('letter3d.hint');
      openBtn.setAttribute('aria-label', t('letter.openAria'));
      sheet.setAttribute('aria-label', ctx.names.fromFirst ? t('letter.aria', { from: ctx.names.fromFirst }) : t('letter.ariaAnon'));
      const petals = wantsPetals(gift) && phase !== 'closed' ? ` ${t('letter3d.artPetals')}` : '';
      art.textContent = (phase === 'closed' ? t('letter3d.art') : t('letter3d.artOpen')) + petals;
      words = wordsFor(gift, t);
      greet.textContent = words.greeting;
      signoff.textContent = words.signoff;
      signature.textContent = words.signature;
    };
    render();
    caption.classList.add('is-in');

    /* ---- open: a tap on the letter, or Enter / Space anywhere (kept if it comes early) ---- */
    let resolveOpen;
    const opened = new Promise((r) => { resolveOpen = r; });
    let openVia = 'pointer';
    const requestOpen = (via) => {
      if (phase !== 'closed') return;
      phase = 'opening';
      openVia = via;
      resolveOpen();
    };
    ctx.listen(openBtn, 'click', (e) => requestOpen(e.detail === 0 ? 'key' : 'pointer'));
    let keyboardMode = false;
    ctx.listen(document, 'keydown', (e) => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) keyboardMode = true; }, true);
    ctx.listen(document, 'pointerdown', () => { keyboardMode = false; }, true);
    let skip = false;
    let wakeReveal = null;
    const skipReveal = () => {
      if (phase !== 'reading' || skip) return;
      skip = true;
      if (wakeReveal) wakeReveal();
    };
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      if (phase === 'closed') { e.preventDefault(); requestOpen('key'); } else if (phase === 'reading') { e.preventDefault(); skipReveal(); }
    });
    // a tap on the sheet shows the rest at once (a scroll or a selection is not a tap)
    ctx.listen(sheet, 'click', () => {
      const sel = typeof window.getSelection === 'function' ? window.getSelection() : null;
      if (sel && String(sel).length) return;
      skipReveal();
    });

    /* ---- the hint: "Tear it open" and a ring over the letter, once, after a moment ---- */
    let hintOff = null;
    const clearHint = () => { if (hintOff) { hintOff(); hintOff = null; } };
    ctx.cleanup(clearHint);
    const t0 = performance.now();
    let ducked = false;
    ctx.cleanup(() => { if (ducked) ctx.audio.unduck(); });

    /* ================================================================ the world */
    const fw = await ctx.world();
    await fw.catchUp('letter');
    // scenes 1-5 leave the lid off, the outer and jaali walls open and the north and east inner walls down
    fw.ensureState({ lidOff: true, open: [0, 1], inner: [2, 1] });
    const s = await ctx.three();
    part = await partsFor(fw, gift);
    if (signal.aborted) throw abortError();
    const T3 = fw.THREE;
    const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
    const wallDown = hinge.rotation.x > HALF_PI - 0.01;
    if (part.phase !== 'folded') part.reset();
    part.showSheet(true);
    part.setTo(String(gift.recipient || '').trim(), { prefix: t('letter3d.toWord') }).catch(() => {});

    /* ---- framing: the subject fits the room the text leaves ---- */
    const rel = (el) => { const r = el.getBoundingClientRect(); const sr = stage.getBoundingClientRect(); return { top: r.top - sr.top, bottom: r.bottom - sr.top, left: r.left - sr.left, right: r.right - sr.left }; };
    const captionBox = () => (caption.isConnected ? rel(caption) : null);
    const safe = (size) => {
      const W = size.w;
      const H = size.h;
      const cap = captionBox();
      if (isPortrait(size)) {
        // the strip runs across the foot of the screen: the letter sits in the room above it
        const top = cap && cap.top > 0 ? cap.top : H * 0.78;
        return { top: Math.round(H * 0.1), bottom: Math.round(Math.max(H * 0.18, H - top + 18)), left: 8, right: 8 };
      }
      // the strip at the lower left: the box sits right of it (asymmetric)
      const right = cap && cap.right > 0 ? cap.right : Math.min(W * 0.4, 520);
      return { top: Math.round(H * 0.09), bottom: Math.round(H * 0.07), left: Math.round(Math.min(right + 24, W * 0.5)), right: Math.round(W * 0.04) };
    };
    let which = 'intro';
    const shotFor = (name, size = s.size) => {
      const c = SHOTS[name][isPortrait(size) ? 'portrait' : 'wide'];
      return { center: onPanel(fw, part, c.at), radius: c.radius, dir: new T3.Vector3(...DIR), safe };
    };
    let portrait = isPortrait(s.size);
    s.onResize((size) => {
      if (isPortrait(size) !== portrait) {
        portrait = isPortrait(size);
        fw.frame(shotFor(which, size), { duration: 700 });
      }
      layoutSheet();
    });

    /* ---- the lamp, the fan; the button goes over the letter ---- */
    fw.world.setTime('lamp', { duration: prev3d ? 2000 : 0 });
    fw.world.setWindow(0);
    ctx.audio.ambience('fan');
    if (!prev3d) {
      // the canvas fades in under this scene: the camera is already where the scene begins
      fw.renderOnce();
      fw.frame(shotFor('intro'), { cut: true });
    }
    openBtn.classList.remove('is-waiting');
    s.anchor(openBtn, part.anchors.packet, { size: 0.42, minPx: 64 });

    /* ---- 1. the inner south wall folds toward the viewer; the camera leans in after it ---- */
    let framed = Promise.resolve();
    if (!wallDown) {
      if (reduced) {
        await ctx.veil(() => {
          hinge.rotation.x = HALF_PI;
          fw.frame(shotFor('intro'), { cut: true });
          fw.shadowDirty();
          fw.renderOnce();
        }, fw.roomColor());
      } else {
        let landedResolve;
        const landed = new Promise((r) => { landedResolve = r; });
        fw.box.drop(MOUNT.layer, {
          order: [MOUNT.side],
          onLand: () => { ctx.audio.sfx('slap', { weight: 0.5 }); haptic('land'); fw.rig.shake(0.0025); shadowMoved(fw); landedResolve(); },
        }).then(() => landedResolve());
        await ctx.sleep(120); // the camera leans in just after the mechanism it follows
        framed = fw.frame(shotFor('intro'), { duration: 1400 });
        await untilAbort(Promise.race([landed, ctx.sleep(T.landWait)]), signal);
      }
    } else {
      framed = fw.frame(shotFor('intro'), { cut: reduced, duration: 1400 });
    }
    if (signal.aborted) throw abortError();
    if (phase === 'closed') {
      later(() => {
        if (phase !== 'closed') return;
        hint.classList.add('is-in');
        hintOff = ctx.gestureHint(openBtn, 'tap');
        if (keyboardMode && (!document.activeElement || document.activeElement === document.body)) { try { openBtn.focus({ preventScroll: true }); } catch { /* ignore */ } }
      }, T.hint - (performance.now() - t0));
    }

    /* ================================================================ 2. wait for the tap */
    await untilAbort(opened, signal);
    clearHint();
    render();
    const hadFocus = document.activeElement === openBtn;
    if (hadFocus) openBtn.blur();
    openBtn.hidden = true;
    caption.classList.remove('is-in');
    caption.classList.add('is-out');
    later(() => { caption.hidden = true; }, 240);
    stage.classList.add('is-open');

    /* ---- the reading sheet's place (CSS px of the stage); the 3D sheet rises onto exactly this ---- */
    const safeBottom = () => safeProbe.offsetHeight || 0;
    const chromeBottom = () => {
      const chrome = stage.closest('.film') && stage.closest('.film').querySelector('.film-chrome');
      return chrome ? Math.max(0, rel(chrome).bottom) : 60;
    };
    function readingRect(size = s.size) {
      const W = size.w;
      const H = size.h;
      const top0 = Math.max(56, chromeBottom()) + 10;
      if (isPortrait(size)) {
        const reserve = 34 + 48 + 22 + safeBottom(); // the Continue button under the sheet
        const avail = Math.max(240, H - top0 - reserve);
        const w = Math.min(W - 24, 480, avail * 0.75);
        const hgt = w / 0.75;
        return { left: (W - w) / 2, top: top0 + Math.max(0, (avail - hgt) * 0.4), width: w, height: hgt, cta: 'below' };
      }
      // as tall as the screen allows (fewer lines to scroll), never wider than a hand holds a letter
      const avail = H - top0 - 24;
      let w = clamp(avail * 0.75, 280, Math.min(460, W * 0.42));
      if (w < 280) w = 280; // a short landscape screen: the sheet runs off the bottom
      const hgt = w / 0.75;
      // left of centre; the Continue button beside its foot, over the dark table (asymmetric)
      const left = Math.max(24, W * 0.5 - w * 0.5 - W * 0.06);
      const top = top0 + Math.max(0, (avail - hgt) / 2);
      const ctaLeft = left + w + 28;
      const side = ctaLeft + 240 <= W - 16;
      return { left, top, width: w, height: hgt, cta: side ? 'side' : 'below', ctaLeft, ctaTop: Math.min(top + hgt, H - 24) - 52 };
    }
    let rect = readingRect();
    function applyRect(r) {
      const H = s.size.h;
      sheet.style.left = `${r.left.toFixed(1)}px`;
      sheet.style.top = `${r.top.toFixed(1)}px`;
      sheet.style.width = `${r.width.toFixed(1)}px`;
      sheet.style.height = `${r.height.toFixed(1)}px`;
      // a sheet taller than the screen: the words stay on screen (the paper runs on below)
      const over = Math.max(0, r.top + r.height - (H - 12));
      sheet.style.setProperty('--lt3-scroll-bottom', `${(over + r.height * 0.065).toFixed(1)}px`);
      stage.classList.toggle('is-cta-side', r.cta === 'side');
      if (r.cta === 'side') {
        stage.style.setProperty('--lt3-cta-left', `${Math.round(r.ctaLeft)}px`);
        stage.style.setProperty('--lt3-cta-top', `${Math.round(r.ctaTop)}px`);
      }
    }
    function layoutSheet() {
      if (phase === 'closed' || phase === 'opening') return;
      rect = readingRect();
      applyRect(rect);
      layoutChanged();
    }
    const paperP = part.paperURL().then((url) => {
      if (url) { sheet.style.setProperty('--lt3-paper', `url("${url}")`); sheet.classList.add('has-paper'); }
    }).catch(() => {});

    /* ---- the letter's words, one span per word (spaces and line breaks kept as text) ---- */
    let wordEls = [];
    let groups = [];
    let dirty = true;
    let lhPx = 30;
    let userScrolled = false;
    function buildBody(text) {
      body.replaceChildren();
      wordEls = [];
      for (const piece of text.split(/(\s+)/)) {
        if (!piece) continue;
        if (/^\s+$/.test(piece)) body.appendChild(document.createTextNode(piece));
        else {
          const w = document.createElement('span');
          w.className = 'lt3-w';
          w.textContent = piece;
          body.appendChild(w);
          wordEls.push(w);
        }
      }
      sheet.classList.toggle('is-deva', DEVANAGARI.test(`${words.greeting} ${text}`));
      dirty = true;
    }
    /** Group the word spans into visual lines by their offsetTop (transforms don't affect it). */
    function measure() {
      lhPx = parseFloat(getComputedStyle(body).lineHeight) || lhPx;
      groups = [];
      let cur = null;
      let top = 0;
      for (const w of wordEls) {
        const y = w.offsetTop;
        if (!cur || Math.abs(y - top) > lhPx * 0.5) { cur = []; groups.push(cur); top = y; }
        cur.push(w);
      }
      dirty = false;
    }
    function updateScrollable() {
      const max = scroller.scrollHeight - scroller.clientHeight;
      scroller.tabIndex = max > 2 ? 0 : -1; // a long letter scrolls: keyboard users can reach it
    }
    function layoutChanged() {
      dirty = true;
      updateScrollable();
    }
    const ro = new ResizeObserver(() => layoutChanged());
    ro.observe(body);
    ro.observe(sheet);
    ctx.cleanup(() => ro.disconnect());
    if (document.fonts) ctx.listen(document.fonts, 'loadingdone', layoutChanged);
    const manual = () => { if (phase === 'reading' || phase === 'done') userScrolled = true; };
    ctx.listen(scroller, 'wheel', manual, { passive: true });
    ctx.listen(scroller, 'touchmove', manual, { passive: true });
    function scrollToY(y) {
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 1) return;
      const target = clamp(y, 0, max);
      if (target > scroller.scrollTop + 1) scroller.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
    }
    const follow = (line) => { if (!userScrolled) scrollToY(body.offsetTop + line[0].offsetTop + lhPx * 2 - scroller.clientHeight); };
    const followEnd = () => { if (!userScrolled) scrollToY(scroller.scrollHeight); };
    let usingFallback = words.fallback;
    buildBody(words.body);
    let copyP = null; // the canvas copy on the 3D sheet (painted once the words are all out)
    const writeCopy = () => { copyP = part.setText(words.body, words).catch(() => {}); return copyP; };

    ctx.onLang(() => {
      render();
      if (usingFallback && wordEls.length) {
        if (dirty) measure();
        const shown = groups.filter((g) => g.every((w) => w.classList.contains('is-on'))).length;
        buildBody(words.body);
        measure();
        groups.slice(0, shown).forEach((g) => g.forEach((w) => w.classList.add('is-on', 'is-instant')));
      }
      layoutChanged(); // (the 3D letter repaints its own words: partsFor)
    });

    const showSheet = (instant) => {
      applyRect(rect);
      sheet.hidden = false;
      updateScrollable();
      if (instant) sheet.classList.add('is-in', 'is-instant');
      else { void sheet.offsetWidth; sheet.classList.add('is-in'); }
    };

    /* ================================================================ 3. open it */
    ctx.audio.sfx('paper');
    haptic('open');
    if (reduced) {
      await untilAbort(Promise.race([paperP, ctx.sleep(400)]), signal);
      await ctx.veil(() => {
        part.settleOpen();
        which = 'open';
        fw.frame(shotFor('open'), { cut: true });
        rect = readingRect();
        part.place(fw.camera, rect, s.size);
        part.showSheet(false);
        greet.classList.add('is-on');
        for (const w of wordEls) w.classList.add('is-on', 'is-instant');
        signoff.classList.add('is-on');
        signature.classList.add('is-on');
        showSheet(true);
        fw.shadowDirty();
        fw.renderOnce();
      }, fw.roomColor());
    } else {
      const tap = performance.now();
      const at = (ms) => ctx.sleep(Math.max(0, ms * SLOW - (performance.now() - tap)));
      // the camera eases back to take in the open sheet, after the paper starts to move
      later(() => { which = 'open'; framed = fw.frame(shotFor('open'), { duration: 1500 * SLOW }); }, 120 * SLOW);
      part.slideOut({ duration: 500 * SLOW });
      for (let i = 0; i < 3; i++) {
        await at(T.tears[i]);
        part.tear(i, { duration: 300 * SLOW, fly: 440 * SLOW });
        ctx.audio.sfx('tear', { duration: 0.3 });
        haptic('tick');
      }
      await at(T.unfold);
      await untilAbort(part.unfold({ duration: 520 * SLOW, onLand: () => { ctx.audio.sfx('paper'); shadowMoved(fw); } }), signal);
      await at(T.rise);
      // the camera has settled by now (it never waits long for it), so the risen sheet lands under the DOM
      await untilAbort(Promise.race([framed, ctx.sleep(300)]), signal);
      rect = readingRect();
      await untilAbort(part.rise(fw.camera, { rect, size: s.size, duration: T.riseDur * SLOW }), signal);
      await untilAbort(Promise.race([paperP, ctx.sleep(400)]), signal);
      // hand over: the DOM sheet goes exactly where the 3D sheet now projects
      const got = part.sheetRect(fw.camera, s.size);
      rect = { ...rect, ...got };
      showSheet(false);
      await ctx.sleep(T.handover);
      part.showSheet(false); // under the paper now; it comes back for the way down
    }
    if (signal.aborted) throw abortError();
    phase = 'reading';
    render();

    /* ================================================================ 4. read it */
    ctx.audio.sfx('chime', { notes: 2 });
    if (!reduced) await ctx.sleep(T.greet);
    greet.classList.add('is-on');
    ctx.audio.duck(0.6);
    ducked = true;
    if (hadFocus || openVia === 'key' || keyboardMode) {
      try { (scroller.tabIndex === 0 ? scroller : sheet).focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    if (!reduced) {
      await ctx.sleep(T.firstLine - T.greet);
      const pause = (ms) => new Promise((resolve, reject) => {
        if (signal.aborted) { reject(abortError()); return; }
        const id = setTimeout(done, ms);
        function done() { clearTimeout(id); signal.removeEventListener('abort', onAbort); wakeReveal = null; resolve(); }
        function onAbort() { clearTimeout(id); wakeReveal = null; reject(abortError()); }
        signal.addEventListener('abort', onAbort, { once: true });
        wakeReveal = done;
      });
      if (dirty) measure();
      const interval = Math.round(clamp(T.maxReveal / Math.max(1, groups.length), T.minLine, T.line));
      for (;;) {
        if (dirty) measure();
        const line = groups.find((g) => g.some((w) => !w.classList.contains('is-on')));
        if (!line) break;
        const gap = skip ? T.fastLine : interval;
        const step = Math.min(42, (gap * 0.55) / Math.max(1, line.length));
        line.forEach((w, i) => { w.style.setProperty('--d', `${Math.round(i * step)}ms`); w.classList.add('is-on'); });
        follow(line);
        await pause(gap);
      }
      await ctx.sleep(skip ? 220 : T.sign);
      signoff.classList.add('is-on');
      followEnd();
      await ctx.sleep(T.signStagger);
      signature.classList.add('is-on');
      followEnd();
    }
    phase = 'done';
    writeCopy(); // the 3D sheet carries the words from here (the finale shows a written letter)
    await ctx.sleep(reduced ? 200 : T.cta);

    /* ================================================================ 5. continue */
    const pressed = ctx.continueButton({});
    if (keyboardMode || openVia === 'key') {
      later(() => {
        const b = stage.querySelector('.film-cta');
        if (b && !b.disabled) b.focus({ preventScroll: true });
      }, 320);
    }
    await pressed;
    if (ducked) { ctx.audio.unduck(); ducked = false; }

    /* ---- out: the DOM sheet fades, the 3D sheet (with the words) settles back onto the panel ---- */
    await untilAbort(Promise.race([copyP || Promise.resolve(), ctx.sleep(700)]), signal);
    if (reduced) {
      part.settleOpen();
      part.showSheet(true);
      part.shrink();
      fw.shadowDirty();
      fw.renderOnce();
      await animate(sheet, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, essential: true });
    } else {
      // the 3D sheet back exactly under the DOM one (the window may have changed), then both move at once
      part.place(fw.camera, rect, s.size);
      part.showSheet(true);
      fw.renderOnce();
      animate(sheet, [{ opacity: 1 }, { opacity: 0 }], { duration: T.out, easing: 'ease-in' });
      // it lands on the world's own clock while the player fades this scene out
      part.lower({ duration: T.lower }).then(() => {
        if (signal.aborted) return; // replayed or left meanwhile: that world is gone
        ctx.audio.sfx('paper');
        fw.shadowDirty();
        part.shrink();
        fw.renderOnce();
      }).catch(() => {});
      await ctx.sleep(T.out);
    }
    sheet.hidden = true;
    fw.markDone('letter');
  },
};

/** For look-dev and tests: the scene's building blocks. */
export const internals = { partsFor, settle, wordsFor, SHOTS, DIR, MOUNT, T };
