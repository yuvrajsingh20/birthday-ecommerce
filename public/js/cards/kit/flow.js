/**
 * A card's maker page, at its own address and again as the thank-you page after paying. The steps, the preview and
 * the film are the card's; the saved draft, the pay sheet, the link and the page that changes the photos later are
 * the ones the recaps use (recap/flow.js runMaker).
 *
 *   runCard({ id, title, what, copy, createWizard, createFilm, toGift, edit, screens })
 *     id            'apology' | 'series' | 'period' | 'wedding' (core/cards.js)
 *     title         for analytics, e.g. 'Create an apology card'
 *     what          what its buyer calls it: "Meera's {what} is ready"
 *     copy          the card's copy.js:
 *                     fill(draft)    the whole `card` of a draft, whatever is there already: the first visit gets our
 *                                    words, and a draft of an older version of the page is repaired. It may also
 *                                    return a letter: { card, letter }
 *                     clean(draft)   { card, letter } as the server takes it (server/validate-cards.js)
 *                     words(draft)   a line of it, for the pay sheet
 *     createWizard  ({ root, photos, onHome, onPreview }) => { goTo(step), show(), hide(), destroy() } (recap/card.js)
 *     createFilm    ({ host, gift, mode }) => { play(), pause(), destroy() } (the card's film/index.js)
 *     toGift        (src, { preview }) => what the film reads (the card's film/gift.js)
 *     edit          ({ card, photos, onChange }) => [[heading, field]]: what can be changed after payment
 *     screens       createPreview, createReady, createDeleted or createEdit of its own, instead of the shared ones
 *                   (recap/flow.js calls them)
 */
import builderStrings from '../../i18n/builder.js';
import filmStrings from '../../i18n/film.js';
import cardStrings from '../../i18n/cards.js';
import { CARDS } from '../../core/cards.js';
import { getDraft, updateDraft, isFreeOrder } from '../../core/store.js';
import { setMetaUser, trackMeta, trackMetaOnce } from '../../core/analytics.js';
import { runMaker } from '../../recap/flow.js';
import { createPreview } from '../../recap/preview.js';
import { createReady, createDeleted } from '../../recap/ready.js';
import { createCardPhotos } from './photos.js';
import { createCardEdit } from './edit.js';
import { useCardMusic } from './music.js';

export function runCard({ id, title, what, copy, createWizard, createFilm, toGift, edit, screens = {} }) {
  runMaker({
    title,
    pageType: `${id}_builder`,
    strings: [builderStrings, filmStrings, cardStrings],
    music: () => useCardMusic(id),
    pin: !CARDS[id].open,
    startDraft() {
      updateDraft({ lang: 'en', ...copy.fill(getDraft()), ...(getDraft().started ? {} : { started: true, step: 1 }) });
    },
    createPhotos: (options) => createCardPhotos({ ...options, id }),
    createWizard,
    createPreview: ({ draft, photos, ...options }) => createPreview({
      ...options,
      film: ({ host, onEnded }) => createFilm({ host, gift: toGift({ ...draft, ...copy.clean(draft), photos }, { preview: true }), mode: 'preview', onEnded }),
    }),
    forPay: (draft) => ({ ...draft, ...copy.clean(draft), words: copy.words(draft) }),
    onThanks: (order) => trackPurchase(id, order),
    createReady: (options) => createReady({
      ...options,
      what,
      edit: 'Add or change photos',
      small: 'You can change the photos from this browser. The names and the words stay as they are.',
    }),
    createDeleted: (options) => createDeleted({ ...options, what }),
    createEdit: (options) => createCardEdit({ ...options, id, what, edit }),
    ...screens,
  });
}

/**
 * Meta's Purchase, once per order: what the shop's own thank-you page sends (builder/main.js trackThanksPurchase).
 * The event id is the one the server's own Purchase has, so Meta counts the sale once.
 */
function trackPurchase(id, order) {
  if (!order.giftId || isFreeOrder(order)) return;
  const eventId = order.meta && typeof order.meta.purchase === 'string' ? order.meta.purchase : '';
  const paise = Number(order.payment && order.payment.amount);
  const params = {
    ...(paise > 0 ? { value: paise / 100 } : {}),
    currency: (order.payment && order.payment.currency) || 'INR',
    content_name: CARDS[id].product.replaceAll('-', '_'),
  };
  setMetaUser(order.contact);
  if (eventId) { trackMetaOnce('Purchase', eventId, params, eventId); return; }
  const key = `bd.meta.purchase.${order.giftId}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { /* may send twice if storage is blocked */ }
  trackMeta('Purchase', params);
}
