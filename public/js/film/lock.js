/**
 * Lock screen: the recipient types the PIN to open the gift. The creator sees the same screen in
 * preview (with "Back to edit" / "Change PIN").
 *
 * showLock({
 *   names: { to, toFirst, from, fromFirst }, pinLength, hint, preview,
 *   verify: async (pin) => ({ ok: true } | { ok: false, error: 'wrong'|'locked'|'network', attemptsLeft, retryAfter }),
 *   onBackToEdit, onChangePin,
 *   world,   // optional film world (box/film-world.js), or a promise of one (or of null): the 3D box
 *            // with its brass number lock sits behind the screen; each typed digit rolls a dial, a wrong
 *            // PIN jerks the shackle, the right one springs it open and the lock drops onto the table.
 *            // The screen never waits for it: with a promise it shows at once over the dark room, the
 *            // box fades in when ready, and if it resolves to null the classic art comes back.
 * }) -> { el, done: Promise<void>, destroy() }
 */
import { h, fromHTML, animate, sleep, vibrate, toAsciiDigits, prefersReducedMotion } from '../core/dom.js';
import * as i18n from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/haptics.js';
import { onKeyboard } from '../core/viewport.js';

const BLANK_FACE = 10; // three/parts/numlock.js BLANK (the dot face)

/**
 * The classic screens' picture of the box: the lid label painted in 2D (box/label.js painters) on a
 * kraft tile, rotated -2°. Gold foil is drawn flat when that extra was bought. Lazy: the painters
 * live in the box module, loaded only here.
 */
function labelArt(names, exterior = {}) {
  const wrap = h('div', { class: 'lock__label', attrs: { 'aria-hidden': 'true' } });
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 366;
  canvas.className = 'lock__label-canvas';
  wrap.appendChild(canvas);
  import('../box/label.js').then(async (L) => {
    const lang = i18n.getLang();
    const opts = {
      name: names.to || names.toFirst || '',
      forLine: lang === 'hi' ? 'के लिए' : 'FOR',
      forPos: lang === 'hi' ? 'after' : 'before',
      nameStyle: exterior['gold-foil-name'] ? 'foil-flat' : 'ink',
    };
    await L.labelFonts(opts);
    L.paintLabel(canvas.getContext('2d'), canvas.width, canvas.height, opts);
  }).catch(() => { /* the screen works without its picture */ });
  return wrap;
}

const ENVELOPE = `
<svg viewBox="0 0 240 150" aria-hidden="true">
  <defs>
    <linearGradient id="lk-paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#fff6ef"/>
    </linearGradient>
    <radialGradient id="lk-seal" cx="0.38" cy="0.32" r="0.75">
      <stop offset="0" stop-color="#e2603a"/><stop offset="1" stop-color="#b8361a"/>
    </radialGradient>
  </defs>
  <rect x="8" y="8" width="224" height="134" rx="12" fill="url(#lk-paper)" stroke="#efd4c3" stroke-width="2.5"/>
  <path d="M10 14 L120 92 L230 14" fill="none" stroke="#efd4c3" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M10 140 L92 76 M230 140 L148 76" fill="none" stroke="#f5e3d7" stroke-width="2" stroke-linecap="round"/>
  <g class="lk-seal">
    <circle cx="120" cy="92" r="27" fill="url(#lk-seal)"/>
    <circle cx="120" cy="92" r="21" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.5" stroke-dasharray="3 3"/>
    <rect x="110" y="91" width="20" height="14" rx="3" fill="none" stroke="#fff" stroke-width="2.6"/>
    <path d="M113.5 91v-4.5a6.5 6.5 0 0 1 13 0V91" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>
  </g>
</svg>`;

export function showLock({ names, pinLength = 4, hint = '', preview = false, verify, onBackToEdit, onChangePin, mount = document.body, world: worldIn = null, exterior = {} }) {
  let world = worldIn && typeof worldIn.then !== 'function' ? worldIn : null;
  const pending = worldIn && typeof worldIn.then === 'function' ? worldIn : null;
  const n = pinLength === 6 ? 6 : 4;
  const cells = Array.from({ length: n }, (_, i) => h('span', { class: 'lock__cell', attrs: { 'aria-hidden': 'true' }, dataset: { i: String(i) } }));
  const input = h('input', {
    class: 'lock__input',
    type: 'text',
    attrs: { inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'one-time-code', maxlength: String(n), enterkeyhint: 'go', autocorrect: 'off', spellcheck: 'false' },
  });
  const cellRow = h('div', { class: 'lock__cells', dataset: { len: String(n) } }, cells, input);
  const title = h('h1', { class: 'lock__title' });
  const eyebrow = h('p', { class: 'lock__eyebrow' });
  const sub = h('p', { class: 'lock__sub' });
  const msg = h('p', { class: 'lock__msg', attrs: { role: 'status', 'aria-live': 'polite' } });
  const hintText = h('span');
  const hintBox = hint ? h('div', { class: 'lock__hint' }, hintText) : null;
  const openBtn = h('button', { class: 'btn btn-primary lock__open', type: 'button' });
  const backLink = preview ? h('button', { class: 'btn-link', type: 'button' }) : null;
  const changeLink = preview ? h('button', { class: 'btn-link', type: 'button' }) : null;
  const tag = preview ? h('div', { class: 'lock__tag' }) : null;
  const langHost = h('div', { class: 'lock__lang' });

  // Classic (no 3D): the painted lid label instead of the old envelope. 3D: hidden (the box is there).
  const art = h('div', { class: 'lock__art' }, labelArt(names, exterior));
  void ENVELOPE;
  const inner = h('div', { class: 'lock__inner' },
      art,
      eyebrow,
      title,
      sub,
      cellRow,
      msg,
      hintBox,
      openBtn,
      preview ? h('div', { class: 'lock__links' }, backLink, changeLink) : null);
  const el = h('section', { class: ['lock', (world || pending) && 'lock--3d'], attrs: { role: 'dialog', 'aria-modal': 'true' } },
    tag,
    langHost,
    inner);

  const langSwitch = i18n.mountLangSwitch(langHost);

  /* ---- the 3D box behind the screen ---- */
  function frameWorld(cut = false, scale = 1) {
    if (!world) return;
    const T = world.THREE;
    world.frame({
      center: new T.Vector3(0.05, 0.84, 0.22),
      radius: 0.66 * scale,
      dir: new T.Vector3(0.28, 0.86, 0.74),
      fov: 30,
      // the box sits in whatever the PIN panel leaves free (it moves when the phone keyboard opens)
      safe: (sz) => {
        const r = inner.getBoundingClientRect();
        return sz.w >= 900
          ? { top: 64, bottom: 40, left: 24, right: Math.max(0, sz.w - r.left + 24) }
          : { top: 60, bottom: Math.max(0, sz.h - r.top + 10), left: 10, right: 10 };
      },
    }, { cut, duration: cut ? 0 : 1400 });
  }
  /** On arrival the camera leans in a touch (so a gold-foil highlight travels); a cut when reduced. */
  function arrive() {
    if (!world) return;
    frameWorld(true, prefersReducedMotion() ? 1 : 1.06);
    if (!prefersReducedMotion()) requestAnimationFrame(() => frameWorld(false, 1));
  }
  function syncDials() {
    if (!world) return;
    const v = input.value;
    for (let i = 0; i < n; i++) if (v[i] !== undefined) world.lock.setDigit(i, Number(v[i]));
  }
  const onResize = () => frameWorld(false);
  window.addEventListener('resize', onResize);
  // the keyboard opening moves the sheet up (world.css: bottom: var(--kb)); reframe onto the dials
  const offKb = onKeyboard(() => requestAnimationFrame(() => frameWorld(false)));
  if (pending) {
    pending.then((w) => {
      if (destroyed) return;
      if (!w) { el.classList.remove('lock--3d'); return; } // no 3D after all: the classic art
      world = w;
      arrive();
      syncDials();
    }, () => { if (!destroyed) el.classList.remove('lock--3d'); });
  }
  /** A 3D beat that must not hold the screen up for long (slow GPU, lost context). */
  const capped = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), sleep(ms)]);

  let defaultMsg = '';
  let msgFn = null; // the message under the cells (null = the default "ask {from}" line)
  let state = 'idle'; // idle | checking | ok | locked
  let lockTimer = 0;
  let destroyed = false;

  function render() {
    const from = names.fromFirst;
    eyebrow.textContent = i18n.t('lock.eyebrow');
    title.textContent = names.toFirst ? i18n.t('lock.for', { name: names.toFirst }) : i18n.t('lock.forYou');
    sub.textContent = from ? i18n.t('lock.sub', { from, n }) : i18n.t('lock.subAnon', { n });
    defaultMsg = from ? i18n.t('lock.ask', { from }) : i18n.t('lock.askAnon');
    msg.textContent = msgFn ? msgFn() : defaultMsg;
    if (hintBox) {
      hintText.replaceChildren(h('b', { text: from ? i18n.t('lock.hint', { from }) : i18n.t('lock.hint', { from: '' }) }), ' ', document.createTextNode(hint));
    }
    openBtn.textContent = i18n.t('lock.open');
    input.setAttribute('aria-label', i18n.t('lock.inputAria', { n }));
    if (tag) tag.textContent = i18n.t('lock.previewTag');
    if (backLink) backLink.textContent = i18n.t('lock.backToEdit');
    if (changeLink) changeLink.textContent = i18n.t('lock.changePin');
    el.setAttribute('aria-label', title.textContent);
  }
  render();
  const offLang = i18n.onLangChange(render);

  function paint() {
    const v = input.value;
    cells.forEach((c, i) => {
      c.textContent = v[i] || '';
      c.classList.toggle('is-current', i === Math.min(v.length, n - 1) && document.activeElement === input);
    });
  }

  /** fn() returns the text, so a language switch can re-render it; null shows the default line. */
  function setMsg(fn, kind = '') {
    msgFn = fn;
    msg.textContent = fn ? fn() : defaultMsg;
    msg.className = `lock__msg${kind ? ` is-${kind}` : ''}`;
    cellRow.classList.toggle('is-error', kind === 'error');
    cellRow.classList.toggle('is-ok', kind === 'ok');
  }

  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });

  async function submit() {
    if (state !== 'idle' || destroyed) return;
    audio.unlock();
    const pin = input.value;
    if (pin.length !== n) {
      setMsg(() => i18n.t('lock.typeAll', { n }), 'error');
      shake();
      input.focus();
      return;
    }
    state = 'checking';
    openBtn.classList.add('is-loading');
    let res;
    try {
      res = await verify(pin);
    } catch {
      res = { ok: false, error: 'network' };
    }
    // Closed meanwhile ("Back to edit", Escape, or the gift turned out to be expired).
    if (destroyed) return;
    openBtn.classList.remove('is-loading');
    if (res && res.ok) {
      state = 'ok';
      setMsg(() => i18n.t('lock.opening'), 'ok');
      if (world) {
        syncDials();
        await sleep(260);
        await capped(world.lock.open(), 1300);  // the shackle springs (clunk) and swings aside
        if (destroyed) return;
        await capped(world.dropLock(), 1700);   // slides down the string and lands on the table
        // The sheet stays put: its words dissolve, and the gate's words take their place on top.
        await Promise.all([...inner.children].map((c) => animate(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 })));
        if (destroyed) return;
        resolveDone();
        setTimeout(() => {
          if (destroyed) return;
          animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).then(() => destroy());
        }, 160);
        return;
      } else {
        audio.sfx('success');
        vibrate(12);
        await sleep(450);
      }
      await animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 380 });
      if (destroyed) return;
      destroy();
      resolveDone();
      return;
    }
    state = 'idle';
    if (res && res.error === 'locked') {
      lockFor(res.retryAfter || 600);
      return;
    }
    if (res && res.error === 'network') {
      setMsg(() => i18n.t('lock.network'), 'error');
      return;
    }
    input.value = '';
    paint();
    if (world) {
      world.lock.jerk(); // the shackle tugs against the thread (clunk)
      for (let i = n - 1; i >= 0; i--) setTimeout(() => { if (!destroyed && world) world.lock.setDigit(i, 0); }, 380 + (n - 1 - i) * 40);
    } else haptic('wrong');
    const left = res && Number.isFinite(res.attemptsLeft) ? res.attemptsLeft : null;
    setMsg(() => (left != null && left <= 3 ? i18n.t('lock.wrongLeft', { n: left }) : i18n.t('lock.wrong')), 'error');
    shake();
    vibrate([30, 40, 30]);
    input.focus();
  }

  function lockFor(seconds) {
    state = 'locked';
    input.disabled = true;
    openBtn.disabled = true;
    if (world) for (let i = 0; i < n; i++) world.lock.setDigit(i, BLANK_FACE);
    const until = Date.now() + seconds * 1000;
    const tick = () => {
      const left = Math.max(0, until - Date.now());
      if (left <= 0) {
        state = 'idle';
        input.disabled = false;
        openBtn.disabled = false;
        setMsg(null);
        return;
      }
      setMsg(() => i18n.t('lock.locked', { min: Math.max(1, Math.ceil((until - Date.now()) / 60000)) }), 'error');
      lockTimer = setTimeout(tick, 15000);
    };
    tick();
  }

  function shake() {
    cellRow.classList.remove('is-shaking');
    void cellRow.offsetWidth;
    cellRow.classList.add('is-shaking');
  }

  input.addEventListener('input', () => {
    const digits = toAsciiDigits(input.value).replace(/\D/g, '').slice(0, n);
    if (digits !== input.value) input.value = digits;
    if (msg.classList.contains('is-error') && state === 'idle') setMsg(null);
    paint();
    syncDials();
    if (digits) haptic('tick');
    if (digits.length === n) setTimeout(() => { if (input.value.length === n) submit(); }, 160);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  input.addEventListener('focus', paint);
  input.addEventListener('blur', paint);
  openBtn.addEventListener('click', () => { audio.sfx('tap'); submit(); });
  if (backLink) backLink.addEventListener('click', () => { destroy(); if (onBackToEdit) onBackToEdit(); });
  if (changeLink) changeLink.addEventListener('click', () => { destroy(); if (onChangePin) onChangePin(); });
  // Escape = "Back to edit" in the preview, wherever the focus is (phones don't focus the input).
  const onEscape = (e) => { if (e.key === 'Escape' && preview && onBackToEdit) { destroy(); onBackToEdit(); } };
  document.addEventListener('keydown', onEscape);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(lockTimer);
    document.removeEventListener('keydown', onEscape);
    window.removeEventListener('resize', onResize);
    offKb();
    offLang();
    langSwitch.dispose();
    el.remove();
  }

  mount.appendChild(el);
  paint();
  if (world) requestAnimationFrame(arrive); // once the panel is laid out: the shot avoids it
  // Focus without popping the keyboard over the title on small phones until the user taps.
  if (window.matchMedia('(min-width: 700px)').matches) setTimeout(() => input.focus({ preventScroll: true }), 300);

  return { el, done, destroy };
}

/**
 * "Dear {name}" gate shown to recipients after unlocking. Resolves on "Unwrap it". world: see showLock.
 * gift (after the PIN): with the pet-name extra the greeting uses it and, in 3D, a rubber stamp presses
 * "aka {pet}" onto the lid label.
 */
export function showGate({ names, mount = document.body, world = null, gift = null }) {
  const pet = gift && gift.addOns && typeof gift.addOns['pet-name'] === 'string' ? gift.addOns['pet-name'] : '';
  const dear = h('p', { class: 'gate__dear' });
  const text = h('p', { class: 'gate__text' });
  const from = h('p', { class: 'gate__from' });
  const cta = h('button', { class: 'btn btn-primary gate__cta', type: 'button' });
  const sound = h('p', { class: 'gate__sound' }, icon('soundOn'));
  const soundText = h('span');
  sound.appendChild(soundText);
  const floats = []; // (the old floating emoji are gone: nothing floats without a source)
  const langHost = h('div', { class: 'lock__lang' });
  const card = h('div', { class: 'gate__card' }, dear, text, from, cta, sound);
  const el = h('section', { class: ['gate', world && 'gate--3d'], attrs: { role: 'dialog', 'aria-modal': 'true' } },
    floats,
    langHost,
    card);
  const frameGate = () => {
    if (!world) return;
    // lean in over the lid: their name on the label, your name on the tag
    const T = world.THREE;
    const lidTop = world.box.lidTop;
    world.frame({
      center: new T.Vector3(0.08, lidTop, 0.06),
      radius: 0.62,
      dir: new T.Vector3(0.12, 1.0, 0.62),
      safe: (sz) => {
        const r = card.getBoundingClientRect();
        return sz.w >= 900 ? { top: 60, bottom: 40, left: 24, right: Math.max(0, sz.w - r.left + 24) } : { top: 60, bottom: Math.max(0, sz.h - r.top + 10), left: 10, right: 10 };
      },
    }, { duration: 1400 });
  };
  const langSwitch = i18n.mountLangSwitch(langHost);
  const render = () => {
    dear.textContent = pet && i18n.has('addon.pet-name.dear') ? i18n.t('addon.pet-name.dear', { pet }) : i18n.t('gate.dear', { name: pet || names.toFirst || names.to });
    text.textContent = i18n.t('gate.text');
    from.textContent = names.from ? i18n.t('gate.from', { from: names.from }) : '';
    cta.textContent = i18n.t('gate.cta');
    soundText.textContent = i18n.t('gate.sound');
  };
  render();
  const off = i18n.onLangChange(render);
  mount.appendChild(el);
  const reduced = prefersReducedMotion();
  // the gate's words fade in on the sheet the lock's words just left
  if (world) [...card.children].forEach((c) => animate(c, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 }));
  /* 3D: the camera leans over the lid, the 'from' tag lifts toward it, and a pet name is stamped. */
  let tagPivot = null;
  if (world) {
    requestAnimationFrame(frameGate); // once the card is laid out: the shot avoids it
    world.precompile();
    liftTag(world, reduced).then((p) => { tagPivot = p; });
    if (pet) setTimeout(() => { stampPet(world, pet).catch(() => {}); }, reduced ? 0 : 1700);
  }
  setTimeout(() => cta.focus({ preventScroll: true }), 400);
  return new Promise((resolve) => {
    cta.addEventListener('click', async () => {
      audio.unlock();
      audio.sfx('paper');
      vibrate(10);
      if (world) {
        const wide = window.innerWidth >= 900;
        settleTag(world, tagPivot, reduced);
        await animate(card, reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'translate(0, 0)' }, { transform: wide ? 'translateX(110%)' : 'translateY(110%)' }], { duration: reduced ? 200 : 420, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', essential: true });
      } else {
        await animate(el, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.04)' }], { duration: 520 });
      }
      off();
      langSwitch.dispose();
      el.remove();
      resolve();
    }, { once: true });
  });
}

/* ---- gate choreography on the box (3D) ---- */

/** The 'from' tag lifts on its thread and tilts its written face up toward the camera. */
async function liftTag(world, reduced) {
  const T = world.THREE;
  const tag = world.tag.object;
  const { tween, EASE } = await import('../three/motion.js');
  const from = { y: tag.position.y, rx: tag.rotation.x };
  tag.userData.rest = { ...from };
  if (reduced) { tag.position.y = from.y + 0.03; tag.rotation.x = -0.55; world.renderOnce(); return tag; }
  await sleep(1100); // after the camera starts its lean
  audio.sfx('paper');
  await tween(world.scope, { duration: 520, ease: EASE.hinge, onUpdate: (e) => { tag.position.y = from.y + 0.03 * e; tag.rotation.x = from.rx - 0.55 * e; } });
  void T;
  return tag;
}

function settleTag(world, tag, reduced) {
  if (!tag || !tag.userData.rest) return;
  const rest = tag.userData.rest;
  import('../three/motion.js').then(({ tween, EASE }) => {
    const y0 = tag.position.y;
    const r0 = tag.rotation.x;
    tween(world.scope, { duration: reduced ? 0 : 380, ease: EASE.settle, onUpdate: (e) => { tag.position.y = y0 + (rest.y - y0) * e; tag.rotation.x = r0 + (rest.rx - r0) * e; } });
  });
}

/** A rubber stamp comes down onto the label and leaves "aka {pet}" under their name. */
async function stampPet(world, pet) {
  const T = world.THREE;
  const { createStamp } = await import('../box/parts/stamp.js');
  const stamp = world.parts.stamp || world.keep('stamp', createStamp(T, world.kit));
  const label = world.label;
  // under the name, toward the label's lower left (label-local: x right, z toward the viewer)
  const at = label.object.localToWorld(new T.Vector3(-label.width * 0.26, 0.002, label.depth * 0.3));
  const words = i18n.tIn(world.lang, 'box.aka', { pet });
  world.wake();
  await stamp.press(at, {
    rotate: label.object.rotation.y,
    onContact: () => {
      label.repaint({ aka: words });
      audio.sfx('thud');
      haptic('land');
    },
  });
}
