/**
 * What every recap maker does around its own steps: the saved draft, the preview, payment, and what a
 * buyer sees once they have paid (their link, and the page that changes the photos).
 *
 *   runMaker({ title, pageType, strings, startDraft, createPhotos, createWizard, createPreview,
 *              createReady, createDeleted, createEdit })
 *     title, pageType   for analytics
 *     strings           i18n bundles for the shop's own sheets (pay, share, thank you)
 *     startDraft()      fills a new draft, and repairs one an older version of the page saved
 *     create…           the maker's own screens; recap/main.js and recap/mixtape/main.js show how they are called
 *   The cards (js/cards/) use it too, with more of their own:
 *     music()           sets their music (the recaps have the shop's own guitar)
 *     pin: false        the link opens without a PIN
 *     forPay(draft)     the draft as it is sent and shown in the pay sheet
 *     onThanks(order)   this page is also where a buyer lands after paying (/thank-you): called there once
 *
 * This file only switches between those screens. The draft, the order, the pay sheet, the thank-you
 * page and the share sheet are the shop's own (core/store.js, builder/checkout.js, builder/share.js).
 */
import { register, setLang } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { LINK_DAYS } from '../core/limits.js';
import { paths } from '../core/occasion.js';
import { getConfig, ownerStatus } from '../core/api.js';
import { getDraft, updateDraft, onDraftChange, saveNow, resetDraft, getOrder, setOrder, isFreeOrder } from '../core/store.js';
import { captureCouponParam } from '../core/coupon-link.js';
import { toast } from '../core/ui.js';
import { initAnalytics, track, trackOnce, trackMeta, trackMetaOnce } from '../core/analytics.js';
import { openCheckout } from '../builder/checkout.js';
import { openShare, openThanks } from '../builder/share.js';
import { useRecapMusic } from '../film/scenes/index.js';
/** How long after a screen has changed a click still belongs to the tap that changed it. */
const DOUBLE_TAP_MS = 400;

/** What this page adds to the browser's history: the preview, and the pay sheet over it. */
const PREVIEW = 1;
const SHEET = 2;
const level = () => Number(history.state && history.state.recap) || 0;
/** Called inside the tap that opens it: Back passes over entries a page adds by itself. */
function enter(to) {
  if (level() >= to) return;
  try { history.pushState({ recap: to }, ''); } catch { /* Back leaves the page */ }
}

const isPaid = (order) => Boolean(order && order.status === 'active' && order.url);

export function runMaker(maker) {
  for (const strings of maker.strings) register(strings);
  setLang('en', { persist: false }); // the recaps are in English only

  const root = document.getElementById('app');
  const { home, create, thanks } = paths();
  /** The address after paying. The recaps' is the shop's own page, which never runs this file. */
  const isThanks = location.pathname.replace(/\/+$/, '') === '/thank-you';

  /** Used until /api/config answers, and if it can't be reached (the pay sheet asks again). */
  let config = { price: { amount: 149, mrp: 0, currency: 'INR' }, linkExpiryDays: LINK_DAYS };
  let photos = null;
  let wizard = null;
  let preview = null;
  let screen = null; // the paid screen or the edit page
  let paying = false;
  let changedAt = -DOUBLE_TAP_MS; // when a tap last opened or closed a screen

  const say = (text) => toast(text, { ms: 3400 });
  const price = () => (Number(config.price && config.price.amount) > 0 ? Number(config.price.amount) : undefined);

  /**
   * The link always has a PIN, and there is no step for one: it is made here, kept with the draft so a
   * second try pays for the same order, and shown with the link after payment.
   */
  function ensurePin() {
    if (maker.pin === false) return;
    if (/^\d{4}$/.test(getDraft().pin)) return;
    const easy = /^(\d)\1{3}$|^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)$|^(19|20)\d\d$/;
    let pin = '';
    while (!pin || easy.test(pin)) pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
    updateDraft({ pin, pinLength: 4, hint: '' });
  }

  /* ---------------------------------------------------------------- the preview, then the pay sheet */
  function openPreview() {
    if (preview) return;
    changedAt = performance.now();
    const draft = getDraft();
    saveNow();
    trackOnce('birthday_details_completed', draft.id, { photo_count: photos.toDraft().length });
    trackOnce('birthday_preview_viewed', draft.id, { lang: 'en' });
    trackMetaOnce('AddToCart', draft.id, { value: price(), currency: 'INR' });
    wizard.hide();
    preview = maker.createPreview({ root, draft, photos: photos.toDraft(), config, onBack: closePreview, onUnlock: pay });
    window.scrollTo({ top: 0 });
    enter(PREVIEW);
  }

  function shutPreview() {
    if (!preview) return;
    changedAt = performance.now();
    preview.destroy();
    preview = null;
    wizard.show();
  }

  function closePreview() {
    shutPreview();
    if (level() >= PREVIEW) history.back();
  }

  /** The phone's Back closes what lies on top: the pay sheet first, then the preview. */
  function onPop() {
    if (paying && level() < SHEET) {
      const sheets = document.querySelectorAll('.modal-root:not(.is-leaving) .modal-close');
      if (sheets.length) sheets[sheets.length - 1].click();
    }
    if (level() < PREVIEW) shutPreview();
  }

  /* ---------------------------------------------------------------- payment */
  async function pay() {
    if (paying || !preview) return;
    // Paid for meanwhile, in another tab or before the phone's Back brought this page back: never twice.
    const paid = getOrder();
    if (isPaid(paid)) { showReady(paid); return; }
    if (photos.busy()) { toast('Your photos are still uploading. One moment.'); return; }
    if (photos.failed()) { preview.error('A photo didn\'t upload. Go back and try it again, or remove it.'); return; }
    paying = true;
    changedAt = performance.now();
    enter(SHEET);
    preview.error('');
    preview.busy(true);
    preview.pause();
    ensurePin();
    saveNow();
    track('begin_checkout', { value: price(), currency: 'INR' });
    trackMeta('InitiateCheckout', { value: price(), currency: 'INR', num_items: 1 });
    let result = null;
    try {
      const draft = getDraft();
      result = await openCheckout({ draft: maker.forPay ? maker.forPay(draft) : draft, photos: photos.toDraft(), config });
    } catch (err) {
      console.error(err);
      if (preview) preview.error('Couldn\'t open checkout. Please try again.');
    }
    if (!result || result.status !== 'paid') {
      paying = false;
      if (level() === SHEET) history.back();
      if (!preview) return;
      preview.busy(false);
      preview.play();
      return;
    }
    // Paid: the button stays busy while the next page loads, so it can't be pressed again.
    if (isFreeOrder(result.order)) {
      // A free order must not load /thank-you: that address counts as a sale in Meta.
      showReady(result.order);
      openThanks({ order: result.order });
      return;
    }
    if (maker.onThanks && !getOrder()) {
      // A browser that keeps nothing: the thank-you page would know of no order. Link and PIN are shown right here.
      showReady(result.order);
      maker.onThanks(result.order);
      openThanks({ order: result.order });
      return;
    }
    location.assign(thanks);
  }

  /* ---------------------------------------------------------------- after payment */
  function clearScreens() {
    if (screen) screen.destroy();
    if (preview) preview.destroy();
    if (wizard) wizard.destroy();
    screen = null;
    preview = null;
    wizard = null;
    paying = false;
    window.scrollTo({ top: 0 });
  }

  function showReady(order) {
    clearScreens();
    screen = maker.createReady({
      root,
      order,
      onShare: () => share(order),
      onEdit: () => showEdit(order),
      onAnother: startOver,
    });
  }

  /** The share sheet. "Delete this gift" is in it too, and after that nothing on the page behind it is true. */
  async function share(order) {
    // This page's own order, not the stored one: another gift may have been paid for in a second tab meanwhile.
    const how = await openShare({ order, config, onAnother: startOver });
    if (how !== 'deleted') return;
    clearScreens();
    screen = maker.createDeleted({ root, order, onAnother: startOver });
  }

  function showEdit(order) {
    clearScreens();
    screen = maker.createEdit({ root, order, onDone: () => showReady(order), onToast: say });
  }

  function startOver() {
    setOrder(null);
    resetDraft();
    location.assign(create);
  }

  /** The paid order in this browser, if there is one (asks the server about one that was left pending). */
  async function paidOrder() {
    const order = getOrder();
    if (!order || !order.giftId) return null;
    if (isPaid(order)) return order;
    try {
      const res = await ownerStatus(order.giftId, order.ownerKey);
      if (res.status === 'active' && res.url) {
        const next = { ...order, status: 'active', url: res.url, expiresAt: res.expiresAt };
        setOrder(next);
        return next;
      }
    } catch (err) {
      // The server doesn't know this unpaid order any more. One that was paid is never dropped.
      if (err && (err.status === 404 || err.status === 403) && order.status !== 'paid-unconfirmed') setOrder(null);
    }
    return null;
  }

  /* ---------------------------------------------------------------- boot */
  async function boot() {
    captureCouponParam(); // a ?coupon= link, before analytics reads the address
    initAnalytics(isThanks ? { pageType: `${maker.pageType}_thanks`, title: 'Thank you for your order' } : { pageType: maker.pageType, title: maker.title });
    (maker.music || useRecapMusic)();
    // Browsers allow sound only after a tap.
    const firstTap = () => { audio.unlock(); if (!audio.currentMusic()) audio.playMusic('theme'); };
    window.addEventListener('pointerdown', firstTap, { capture: true, once: true });
    window.addEventListener('keydown', firstTap, { capture: true, once: true });
    // The second click of a double tap lands on whatever the first one opened: a different button there.
    window.addEventListener('click', (e) => {
      if (!e.isTrusted || e.timeStamp - changedAt >= DOUBLE_TAP_MS) return;
      e.preventDefault();
      e.stopPropagation();
    }, { capture: true });

    const loaded = getConfig().then((c) => { config = { ...config, ...c }; }, () => {});
    const order = await paidOrder();
    if (isThanks) {
      // Without a paid order there is nothing to thank for: a bookmark, or another browser.
      if (!order) { location.replace(create); return; }
      await loaded;
      showReady(order);
      maker.onThanks(order);
      openThanks({ order });
      return;
    }
    if (order) {
      await loaded;
      if (new URLSearchParams(location.search).get('edit') === '1') { showEdit(order); return; }
      showReady(order);
      if (!order.shared) share(order);
      return;
    }

    maker.startDraft();
    const draft = getDraft();
    photos = maker.createPhotos({ draftId: draft.id, onToast: say });
    photos.subscribe(() => updateDraft({ photos: photos.toDraft() }));
    if (draft.photos.length) photos.restore(draft.photos);
    wizard = maker.createWizard({ root, photos, onHome: () => location.assign(home), onPreview: openPreview });
    wizard.goTo(draft.step);
    loaded.then(() => trackMeta('ViewContent', { value: price(), currency: 'INR' }));

    onDraftChange((d) => { if (d.step > 1) trackOnce('birthday_create_started', d.id, { step: 1, lang: 'en' }); });
    window.addEventListener('popstate', onPop);
    // Back from the thank-you page can bring this page back exactly as it was left, pay button and all.
    window.addEventListener('pageshow', (e) => { if (e.persisted && wizard && isPaid(getOrder())) location.reload(); });
    window.addEventListener('beforeunload', (e) => { if (photos.busy()) { e.preventDefault(); e.returnValue = ''; } });
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
  }

  boot();
}
