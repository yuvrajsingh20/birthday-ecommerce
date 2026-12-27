/**
 * What a buyer sees in a recap maker once they have paid: their recap is ready to share, to watch or to
 * change.
 *
 *   createReady({ root, order, what, edit, small, onShare, onEdit, onAnother }) -> { el, destroy() }
 *     order   core/store.js getOrder(): the paid order of this browser
 *     what    'recap' or 'mixtape recap'; edit: the button that changes it; small: the line under it
 *   createDeleted({ root, order, what, onAnother }) -> the same, once they have deleted it in the share sheet
 *
 * paidPage() is the page and the card of the six steps (maker.css .rk-wz…) without their hearts; edit.js
 * uses it too.
 */
import { h, fromHTML } from '../core/dom.js';
import { mountMuteButton } from '../core/audio.js';
import { isFreeOrder } from '../core/store.js';

/** The arrow of the round back buttons. */
export const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 5l-7 7 7 7"/></svg>';

/** Puts the page into `root`; what is on it goes into `card`. Only with onBack there is a back button. */
export function paidPage(root, { title, sub, onBack = null }) {
  const heading = h('h1', { class: 'rk-wz__title', text: title, attrs: { tabindex: '-1' } });
  const card = h('div', { class: 'rk-wz__card' }, heading, h('p', { class: 'rk-wz__sub', text: sub }));
  const top = h('header', { class: 'rk-wz__top' }, onBack
    ? h('button', { class: 'rk-round', type: 'button', attrs: { 'aria-label': 'Back' }, on: { click: () => onBack() } }, fromHTML(BACK))
    : h('span'));
  const sound = mountMuteButton(top, { mute: 'Mute music', unmute: 'Unmute music' });
  sound.classList.add('rk-round', 'is-glass');
  const el = h('main', { class: 'rk rk-wz' }, top, h('div', { class: 'rk-wz__room' }, card));
  root.appendChild(el);
  heading.focus({ preventScroll: true });
  return { el, card, destroy() { sound.dispose(); el.remove(); } };
}

export function createReady({ root, order, what, edit, small, onShare, onEdit, onAnother }) {
  const name = String(order.recipient || '').trim();
  const page = paidPage(root, {
    title: `${name ? `${name}'s` : 'Your'} ${what} is ready`,
    sub: 'Send the link and the PIN together with your own words.',
  });
  const another = () => {
    if (window.confirm(`Start a new ${what}? ${name ? `${name}'s ${what}` : 'This one'} stays open through its link. This page won't show it again, so save the link and the PIN first.`)) onAnother();
  };
  page.card.classList.add('rk-af__ready');
  page.card.append(
    h('div', { class: 'rk-af__actions' },
      h('button', { class: 'rk-btn', type: 'button', text: 'Share the link', on: { click: () => onShare() } }),
      h('a', { class: 'rk-btn is-line', href: order.url, target: '_blank', rel: 'noopener', text: 'Watch it' }),
      h('button', { class: 'rk-btn is-line', type: 'button', text: edit, on: { click: () => onEdit() } }),
      h('button', { class: 'rk-af__quiet', type: 'button', text: `Make another ${what}`, on: { click: another } })),
    h('p', { class: 'rk-af__small', text: small }));
  return page;
}

export function createDeleted({ root, order, what, onAnother }) {
  const page = paidPage(root, { title: `This ${what} is deleted`, sub: 'The link no longer works.' });
  const invoice = isFreeOrder(order) ? null : h('a', { class: 'rk-btn is-line', href: `/invoice.html?gift=${encodeURIComponent(order.giftId)}&lang=en`, target: '_blank', rel: 'noopener', text: 'View invoice' });
  page.card.classList.add('rk-af__ready');
  page.card.append(h('div', { class: 'rk-af__actions' },
    h('button', { class: 'rk-btn', type: 'button', text: `Make another ${what}`, on: { click: () => onAnother() } }),
    invoice));
  return page;
}
