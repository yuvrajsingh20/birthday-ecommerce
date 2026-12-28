/**
 * What a buyer sees once they have paid: the link, the poster and the video, each on a slip of its own, and the way
 * to change the details.
 *
 *   createReady({ root, order, onShare, onEdit, onAnother }) -> { el, destroy() }
 *     order   core/store.js getOrder(): the paid order of this browser
 */
import { h, copyText } from '../../core/dom.js';
import { track } from '../../core/analytics.js';
import { WEDDING_FILES } from '../../core/cards.js';
import { getOrder, setOrder } from '../../core/store.js';
import { toast } from '../../core/ui.js';
import { paidPage } from '../../recap/ready.js';
import { readCard } from '../kit/api.js';
import { toGift } from './film/gift.js';
import { button, createFiles, part } from './files/parts.js';

export function createReady({ root, order, onShare, onEdit, onAnother }) {
  let dead = false;
  const page = paidPage(root, { title: 'Your invitation is ready', sub: 'Send the link to your guests. The poster and the video are for your groups.' });
  page.el.classList.add('wm-ready');

  const address = order.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const cut = address.lastIndexOf('/') + 1; // a narrow line breaks here
  /** Copied here counts as sent, as in the shop's own sheet (builder/share.js): it doesn't open by itself the next time. */
  function markShared() {
    const stored = getOrder();
    if (stored && stored.giftId === order.giftId) setOrder({ ...stored, shared: true });
    track('birthday_link_shared', { method: 'copy' });
  }
  const copy = button('Copy', async () => {
    const ok = await copyText(order.url);
    if (ok) markShared();
    if (dead) return;
    copy.textContent = ok ? 'Copied' : 'Copy';
    if (!ok) toast('Press and hold the link to copy it.');
    setTimeout(() => { copy.textContent = 'Copy'; }, 2200);
  }, { line: true });
  const link = part('link', 'The link', 'Guests tap through it, and the map is in it.',
    h('p', { class: 'wm-address' }, address.slice(0, cut), h('wbr'), address.slice(cut)),
    button('Share the link', () => onShare()),
    h('div', { class: 'wm-acts' }, copy, h('a', { class: 'rk-btn wm-act is-line', href: order.url, target: '_blank', rel: 'noopener', text: 'Open' })));

  const files = createFiles({ load: async () => toGift(await readCard(order.giftId, order.ownerKey)), address: `${order.url}${WEDDING_FILES}` });

  const another = () => {
    if (window.confirm('Start a new invitation? This one stays open through its link, but you can\'t change it from here any more. Check its details, copy the link and save the poster and the video first.')) onAnother();
  };
  page.card.append(h('div', { class: 'wm-parts' }, link.el, files.els),
    h('div', { class: 'wm-ready__foot' },
      button('Change the details', () => onEdit(), { line: true }),
      h('p', { class: 'wm-plain', text: 'A change is in the link at once. Save the poster and the video again after it.' }),
      h('button', { class: 'wm-quiet', type: 'button', text: 'Make another invitation', on: { click: another } })));

  return {
    el: page.el,
    destroy() {
      dead = true;
      files.destroy();
      page.destroy();
    },
  };
}
