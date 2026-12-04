/**
 * The editor shell (spec §3.3, §3.4): the rag-paper panel, the form column, the fixed footer
 * (Back + CTA, with the running-total line above them) and the language + sound pills.
 *
 * Desktop (>= 768 px): the panel is 42% wide (at least 480 px). From the top: the brand row, the
 * stamped step number ("02", Eczar 800 sindoor, rotated per step, speckled like stamp ink) with
 * "/ 05", the title, the sub-line, the step list as a row of small kraft tags, and below them the mat
 * window: an EMPTY `.wb-host` that fills the rest of the panel (16 px inset), where the workbench
 * mounts its 3D canvas.
 * Phone (< 768 px): the panel is a sticky 200 px band: the `.wb-host` window (160 px, full bleed) with
 * rag pill controls over its corners (Back left; EN|हिंदी and sound right), over a 40 px rag strip
 * with the stamped number and the title on one line. The sub-line moves to the top of the form.
 * While typing (`.es.is-typing`, phones) the band collapses to 128 px: a 96 px window over a 32 px
 * strip. The canvas is never resized for it: `.wb-host` keeps its 160 px and moves up 32 px inside the
 * clipping window. "Typing" means a text field of the form has focus AND the on-screen keyboard is
 * really open (spec §3.4: core/viewport.js, visual viewport under 75% of the window; or, in browsers
 * that shrink the whole window for the keyboard, the window under 75% of its height at this width).
 * A hardware keyboard or a focused checkbox never collapses the band.
 *
 * The footer's real height (it grows by the running-total line) is kept in --footer-h on <html>, so
 * the toast stack and the form's bottom padding clear it.
 *
 * createShell(root, { onBack, onCta }) -> {
 *   root, body, cta, back, tools, win, foot,
 *   wbHost,   // the empty .wb-host element (the workbench mounts its canvas here)
 *   total,    // <p class="es-total" hidden aria-live="polite"> above the footer buttons (extras total)
 *   render({ step, total, title, sub, listCount, ctaLabel, ctaDisabled, showBack }),
 *   setCtaDisabled(bool), setTyping(bool), rerender(),
 *   isTyping(), onTyping(fn(on)) -> off   // the band collapse state (the workbench reframes on it)
 * }
 */
import { h } from '../core/dom.js';
import { t, mountLangSwitch } from '../core/i18n.js';
import { mountMuteButton } from '../core/audio.js';
import { icon } from '../core/ui.js';
import { onKeyboard, keyboard } from '../core/viewport.js';

/** A text field that brings up the on-screen keyboard (not a checkbox, radio or file picker). */
const TEXT_FIELD = 'input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea';

export function createShell(root, { onBack, onCta }) {
  /* ---- panel: text block (desktop) / strip (phone) ---- */
  const brand = h('span', { class: 'es-brand' });
  const big = h('span', { class: 'es-big', attrs: { 'aria-hidden': 'true' } });
  const dot = h('span', { class: 'es-dot', text: '·', attrs: { 'aria-hidden': 'true' } });
  const of = h('span', { class: 'es-of', attrs: { 'aria-hidden': 'true' } });
  const numText = h('span', { class: 'sr-only' });
  const num = h('div', { class: 'es-num' }, big, dot, of, numText);
  const title = h('h1', { class: 'es-title' });
  const sub = h('p', { class: 'es-sub' });
  const list = h('ol', { class: 'es-list' });
  const head = h('div', { class: 'es-head' },
    h('div', { class: 'es-row' }, brand),
    h('div', { class: 'es-line' }, num, title),
    sub,
    list);

  /* ---- the mat window: the workbench's canvas goes in .wb-host (kept empty here) ---- */
  const wbHost = h('div', { class: 'wb-host', attrs: { 'aria-hidden': 'true' } });
  const panelBack = h('button', { class: 'es-pb', type: 'button' }, icon('arrowLeft'), h('span', { class: 'es-pb-label' }));
  const win = h('div', { class: 'es-window' }, wbHost, panelBack);

  const panel = h('aside', { class: 'es-panel' }, head, win);

  /* ---- form column ---- */
  const subForm = h('p', { class: 'es-sub es-sub--form' });
  const body = h('div', { class: 'es-body' });
  const main = h('main', { class: 'es-main' }, subForm, body);

  /* ---- footer: running total (extras), Back, CTA ---- */
  const total = h('p', { class: 'es-total', attrs: { 'aria-live': 'polite' } });
  total.hidden = true;
  const back = h('button', { class: 'btn btn-secondary es-back', type: 'button' }, icon('arrowLeft', 'btn-icon'), h('span', { class: 'btn-label' }));
  const ctaLabel = h('span', { class: 'btn-label' });
  const cta = h('button', { class: 'btn btn-primary es-cta', type: 'button' }, ctaLabel, icon('arrowRight', 'btn-icon'));
  const foot = h('footer', { class: 'es-foot' }, total, back, cta);

  /* ---- language + sound: rag pills (top right; over the band's corner on phones) ---- */
  const tools = h('div', { class: 'es-tools' });
  mountLangSwitch(tools);
  const muteBtn = mountMuteButton(tools, () => ({ mute: t('common.mute'), unmute: t('common.unmute') }));

  const es = h('div', { class: 'es' }, panel, main, foot, tools);
  root.replaceChildren(es);

  back.addEventListener('click', () => onBack && onBack());
  panelBack.addEventListener('click', () => onBack && onBack());
  cta.addEventListener('click', () => onCta && onCta());

  const mq = window.matchMedia('(max-width: 767.98px)');

  let last = null;
  function render(state) {
    last = state;
    const { step, total: count, title: tt, sub: ss, listCount, ctaLabel: cl, ctaDisabled, showBack } = state;
    es.classList.toggle('is-first', !showBack);
    es.dataset.step = String(step);
    brand.textContent = t('brand.product');
    big.textContent = String(step).padStart(2, '0');
    of.textContent = t('nav.of', { n: String(count).padStart(2, '0') });
    numText.textContent = t('nav.stepAria', { n: step, total: count });
    title.textContent = tt;
    sub.textContent = ss;
    subForm.textContent = ss;
    list.setAttribute('aria-label', t('nav.steps'));
    list.replaceChildren(...Array.from({ length: listCount }, (_, i) => {
      const n = i + 1;
      const current = n === step;
      const done = n < step;
      return h('li', { class: ['es-tag', current && 'is-current', done && 'is-done'], attrs: { 'aria-current': current ? 'step' : null } },
        h('span', { class: 'es-tag-hole', attrs: { 'aria-hidden': 'true' } }),
        h('span', { class: 'es-tag-n', text: String(n).padStart(2, '0') }),
        h('span', { class: current ? 'es-tag-label' : 'sr-only', text: t(`list.${n}`) }),
        done ? h('span', { class: 'es-tag-tick', attrs: { 'aria-hidden': 'true' } }) : null,
        done ? h('span', { class: 'sr-only', text: t('nav.done') }) : null);
    }));
    back.querySelector('.btn-label').textContent = t('nav.back');
    back.hidden = !showBack;
    panelBack.querySelector('.es-pb-label').textContent = t('nav.back');
    panelBack.setAttribute('aria-label', t('nav.back'));
    ctaLabel.textContent = cl;
    setCtaDisabled(ctaDisabled);
    muteBtn.refreshLabel(); // its label follows the language too
  }

  function setCtaDisabled(disabled) {
    // Stays clickable so a press can explain what's missing. The style change (ink outline -> sindoor
    // fill) is a 240 ms transition: the button "inks itself" when the step becomes valid.
    cta.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  }

  /* ---- typing (phones): the band collapses and the footer scrolls with the form, but only while a
     text field has focus AND the on-screen keyboard is really up ---- */
  const typingFns = new Set();
  let fieldFocused = false;
  let kbOpen = keyboard().open;
  let typing = false;
  // Browsers that shrink the whole window for the keyboard (some Android WebViews, older Chrome) never
  // shrink the visual viewport below the window: there the window itself loses a quarter of its height.
  let tallest = { w: window.innerWidth, h: window.innerHeight };
  const windowShrunk = () => {
    if (window.innerWidth !== tallest.w) tallest = { w: window.innerWidth, h: window.innerHeight };
    else if (window.innerHeight > tallest.h) tallest.h = window.innerHeight;
    return window.innerHeight < tallest.h * 0.75;
  };
  function syncTyping() {
    const on = mq.matches && fieldFocused && (kbOpen || windowShrunk());
    if (on === typing) return;
    typing = on;
    es.classList.toggle('is-typing', on);
    for (const fn of [...typingFns]) { try { fn(on); } catch (err) { console.error(err); } }
  }
  /** Force the field-focus state (main.js resets it when a step's focused input is removed). */
  function setTyping(on) {
    fieldFocused = !!on;
    syncTyping();
  }

  let typingTimer = 0;
  body.addEventListener('focusin', (e) => {
    if (e.target.matches(TEXT_FIELD)) { clearTimeout(typingTimer); fieldFocused = true; syncTyping(); }
  });
  body.addEventListener('focusout', () => {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      const a = document.activeElement;
      if (!a || !body.contains(a) || !a.matches(TEXT_FIELD)) { fieldFocused = false; syncTyping(); }
    }, 120);
  });
  const offKb = onKeyboard((open) => { kbOpen = open; syncTyping(); });
  const onWinResize = () => syncTyping();
  window.addEventListener('resize', onWinResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onWinResize);
  const onMq = () => syncTyping();
  if (mq.addEventListener) mq.addEventListener('change', onMq);

  /* ---- --footer-h: the footer's natural height (the running-total line makes it taller) ----
     Measured from its rows, not its own box (which has min-height: var(--footer-h)), so it can shrink
     back when the total goes away; only the rows are observed, so setting it never loops. Skipped while
     typing on a phone, when the footer sits static in the flow. */
  let footH = 0;
  function measureFoot() {
    if (typing || !foot.isConnected) return;
    const cs = getComputedStyle(foot);
    if (cs.position !== 'fixed') return;
    const px = (v) => parseFloat(v) || 0;
    const pad = px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
    let row1 = 0;
    if (!total.hidden) {
      const ts = getComputedStyle(total);
      row1 = total.offsetHeight + px(ts.marginTop) + px(ts.marginBottom);
    }
    const row2 = Math.max(back.offsetHeight, cta.offsetHeight);
    const hgt = Math.ceil(pad + row1 + row2);
    if (!row2 || hgt === footH) return;
    footH = hgt;
    document.documentElement.style.setProperty('--footer-h', `${hgt}px`);
  }
  let footRo = null;
  if (typeof ResizeObserver === 'function') {
    footRo = new ResizeObserver(() => measureFoot());
    footRo.observe(total);
    footRo.observe(cta);
    footRo.observe(back);
  }
  requestAnimationFrame(measureFoot);

  return {
    root: es,
    body,
    cta,
    back,
    tools,
    win,
    foot,
    wbHost,
    total,
    render,
    setCtaDisabled,
    setTyping,
    rerender: () => last && render(last),
    isTyping: () => typing,
    onTyping(fn) { typingFns.add(fn); return () => typingFns.delete(fn); },
    /** The footer's total line was shown or hidden: re-measure now (also observed). */
    measureFoot,
    destroy() {
      offKb();
      window.removeEventListener('resize', onWinResize);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', onWinResize);
      if (mq.removeEventListener) mq.removeEventListener('change', onMq);
      if (footRo) footRo.disconnect();
      typingFns.clear();
      document.documentElement.style.removeProperty('--footer-h');
    },
  };
}
