/**
 * The editor shell: peach side panel (brand, giant step number, title, subtitle, step list),
 * the form column, the fixed footer (Back + CTA) and the top-right tools (language + sound).
 *
 * createShell(root, { onBack, onCta }) -> {
 *   body, cta, back,
 *   render({ step, total, title, sub, listCount, ctaLabel, ctaDisabled, showBack }),
 *   setCtaDisabled(bool), setTyping(bool)
 * }
 */
import { h, fromHTML } from '../core/dom.js';
import { t, mountLangSwitch } from '../core/i18n.js';
import { mountMuteButton } from '../core/audio.js';
import { icon } from '../core/ui.js';
import { isChristmas, isRecap } from '../core/occasion.js';
import { POLICY_PATHS } from './checkout.js';

const STROKE = 'fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
const DOODLES = {
  balloon: (c) => `<svg viewBox="0 0 32 40" ${STROKE} stroke="${c}"><path d="M16 3c6 0 10 5 10 11 0 7-5.4 12-10 12S6 21 6 14C6 8 10 3 16 3z"/><path d="M14.5 26.2l1.5 2.3 1.5-2.3"/><path d="M16 28.6c-2 3 2 4.4 0 7.6"/><path d="M11 10.5c.8-2.2 2.4-3.4 4-3.7"/></svg>`,
  star: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><path d="M16 3.5l3.6 7.6 8.2 1.1-6 5.7 1.5 8.2L16 22.2l-7.3 3.9 1.5-8.2-6-5.7 8.2-1.1z"/></svg>`,
  gift: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><rect x="5" y="12" width="22" height="6" rx="1.2"/><path d="M7 18v9h18v-9M16 12v15"/><path d="M16 12s-2.6-5.8-5.6-4.6C8 8.4 9.6 12 16 12zM16 12s2.6-5.8 5.6-4.6C24 8.4 22.4 12 16 12z"/></svg>`,
  cake: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><path d="M5 27h22"/><path d="M7 27v-9a2 2 0 012-2h14a2 2 0 012 2v9"/><path d="M7 20.5c1.6 0 1.6 1.4 3.2 1.4s1.6-1.4 3.2-1.4 1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4 1.6 1.4 3.2 1.4"/><path d="M16 16v-4"/><path d="M16 6.5c1.2 1.3 1.6 2.4 1.2 3.2a1.3 1.3 0 01-2.4 0c-.4-.8 0-1.9 1.2-3.2z"/></svg>`,
  popper: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><path d="M6 27l5.5-14.5 9 9z"/><path d="M15 9l1-4M20 12l4-2M21 6l1.5-1.5M24 16l3 .5"/><circle cx="25.5" cy="7.5" r="1"/></svg>`,
  heart: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><path d="M16 26s-10-6.2-10-13.4A5.6 5.6 0 0116 9.3a5.6 5.6 0 0110 3.3C26 19.8 16 26 16 26z"/></svg>`,
  tree: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><path d="M16 3.5l6 7.5h-3l5 6.5h-3.5L26 25H6l5.5-7.5H8l5-6.5h-3z"/><path d="M14 25v4h4v-4"/></svg>`,
  bauble: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><circle cx="16" cy="19" r="9"/><path d="M13.5 10V7.5h5V10M16 7.5V4"/><path d="M7.5 17c4 2.6 13 2.6 17 0"/></svg>`,
  flake: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><path d="M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22"/><path d="M13 6.5l3 2.5 3-2.5M13 25.5l3-2.5 3 2.5"/></svg>`,
  record: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="7.5"/><circle cx="16" cy="16" r="2.4"/></svg>`,
  note: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><path d="M12 24.5a3 3 0 1 1-2.2-2.9V9.2L24 6.5v12.2a3 3 0 1 1-2.2-2.9V10"/></svg>`,
  sleeve: (c) => `<svg viewBox="0 0 32 32" ${STROKE} stroke="${c}"><rect x="6" y="5" width="20" height="22" rx="2"/><circle cx="16" cy="16" r="5.5"/><circle cx="16" cy="16" r="1.6"/></svg>`,
};
const COLORS = isRecap() ? ['#e4c27a', '#c9a15b', '#f0ddb0'] : isChristmas() ? ['#ffc95c', '#ff9fb0', '#8fe0b4'] : ['#ff6f52', '#e39a2e', '#c0431c'];
/** What stands in for each birthday doodle on the Christmas builder. */
const CHRISTMAS_DOODLES = { balloon: 'bauble', cake: 'tree', popper: 'flake' };
/** What stands in for each birthday doodle on the yearly-recap builder. */
const RECAP_DOODLES = { balloon: 'record', cake: 'sleeve', popper: 'note', gift: 'record', heart: 'note' };

// [name, x%, y%, rotation, scale] — desktop panel (empty areas around the text)
const LAYOUT_DESKTOP = [
  ['balloon', 50, 2.5, -8, 1.1], ['star', 57, 8.5, 6, 0.95], ['gift', 70, 7.6, -4, 1.05], ['popper', 84, 14, 10, 0.85],
  ['cake', 64, 25, -14, 0.9], ['balloon', 35, 53, 4, 0.95], ['cake', 66, 57, 8, 0.95], ['star', 73, 54, -12, 0.85], ['gift', 86, 54, 12, 0.9],
];
// mobile: only beside the step number, where no text runs
const LAYOUT_MOBILE = [['balloon', 58, 22, -8, 0.78], ['star', 71, 30, 8, 0.66], ['gift', 84, 21, -6, 0.72]];

function renderDoodles(host, mobile) {
  host.replaceChildren();
  const layout = mobile ? LAYOUT_MOBILE : LAYOUT_DESKTOP;
  layout.forEach(([name, x, y, rot, scale], i) => {
    const drawing = DOODLES[(isRecap() && RECAP_DOODLES[name]) || (isChristmas() && CHRISTMAS_DOODLES[name]) || name];
    const svg = fromHTML(drawing(COLORS[i % COLORS.length]));
    svg.setAttribute('aria-hidden', 'true');
    svg.style.left = `${x}%`;
    svg.style.top = `${y}%`;
    svg.style.transform = `rotate(${rot}deg) scale(${scale})`;
    host.appendChild(svg);
  });
}

/**
 * The quiet "About · Pricing · … · Delivery" line. Two copies: in the panel on desktop, and at the
 * end of the form column on phones (above the fixed footer's space). CSS shows one at a time.
 * Links open in a new tab so the draft (and any upload in progress) stays put.
 */
function legalNav(where) {
  const links = LEGAL.map((key) => h('a', { attrs: { href: POLICY_PATHS[key], target: '_blank', rel: 'noopener' }, dataset: { key } }));
  const nav = h('nav', { class: ['es-legal', `es-legal--${where}`] },
    links.flatMap((a, i) => (i ? [h('span', { class: 'es-legal-sep', text: '·', attrs: { 'aria-hidden': 'true' } }), a] : [a])));
  nav.paint = () => {
    nav.setAttribute('aria-label', t('legal.aria'));
    for (const a of links) a.textContent = t(`legal.${a.dataset.key}`);
  };
  return nav;
}
const LEGAL = ['about', 'pricing', 'contact', 'terms', 'privacy', 'delivery'];

export function createShell(root, { onBack, onCta }) {
  const art = h('div', { class: 'es-art', attrs: { 'aria-hidden': 'true' } });
  const panelBack = h('button', { class: 'es-pb', type: 'button' }, icon('arrowLeft'));
  const brandMark = h('img', {
    class: 'es-brand__mark',
    attrs: { src: '/img/brand/wishora-mark-128.png', alt: '', width: '22', height: '22', decoding: 'async' },
  });
  const brandName = h('span', { class: 'es-brand__name' });
  const brand = h('a', { class: 'es-brand', attrs: { href: isRecap() ? '/yearly-recaps' : isChristmas() ? '/christmas' : '/' } }, brandMark, brandName);
  const big = h('span', { class: 'es-big' });
  const of = h('span', { class: 'es-of' });
  const title = h('h1', { class: 'es-title' });
  const sub = h('p', { class: 'es-sub' });
  const list = h('ol', { class: 'es-list' });
  const legalPanel = legalNav('panel');
  const legalMain = legalNav('main');
  const panel = h('aside', { class: 'es-panel' },
    art,
    h('div', { class: 'es-row' }, panelBack, brand),
    h('div', { class: 'es-num' }, big, of),
    title,
    sub,
    list,
    legalPanel);

  const body = h('div', { class: 'es-body' });
  const main = h('main', { class: 'es-main' }, body, legalMain);

  const back = h('button', { class: 'btn btn-secondary', type: 'button' }, icon('arrowLeft', 'btn-icon'), h('span', { class: 'btn-label' }));
  const ctaLabel = h('span', { class: 'btn-label' });
  const cta = h('button', { class: 'btn btn-primary es-cta', type: 'button' }, ctaLabel, icon('arrowRight', 'btn-icon'));
  const foot = h('footer', { class: 'es-foot' }, back, cta);

  const tools = h('div', { class: 'es-tools' });
  mountLangSwitch(tools);
  const muteBtn = mountMuteButton(tools, () => ({ mute: t('common.mute'), unmute: t('common.unmute') }));

  const es = h('div', { class: 'es' }, panel, main, foot, tools);
  root.replaceChildren(es);

  back.addEventListener('click', () => onBack && onBack());
  panelBack.addEventListener('click', () => onBack && onBack());
  cta.addEventListener('click', () => onCta && onCta());

  const mq = window.matchMedia('(max-width: 767.98px)');
  const paintArt = () => renderDoodles(art, mq.matches);
  paintArt();
  if (mq.addEventListener) mq.addEventListener('change', paintArt);

  let last = null;
  function render(state) {
    const stepChanged = last && last.step !== state.step;
    last = state;
    const { step, total, title: tt, sub: ss, listCount, ctaLabel: cl, ctaDisabled, showBack } = state;
    if (stepChanged) {
      // Replay the panel's entrance; render() also runs on every keystroke, so only on a new step.
      for (const node of [big.parentElement, title, sub]) {
        node.classList.remove('is-entering');
        void node.offsetWidth;
        node.classList.add('is-entering');
      }
    }
    es.classList.toggle('is-first', !showBack);
    brandName.textContent = t('brand.product');
    big.textContent = String(step).padStart(2, '0');
    of.textContent = t('nav.of', { n: String(total).padStart(2, '0') });
    big.parentElement.setAttribute('aria-label', t('nav.stepAria', { n: step, total }));
    title.textContent = tt;
    sub.textContent = ss;
    list.replaceChildren(...Array.from({ length: listCount }, (_, i) => {
      const n = i + 1;
      return h('li', { class: [n === step && 'is-current', n < step && 'is-done'], attrs: { 'aria-current': n === step ? 'step' : null } },
        h('span', { text: String(n).padStart(2, '0') }),
        h('span', { text: t(`list.${n}`) }));
    }));
    legalPanel.paint();
    legalMain.paint();
    back.querySelector('.btn-label').textContent = t('nav.back');
    back.hidden = !showBack;
    panelBack.setAttribute('aria-label', t('nav.back'));
    ctaLabel.textContent = cl;
    setCtaDisabled(ctaDisabled);
    muteBtn.refreshLabel(); // its label follows the language too
  }

  function setCtaDisabled(disabled) {
    // Stays clickable so a press can explain what's missing.
    cta.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  }

  function setTyping(on) {
    es.classList.toggle('is-typing', !!on);
  }

  // On phones, let the footer scroll with the form while the keyboard is up.
  let typingTimer = 0;
  body.addEventListener('focusin', (e) => {
    if (!mq.matches) return;
    if (e.target.matches('input:not([type=file]), textarea')) { clearTimeout(typingTimer); setTyping(true); }
  });
  body.addEventListener('focusout', () => {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      if (!body.contains(document.activeElement) || !document.activeElement.matches('input, textarea')) setTyping(false);
    }, 120);
  });

  return { root: es, body, cta, back, render, setCtaDisabled, setTyping, rerender: () => last && render(last) };
}
