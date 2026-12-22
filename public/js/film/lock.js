/**
 * Lock screen: the recipient types the PIN to open the gift. The creator sees the same screen in
 * preview (with "Back to edit" / "Change PIN").
 *
 * showLock({
 *   names: { to, toFirst, from, fromFirst }, pinLength, hint, preview,
 *   verify: async (pin) => ({ ok: true } | { ok: false, error: 'wrong'|'locked'|'network', attemptsLeft, retryAfter }),
 *   onBackToEdit, onChangePin,
 * }) -> { el, done: Promise<void>, destroy() }
 */
import { h, fromHTML, animate, sleep, vibrate, toAsciiDigits } from '../core/dom.js';
import * as i18n from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon } from '../core/ui.js';
import { getConfig } from '../core/api.js';
import { isChristmas } from '../core/occasion.js';

const footSep = () => h('span', { class: 'svc-foot__sep', text: '·', attrs: { 'aria-hidden': 'true' } });

/**
 * "{brand} · Privacy · Report a problem" under the recipient's screens (lock screen, gift pages):
 * the recipient never signed up for anything, so they can see who runs this, read the privacy
 * policy and report a problem (the contact page asks for the gift link in the message).
 */
export function serviceFooter(className = '') {
  const brand = h('span', { class: 'svc-foot__brand' });
  const brandSep = footSep();
  brand.hidden = true;
  brandSep.hidden = true;
  const privacy = h('a', { attrs: { href: '/privacy-policy', target: '_blank', rel: 'noopener noreferrer' } });
  const report = h('a', { attrs: { href: '/contact', target: '_blank', rel: 'noopener noreferrer' } });
  const el = h('nav', { class: ['svc-foot', className] }, brand, brandSep, privacy, footSep(), report);
  const render = () => {
    el.setAttribute('aria-label', i18n.t('page.footAria'));
    privacy.textContent = i18n.t('page.footPrivacy');
    report.textContent = i18n.t('page.footReport');
  };
  render();
  const off = i18n.onLangChange(() => { if (el.isConnected) render(); else off(); });
  getConfig().then((cfg) => {
    const name = (cfg.business && cfg.business.brandName) || cfg.brand || '';
    const paths = (cfg.business && cfg.business.policies) || {};
    if (/^\/[a-z0-9-]+$/.test(paths.privacy || '')) privacy.setAttribute('href', paths.privacy);
    if (/^\/[a-z0-9-]+$/.test(paths.contact || '')) report.setAttribute('href', paths.contact);
    if (!name) return;
    brand.textContent = name;
    brand.hidden = false;
    brandSep.hidden = false;
  }).catch(() => {});
  return el;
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

/** Christmas: the same envelope in red paper with a gold seal, like the letter inside the film. */
const RED_ENVELOPE = [
  ['stop-color="#ffffff"', 'stop-color="#e4475f"'], ['stop-color="#fff6ef"', 'stop-color="#c02a45"'],
  ['stroke="#efd4c3"', 'stroke="#a31c36"'], ['stroke="#efd4c3"', 'stroke="#a31c36"'], ['stroke="#f5e3d7"', 'stroke="#ad2440"'],
  ['stop-color="#e2603a"', 'stop-color="#f7cd62"'], ['stop-color="#b8361a"', 'stop-color="#c98a26"'],
].reduce((svg, [from, to]) => svg.replace(from, to), ENVELOPE);

export function showLock({ names, pinLength = 4, hint = '', preview = false, verify, onBackToEdit, onChangePin, mount = document.body }) {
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
  const hintBox = hint ? h('div', { class: 'lock__hint' }, icon('bulb'), hintText) : null;
  const openBtn = h('button', { class: 'btn btn-primary lock__open', type: 'button' });
  const backLink = preview ? h('button', { class: 'btn-link', type: 'button' }) : null;
  const changeLink = preview ? h('button', { class: 'btn-link', type: 'button' }) : null;
  const tag = preview ? h('div', { class: 'lock__tag' }) : null;
  const langHost = h('div', { class: 'lock__lang' });

  const el = h('section', { class: 'lock', attrs: { role: 'dialog', 'aria-modal': 'true' } },
    tag,
    langHost,
    h('div', { class: 'lock__inner' },
      h('div', { class: 'lock__art' }, fromHTML(isChristmas() ? RED_ENVELOPE : ENVELOPE)),
      eyebrow,
      title,
      sub,
      cellRow,
      msg,
      hintBox,
      openBtn,
      preview ? h('div', { class: 'lock__links' }, backLink, changeLink) : serviceFooter('lock__foot')));

  const langSwitch = i18n.mountLangSwitch(langHost);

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
      audio.sfx('success');
      vibrate(12);
      await sleep(450);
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
    offLang();
    langSwitch.dispose();
    el.remove();
  }

  mount.appendChild(el);
  paint();
  // Focus without popping the keyboard over the title on small phones until the user taps.
  if (window.matchMedia('(min-width: 700px)').matches) setTimeout(() => input.focus({ preventScroll: true }), 300);

  return { el, done, destroy };
}

/** "Dear {name}" gate shown to recipients after unlocking. Resolves on "Unwrap it". */
export function showGate({ names, mount = document.body }) {
  const dear = h('p', { class: 'gate__dear' });
  const text = h('p', { class: 'gate__text' });
  const from = h('p', { class: 'gate__from' });
  const cta = h('button', { class: 'btn btn-primary gate__cta', type: 'button' });
  const sound = h('p', { class: 'gate__sound' }, icon('soundOn'));
  const soundText = h('span');
  sound.appendChild(soundText);
  const floats = (isChristmas() ? ['🎄', '✨', '❄️', '🎁', '⭐'] : ['🎈', '✨', '💛', '🎀', '🎂']).map((e, i) => h('span', {
    class: 'gate__float',
    text: e,
    attrs: { 'aria-hidden': 'true' },
    style: { left: `${8 + i * 20}%`, top: `${i % 2 ? 12 : 78}%`, animationDelay: `${i * -1.3}s` },
  }));
  const langHost = h('div', { class: 'lock__lang' });
  const el = h('section', { class: 'gate', attrs: { role: 'dialog', 'aria-modal': 'true' } },
    floats,
    langHost,
    h('div', { class: 'gate__card' }, dear, text, from, cta, sound));
  const langSwitch = i18n.mountLangSwitch(langHost);
  const render = () => {
    dear.textContent = i18n.t('gate.dear', { name: names.toFirst || names.to });
    text.textContent = i18n.t('gate.text');
    from.textContent = names.from ? i18n.t('gate.from', { from: names.from }) : '';
    cta.textContent = i18n.t('gate.cta');
    soundText.textContent = i18n.t('gate.sound');
  };
  render();
  const off = i18n.onLangChange(render);
  mount.appendChild(el);
  setTimeout(() => cta.focus({ preventScroll: true }), 400);
  return new Promise((resolve) => {
    cta.addEventListener('click', async () => {
      audio.unlock();
      // Christmas: the film's song starts in this tap (iOS only allows play() inside one); it has been
      // buffering since the page opened. The birthday film starts its music in its first scene.
      if (isChristmas()) audio.playMusic('theme');
      audio.sfx('paper');
      vibrate(10);
      await animate(el, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.04)' }], { duration: 520 });
      off();
      langSwitch.dispose();
      el.remove();
      resolve();
    }, { once: true });
  });
}
