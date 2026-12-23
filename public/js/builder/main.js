/**
 * Builder controller: wizard navigation, preview (lock -> film), checkout and the sealed state.
 *
 * Flow: 1 star -> 2 cake -> 3 balloons -> 4 photos -> 5 letter -> 6 lock
 *       -> crafting -> preview lock screen -> film (preview) -> finale "Send it" -> checkout
 *       -> /thank-you (Meta ads conversion URL) with thank-you popup over the sealed screen
 *       ("Share options" opens the share sheet; "Create another gift" starts over)
 * A free order (a ₹0 coupon) gets the same sealed screen and popup in place on /birthday: it never
 * visits /thank-you, so it can't count as a sale in Meta, and it sends no purchase events.
 * A return visit after paying on /birthday shows the sealed screen, plus the share sheet if unshared.
 *
 * The Christmas surprise runs on this same builder at /christmas/make (core/occasion.js): step 2 is
 * a tree instead of a cake, step 3's reasons are strings of lights, and the film is the Christmas one.
 */
import { register, t, onLangChange, getLang, mountLangSwitch } from '../core/i18n.js';
import builderStrings from '../i18n/builder.js';
import filmStrings from '../i18n/film.js';
import christmasBuilderStrings from '../i18n/christmas-builder.js';
import * as audio from '../core/audio.js';
import { isChristmas, paths } from '../core/occasion.js';
import { h, clamp } from '../core/dom.js';
import { getConfig, ownerStatus } from '../core/api.js';
import { getDraft, updateDraft, draftHasContent, getOrder, setOrder, resetDraft, saveNow, onDraftChange, isFreeOrder } from '../core/store.js';
import { captureCouponParam } from '../core/coupon-link.js';
import { toast, clearToasts } from '../core/ui.js';
import { createShell } from './shell.js';
import { stepStar, stepCake, stepTree, stepBalloons, stepPhotos, stepLetter, stepLock, stepHeader, firstName } from './steps.js';
import { createPhotoManager } from './photos.js';
import { runCrafting } from './crafting.js';
import { openCheckout, buildPayload } from './checkout.js';
import { openShare, openThanks } from './share.js';
import { showLock } from '../film/lock.js';
import { createPlayer, normaliseGift } from '../film/player.js';
import { loadScenes, useConfiguredMusic, useChristmasMusic, CHRISTMAS_IDS } from '../film/scenes/index.js';
import { initAnalytics, track, trackOnce, trackMeta, trackMetaOnce, setMetaUser } from '../core/analytics.js';

register(builderStrings);
register(filmStrings);
register(christmasBuilderStrings);

/** Known from the address, so it holds for the whole page. */
const XMAS = isChristmas();
/** thanks: the post-payment page, the Meta ads conversion / URL-rule target. create: this builder. */
const { create: CREATE_PATH, thanks: THANKS_PATH } = paths();

function appPath() {
  return location.pathname.replace(/\/+$/, '') || '/';
}

function isThanksPage() {
  return appPath() === '/thank-you';
}

/** Keep ?lang= when moving between the builder and /thank-you. */
function withLang(path) {
  const lang = new URLSearchParams(location.search).get('lang');
  const q = lang === 'hi' || lang === 'en' ? `${path.includes('?') ? '&' : '?'}lang=${lang}` : '';
  return `${path}${q}`;
}

/** The list price, for Meta events before an order exists. */
function listPrice() {
  const amount = Number(state.config && state.config.price && state.config.price.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

/**
 * Meta Purchase on /thank-you, once per order in this tab. The value is what this order was charged
 * (₹79 with the comeback offer), and the event id is the one the server's own Purchase uses
 * (server/meta.js), so Meta counts the sale once however many copies arrive.
 */
function trackThanksPurchase(order) {
  const id = order && order.giftId ? String(order.giftId) : '';
  // A free order was not a sale (and has no ₹ value): never report one, whatever page it lands on.
  if (!id || isFreeOrder(order)) return;
  const eventId = order.meta && typeof order.meta.purchase === 'string' ? order.meta.purchase : '';
  const paise = Number(order.payment && order.payment.amount);
  const params = {
    value: Number.isFinite(paise) && paise > 0 ? paise / 100 : listPrice(),
    currency: (order.payment && order.payment.currency) || 'INR',
    content_name: XMAS ? 'christmas_surprise' : 'birthday_surprise',
  };
  // The buyer's email/phone (hashed by the pixel), as on the server's copy of this Purchase.
  setMetaUser(order.contact);
  if (eventId) { trackMetaOnce('Purchase', eventId, params, eventId); return; }
  // Orders made before event ids existed.
  const key = `bd.meta.purchase.${id}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { /* may send twice if storage is blocked */ }
  trackMeta('Purchase', params);
}

const DEFAULT_CONFIG = {
  brand: 'Wishora',
  price: { amount: 149, mrp: 0, currency: 'INR' },
  payments: { provider: 'demo', keyId: null },
  music: { url: null },
  linkExpiryDays: 90,
};

const state = {
  config: DEFAULT_CONFIG,
  root: null,
  shell: null,
  photos: null,
  step: 1,
  view: null,
  pinMode: 'preview', // what step 6's CTA does: 'preview' | 'pay' | 'back'
  pinViewed: false,   // the creator has opened their own lock screen once
  player: null,
  busy: false,
  previewing: false,  // crafting / lock screen / film is over the wizard
  sheet: null,        // the open checkout or share sheet (a promise), one at a time
  lock: null,         // the preview's lock screen while it is up
};
let previewEntry = false; // the preview owns the current history entry
let backPending = 0;      // our own history.back() calls whose popstate hasn't come yet

const FACTORIES = { 1: stepStar, 2: XMAS ? stepTree : stepCake, 3: stepBalloons, 4: stepPhotos, 5: stepLetter, 6: stepLock };

/* ------------------------------------------------------------------ wizard */
function go(step) {
  setPreviewing(false);
  if (state.view && state.view.destroy) state.view.destroy();
  clearToasts();
  // The focused input is removed with the old step without a focusout, so reset typing mode.
  state.shell.setTyping(false);
  state.step = clamp(step, 1, 6);
  const opts = { onChange: refresh };
  if (state.step === 4) Object.assign(opts, { photos: state.photos, onSkip: () => go(5) });
  state.view = FACTORIES[state.step](opts);
  state.shell.body.replaceChildren(state.view.el);
  updateDraft({ step: Math.min(state.step, 6) });
  refresh();
  window.scrollTo({ top: 0 });
  requestAnimationFrame(() => state.view && state.view.focus && state.view.focus());
}

function refresh() {
  if (!state.shell || !state.view) return;
  const d = getDraft();
  const head = stepHeader(state.step, d, { pinMode: state.pinMode });
  state.shell.render({
    step: state.step,
    total: state.step === 6 ? 6 : 5,
    title: head.title,
    sub: head.sub,
    listCount: state.step === 6 ? 6 : 5,
    ctaLabel: head.cta,
    ctaDisabled: !state.view.isValid(),
    showBack: state.step > 1,
  });
  const name = firstName(d.recipient);
  document.title = name ? t('doc.titleFor', { name }) : t('doc.title');
}

/**
 * The wizard stays in the page under the preview (crafting, lock screen, film). Keep it out of
 * reach meanwhile, so Tab + Enter can't press its CTA and start a second preview on top.
 */
function setPreviewing(on) {
  state.previewing = on;
  if (state.shell) state.shell.root.inert = on;
  syncHistory();
}

/**
 * The phone's / browser's Back button closes the preview instead of leaving the page: the preview
 * gets a history entry, and closing it in the page takes that entry away again.
 */
function syncHistory() {
  if (backPending) return; // our history.back() hasn't landed yet: sync again when it does
  try {
    if (state.previewing && !previewEntry) { history.pushState({ bdPreview: true }, ''); previewEntry = true; }
    else if (!state.previewing && previewEntry) { previewEntry = false; backPending++; history.back(); }
  } catch { /* history unavailable (sandboxed frame): Back just leaves the page */ }
}

/** Back pressed while previewing: close whatever is showing (crafting, lock, film) and edit. */
function closePreview() {
  if (!state.shell) return;
  document.querySelectorAll('.craft').forEach((el) => el.remove());
  if (state.lock) { state.lock.destroy(); state.lock = null; }
  if (state.player) { const p = state.player; state.player = null; p.destroy(); }
  go(5);
}

async function next() {
  if (state.busy || state.previewing) return;
  audio.unlock();
  if (!state.view.validate()) { audio.sfx('tap'); return; }
  audio.sfx('tap');
  const draftId = getDraft().id;
  if (state.step === 1) trackOnce('birthday_create_started', draftId, { step: 1, lang: getLang() });
  if (state.step < 5) { go(state.step + 1); return; }
  if (state.step === 5) {
    trackOnce('birthday_details_completed', draftId, { photo_count: state.photos.toDraft().length, reason_count: getDraft().reasons.filter((r) => r.trim()).length, has_age: !!getDraft().age });
    const d = getDraft();
    const pinOk = new RegExp(`^\\d{${d.pinLength}}$`).test(d.pin || '');
    if (!pinOk) { state.pinMode = 'preview'; go(6); return; }
    startPreview();
    return;
  }
  // step 6
  if (state.pinMode === 'pay') { state.pinMode = 'preview'; startCheckout(); return; }
  state.pinViewed = false;
  const mode = state.pinMode;
  state.pinMode = 'preview';
  startPreview({ quick: mode === 'back' });
}

function back() {
  if (state.busy || state.previewing) return;
  audio.sfx('tap');
  if (state.step === 6 && state.pinMode === 'back') {
    state.pinMode = 'preview';
    // Back to the preview's lock screen, unless the PIN was left unfinished (it could never open).
    if (state.view.isValid()) { startPreview({ quick: true }); return; }
  }
  if (state.step > 1) go(state.step === 6 ? 5 : state.step - 1);
}

/* ------------------------------------------------------------------ preview */
async function startPreview({ quick = false } = {}) {
  if (state.busy || state.previewing) return;
  // Still inside the tap (next/back): the Christmas song may start later without a tap of its own.
  if (XMAS) audio.primeMusic();
  state.busy = true;
  setPreviewing(true);
  saveNow();
  const draft = getDraft();
  const photos = state.photos.toDraft();
  const gift = normaliseGift({ ...draft, photos });
  const [craft, scenes] = await Promise.all([
    quick ? Promise.resolve(null) : runCrafting(draft, photos.length),
    loadScenes(XMAS ? CHRISTMAS_IDS : undefined),
  ]);
  audio.preload('theme');
  state.busy = false;
  if (!state.previewing) { if (craft) craft.remove(); return; } // closed with Back meanwhile

  const names = { to: gift.recipient, toFirst: firstName(gift.recipient), from: gift.sender, fromFirst: firstName(gift.sender) };
  if (!state.pinViewed) {
    const lock = showLock({
      names,
      pinLength: draft.pinLength,
      hint: draft.hint,
      preview: true,
      verify: async (pin) => (pin === getDraft().pin ? { ok: true } : { ok: false, error: 'wrong' }),
      onBackToEdit: () => { state.lock = null; go(5); },
      onChangePin: () => { state.lock = null; state.pinMode = 'back'; go(6); },
    });
    state.lock = lock;
    if (craft) craft.remove();
    await lock.done;
    state.lock = null;
    state.pinViewed = true;
  } else if (craft) {
    craft.remove();
  }
  launchFilm(gift, scenes);
}

function launchFilm(gift, scenes) {
  if (state.player) state.player.destroy(); // never two films on top of each other
  trackOnce('birthday_preview_viewed', getDraft().id, { lang: getLang() });
  const paid = currentPaidOrder();
  // Meta: the surprise is made and the buyer is watching it, the closest thing to "added to cart"
  // (once per draft). AddToCart shows in Ads Manager's standard columns and can be optimised for.
  if (!paid) trackMetaOnce('AddToCart', getDraft().id, { value: listPrice(), currency: 'INR' });
  const player = createPlayer({
    gift,
    scenes,
    preview: true,
    onExit: () => { if (state.player === player) state.player = null; go(5); },
    finaleCta: {
      // functions, so the finale re-reads them when the language changes mid-film
      label: () => (paid ? t('finale.open') : t('finale.send')),
      hint: () => (paid ? '' : t('finale.sendHint')),
      onClick: () => onFinaleCta(),
    },
  });
  state.player = player;
  // Christmas: the song starts with the film, as "Unwrap it" starts it for the recipient (primed in
  // the preview's tap, see startPreview). After a previous film it simply carries on.
  if (XMAS) audio.playMusic('theme');
  player.start();
}

/** Open the checkout / share sheet unless one is already open (the finale CTA can fire again). */
function openSheet(open) {
  if (state.sheet) return null;
  const p = Promise.resolve().then(open);
  state.sheet = p;
  p.catch(() => {}).then(() => { if (state.sheet === p) state.sheet = null; });
  return p;
}

/** The paid order for exactly this draft, if any. */
function currentPaidOrder() {
  const order = getOrder();
  if (!order || order.status !== 'active') return null;
  return order;
}

async function onFinaleCta() {
  if (state.sheet) return;
  audio.sfx('tap');
  const paid = currentPaidOrder();
  if (paid) { await openSheet(() => openShare({ order: paid, config: state.config, onAnother: startOver })); return; }
  const d = getDraft();
  if (!new RegExp(`^\\d{${d.pinLength}}$`).test(d.pin || '')) {
    if (state.player) { state.player.destroy(); state.player = null; }
    state.pinMode = 'pay';
    go(6);
    return;
  }
  startCheckout();
}

async function startCheckout() {
  const draft = getDraft();
  if (!state.sheet) {
    track('begin_checkout', { value: state.config.price.amount, currency: 'INR' });
    trackMeta('InitiateCheckout', { value: listPrice(), currency: 'INR', num_items: 1 });
  }
  const res = await openSheet(() => openCheckout({ draft, photos: state.photos.toDraft(), config: state.config }));
  if (!res || res.status !== 'paid') return;
  if (isFreeOrder(res.order)) { finishFree(res.order); return; }
  // Full navigation so Meta Pixel PageView + URL rules land on /thank-you (order is in localStorage).
  location.assign(withLang(THANKS_PATH));
}

/**
 * A free order: what /thank-you shows (the sealed screen with the thank-you popup), right here.
 * /thank-you is the Meta conversion URL, so a ₹0 order must not load it.
 */
function finishFree(order) {
  // Checkout can start from the film's finale: take the preview down first (as closePreview does).
  document.querySelectorAll('.craft').forEach((el) => el.remove());
  if (state.lock) { state.lock.destroy(); state.lock = null; }
  if (state.player) { const p = state.player; state.player = null; p.destroy(); }
  showSealed(order);
  window.scrollTo({ top: 0 });
  openThanks({ order });
}

/* ------------------------------------------------------------------ after payment */
function showSealed(order) {
  setPreviewing(false);
  if (state.view && state.view.destroy) state.view.destroy();
  state.view = null;
  const name = firstName(order.recipient);
  const title = h('h1', { class: 'sealed-title' });
  const sub = h('p', { class: 'sealed-sub' });
  const shareBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button' });
  const watch = h('a', { class: 'btn btn-secondary btn-block', attrs: { href: order.url, target: '_blank', rel: 'noopener' } });
  const another = h('button', { class: 'btn btn-link', type: 'button' });
  const tools = h('div', { class: 'es-tools' });
  const paint = () => {
    title.textContent = t('sealed.title', { name });
    sub.textContent = t('sealed.sub');
    shareBtn.textContent = t('sealed.openShare');
    watch.textContent = t('share.watch');
    another.textContent = t('share.another');
    document.title = t('doc.titleFor', { name });
  };
  const wrap = h('div', { class: 'sealed' },
    h('div', { class: 'sealed-card' },
      h('div', { class: 'sealed-emoji', text: XMAS ? '🎄' : '🎁', attrs: { 'aria-hidden': 'true' } }),
      title,
      sub,
      h('div', { class: 'sealed-actions' }, shareBtn, watch, another)),
    tools);
  mountLangSwitch(tools);
  paint();
  onLangChange(paint);
  shareBtn.addEventListener('click', () => openShare({ order, config: state.config, onAnother: startOver }));
  another.addEventListener('click', () => {
    if (window.confirm(t(isFreeOrder(order) ? 'share.anotherConfirmFree' : 'share.anotherConfirm'))) startOver();
  });
  state.shell = null;
  state.root.replaceChildren(wrap);
}

function startOver() {
  const { recipient, sender, tree } = getDraft();
  const last = getOrder();
  setOrder(null);
  resetDraft();
  if (XMAS) {
    // Trees are often made one after another: keep the sender, and the next person if they were
    // already named in the builder.
    const next = recipient && (!last || recipient !== last.recipient);
    // Straight to the words only when both names are there: nothing after step 1 asks for them.
    updateDraft(next ? { sender, recipient, tree, step: sender ? 3 : 1 } : { sender });
    saveNow();
  }
  // Always back to the builder (never reload /thank-you without an order).
  location.assign(withLang(CREATE_PATH));
}

/* ------------------------------------------------------------------ boot */
async function restoreOrder() {
  const order = getOrder();
  if (!order || !order.giftId) return null;
  if (order.status === 'active' && order.url) return order;
  // pending / paid-unconfirmed: ask the server (it reconciles with Razorpay)
  try {
    const res = await ownerStatus(order.giftId, order.ownerKey);
    if (res.status === 'active' && res.url) {
      const next = { ...order, status: 'active', url: res.url, expiresAt: res.expiresAt };
      setOrder(next);
      return next;
    }
  } catch (err) {
    // An unpaid order the server doesn't know (any more): forget it. Never drop one that was paid:
    // it holds the proof of payment and the owner key needed to get the link.
    if (err && (err.status === 404 || err.status === 403) && order.status !== 'paid-unconfirmed') setOrder(null);
  }
  return null;
}

async function boot() {
  // A ?coupon= link: keep the code for the pay sheet, before analytics reads the page URL.
  captureCouponParam();
  state.root = document.getElementById('app');
  const thanks = isThanksPage();
  // Fixed title: the tab title holds the recipient's name, which must never reach analytics.
  initAnalytics({
    pageType: `${XMAS ? 'christmas_' : ''}${thanks ? 'thanks' : 'builder'}`,
    title: thanks ? 'Thank you for your order' : `Create a ${XMAS ? 'Christmas' : 'birthday'} surprise`,
  });
  try {
    state.config = { ...DEFAULT_CONFIG, ...(await getConfig()) };
  } catch {
    state.config = DEFAULT_CONFIG;
  }
  // Christmas: its one song (below, once the builder itself is shown: no download for the paid screens).
  if (!XMAS) useConfiguredMusic(state.config);

  // Browsers allow sound only after a gesture: unlock on the first one anywhere.
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true, once: true });
  window.addEventListener('keydown', unlock, { capture: true, once: true });

  const paid = await restoreOrder();
  if (thanks) {
    // /thank-you is only for paid orders (Meta conversion URL). Cold visits go back to the builder.
    if (!paid) { location.replace(withLang(CREATE_PATH)); return; }
    showSealed(paid);
    trackThanksPurchase(paid);
    openThanks({ order: paid });
    return;
  }
  if (paid) {
    showSealed(paid);
    const fresh = getOrder();
    if (fresh && !fresh.shared) openShare({ order: fresh, config: state.config, onAnother: startOver });
    return;
  }

  // Meta: the product page (the builder) was viewed.
  trackMeta('ViewContent', { value: listPrice(), currency: 'INR' });
  // The Christmas song buffers while the surprise is written, so the preview starts it at once.
  if (XMAS) useChristmasMusic();
  state.shell = createShell(state.root, { onBack: back, onCta: next });
  const draft = getDraft();
  state.photos = createPhotoManager({
    max: 5,
    draftId: draft.id,
    onChange: () => updateDraft({ photos: state.photos.toDraft() }),
    onToast: (key, vars) => toast(t(key, vars), { ms: 3400 }),
  });
  if (draft.photos.length) state.photos.restore(draft.photos);
  // "Welcome back" is for a draft from an earlier visit, not for names just typed in this builder.
  const justStarted = XMAS && Date.now() - Number(draft.updatedAt) < 20000;
  if (draftHasContent(draft) && !justStarted) setTimeout(() => toast(t('restore.welcome')), 700);

  onLangChange(() => {
    refresh();
    // The gift language follows the UI language until the creator picks one on the lock step.
    if (state.step < 6 && !getDraft().pin) updateDraft({ lang: getLang() });
  });
  window.addEventListener('popstate', () => {
    if (backPending) { backPending--; syncHistory(); return; } // our own history.back() landed
    if (!previewEntry) return;
    previewEntry = false; // Back pressed while previewing
    if (state.previewing) closePreview();
  });
  let pending = false;
  onDraftChange(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; refresh(); });
  });

  // Warn before leaving only when something would actually be lost.
  window.addEventListener('beforeunload', (e) => {
    if (state.photos && state.photos.busy()) { e.preventDefault(); e.returnValue = ''; }
  });
  // Autosave waits for a pause in typing: write it out now if the tab is hidden, reloaded or closed.
  window.addEventListener('pagehide', () => saveNow());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });

  const startStep = clamp(Number(draft.step) || 1, 1, 6);
  go(startStep === 6 && !draft.recipient ? 1 : startStep);
}

boot();

// for debugging in the console
window.__builder = { state, getDraft, buildPayload, checkout: () => startCheckout() };
