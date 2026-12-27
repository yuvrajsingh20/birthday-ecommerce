/**
 * Builder controller: wizard navigation, preview, PIN, checkout and the sealed state.
 *
 * Flow (flow.js): 1 star -> 2 cake -> 3 balloons -> 4 photos -> 5 letter
 *       -> crafting -> film (preview) -> its last button -> 6 PIN -> checkout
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
import recapBuilderStrings from '../i18n/recap-builder.js';
import recapStrings from '../i18n/recap.js';
import mixtapeStrings from '../i18n/mixtape.js';
import * as audio from '../core/audio.js';
import { isChristmas, isMixtape, isRecap, paths } from '../core/occasion.js';
import { h, clamp } from '../core/dom.js';
import { MAX_PHOTOS, LINK_DAYS } from '../core/limits.js';
import { getConfig, ownerStatus } from '../core/api.js';
import { getDraft, updateDraft, draftHasContent, getOrder, setOrder, resetDraft, saveNow, onDraftChange, isFreeOrder } from '../core/store.js';
import { captureCouponParam } from '../core/coupon-link.js';
import { toast, clearToasts } from '../core/ui.js';
import { createShell } from './shell.js';
import { stepStar, stepCake, stepTree, stepBalloons, stepMoments, stepSongWishes, stepPhotos, stepLetter, stepLock, stepHeader, firstName } from './steps.js';
import { LETTER_STEP, PIN_STEP, hasPin, nextAfter, resumeStep } from './flow.js';
import { createPhotoManager } from './photos.js';
import { runCrafting } from './crafting.js';
import { openCheckout, buildPayload } from './checkout.js';
import { openShare, openThanks } from './share.js';
import { createPlayer, normaliseGift } from '../film/player.js';
import { loadScenes, useConfiguredMusic, useChristmasMusic, useRecapMusic, CHRISTMAS_IDS, RECAP_IDS } from '../film/scenes/index.js';
import { initAnalytics, track, trackOnce, trackMeta, trackMetaOnce, setMetaUser } from '../core/analytics.js';

register(builderStrings);
register(filmStrings);
register(christmasBuilderStrings);
register(recapBuilderStrings);
register(recapStrings);
register(mixtapeStrings);

/** Known from the address, so it holds for the whole page. A mixtape is a recap too. */
const XMAS = isChristmas();
const RECAP = isRecap();
const TAPE = isMixtape();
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
    content_name: XMAS ? 'christmas_surprise' : TAPE ? 'mixtape_recap' : RECAP ? 'yearly_recap' : 'birthday_surprise',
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
  linkExpiryDays: LINK_DAYS,
};

const state = {
  config: DEFAULT_CONFIG,
  root: null,
  shell: null,
  photos: null,
  step: 1,
  view: null,
  player: null,
  busy: false,
  previewing: false,  // the crafting card or the film is over the wizard
  sheet: null,        // the open checkout or share sheet (a promise), one at a time
};
let previewEntry = false; // the preview owns the current history entry
let backPending = 0;      // our own history.back() calls whose popstate hasn't come yet

const FACTORIES = {
  1: stepStar,
  2: RECAP ? stepMoments : XMAS ? stepTree : stepCake,
  3: RECAP ? stepSongWishes : stepBalloons,
  4: stepPhotos,
  5: stepLetter,
  6: stepLock,
};

/* ------------------------------------------------------------------ wizard */
function go(step) {
  setPreviewing(false);
  if (state.view && state.view.destroy) state.view.destroy();
  clearToasts();
  // The focused input is removed with the old step without a focusout, so reset typing mode.
  state.shell.setTyping(false);
  state.step = clamp(step, 1, PIN_STEP);
  const opts = { onChange: refresh };
  if (state.step === 4) Object.assign(opts, { photos: state.photos, onSkip: () => go(5) });
  state.view = FACTORIES[state.step](opts);
  state.shell.body.replaceChildren(state.view.el);
  updateDraft({ step: state.step });
  // The film's files load while the letter is written, so the preview starts at once.
  if (state.step === LETTER_STEP) loadScenes(filmScenes());
  refresh();
  window.scrollTo({ top: 0 });
  requestAnimationFrame(() => state.view && state.view.focus && state.view.focus());
}

function refresh() {
  if (!state.shell || !state.view) return;
  const d = getDraft();
  const head = stepHeader(state.step, d);
  state.shell.render({
    step: state.step,
    total: state.step === PIN_STEP ? 6 : 5,
    title: head.title,
    sub: head.sub,
    listCount: state.step === PIN_STEP ? 6 : 5,
    ctaLabel: head.cta,
    ctaDisabled: !state.view.isValid(),
    showBack: state.step > 1,
  });
  const name = firstName(d.recipient);
  document.title = name ? t('doc.titleFor', { name }) : t('doc.title');
}

/**
 * The wizard stays in the page under the preview (crafting card, film). Keep it out of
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

/** Back pressed while previewing: close whatever is showing (crafting card or film) and edit. */
function closePreview() {
  if (!state.shell) return;
  document.querySelectorAll('.craft').forEach((el) => el.remove());
  closeFilm();
  go(LETTER_STEP);
}

function closeFilm() {
  const p = state.player;
  state.player = null;
  if (p) p.destroy();
}

async function next() {
  if (state.busy || state.previewing) return;
  audio.unlock();
  if (!state.view.validate()) { audio.sfx('tap'); return; }
  audio.sfx('tap');
  const d = getDraft();
  if (state.step === 1) trackOnce('birthday_create_started', d.id, { step: 1, lang: getLang() });
  if (state.step === LETTER_STEP) trackOnce('birthday_details_completed', d.id, { photo_count: state.photos.toDraft().length, reason_count: d.reasons.filter((r) => r.trim()).length, has_age: !!d.age });
  const to = nextAfter(state.step, d);
  if (to === 'preview') startPreview();
  else if (to === 'checkout') startCheckout();
  else go(to);
}

function back() {
  if (state.busy || state.previewing) return;
  audio.sfx('tap');
  if (state.step > 1) go(state.step - 1);
}

/* ------------------------------------------------------------------ preview */
const filmScenes = () => (XMAS ? CHRISTMAS_IDS : RECAP ? RECAP_IDS : undefined);

/** The whole film, free, straight after the letter: no PIN is asked for and nothing is ordered. */
async function startPreview() {
  if (state.busy || state.previewing) return;
  // Still inside the tap: the Christmas song may start later without a tap of its own.
  if (XMAS || RECAP) audio.primeMusic();
  state.busy = true;
  setPreviewing(true);
  saveNow();
  const draft = getDraft();
  const photos = state.photos.toDraft();
  const gift = normaliseGift({ ...draft, photos });
  const [craft, scenes] = await Promise.all([
    runCrafting(draft, photos.length),
    loadScenes(filmScenes()),
  ]);
  audio.preload('theme');
  state.busy = false;
  craft.remove();
  if (state.previewing) launchFilm(gift, scenes); // else closed with Back meanwhile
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
    onExit: () => { if (state.player === player) state.player = null; go(LETTER_STEP); },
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
  if (XMAS || RECAP) audio.playMusic('theme');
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

/** The film's last button: the link of a gift already paid for, else the PIN step (and checkout from there). */
async function onFinaleCta() {
  if (state.sheet) return;
  audio.sfx('tap');
  const paid = currentPaidOrder();
  if (paid) { await openSheet(() => openShare({ order: paid, config: state.config, onAnother: startOver })); return; }
  closeFilm();
  updateDraft({ previewed: true });
  go(nextAfter('preview'));
}

async function startCheckout() {
  const draft = getDraft();
  if (!hasPin(draft)) { go(PIN_STEP); return; } // nothing can be ordered without a PIN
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
  // A recap's photos, and a yearly one's song, can still be added or changed after paying (js/recap/edit.js).
  const edit = RECAP ? h('a', { class: 'btn btn-secondary btn-block', attrs: { href: `${CREATE_PATH}?edit=1` } }) : null;
  const another = h('button', { class: 'btn btn-link', type: 'button' });
  const tools = h('div', { class: 'es-tools' });
  const paint = () => {
    title.textContent = t('sealed.title', { name });
    sub.textContent = t('sealed.sub');
    shareBtn.textContent = t('sealed.openShare');
    watch.textContent = t('share.watch');
    if (edit) edit.textContent = t('sealed.edit');
    another.textContent = t('share.another');
    document.title = t('doc.titleFor', { name });
  };
  const wrap = h('div', { class: 'sealed' },
    h('div', { class: 'sealed-card' },
      h('div', { class: 'sealed-emoji', text: XMAS ? '🎄' : TAPE ? '📼' : RECAP ? '💿' : '🎁', attrs: { 'aria-hidden': 'true' } }),
      title,
      sub,
      h('div', { class: 'sealed-actions' }, shareBtn, watch, edit, another)),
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
    pageType: `${XMAS ? 'christmas_' : TAPE ? 'mixtape_' : RECAP ? 'recap_' : ''}${thanks ? 'thanks' : 'builder'}`,
    title: thanks ? 'Thank you for your order' : XMAS ? 'Create a Christmas surprise' : TAPE ? 'Create a mixtape recap' : RECAP ? 'Create a yearly recap' : 'Create a birthday surprise',
  });
  try {
    state.config = { ...DEFAULT_CONFIG, ...(await getConfig()) };
  } catch {
    state.config = DEFAULT_CONFIG;
  }
  // Christmas: its one song (below, once the builder itself is shown: no download for the paid screens).
  if (RECAP) useRecapMusic();
  else if (!XMAS) useConfiguredMusic(state.config);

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
  else if (RECAP) useRecapMusic();
  state.shell = createShell(state.root, { onBack: back, onCta: next });
  const draft = getDraft();
  state.photos = createPhotoManager({
    max: MAX_PHOTOS,
    draftId: draft.id,
    onChange: () => updateDraft({ photos: state.photos.toDraft() }),
    onToast: (key, vars) => toast(t(key, vars), { ms: 3400 }),
  });
  if (draft.photos.length) state.photos.restore(draft.photos).then((expired) => {
    if (!expired) return;
    // The preview they watched is no longer what they would send: back to the photos, then watch it again.
    updateDraft({ previewed: false });
    if (state.step === PIN_STEP) go(4);
  });
  // "Welcome back" is for a draft from an earlier visit, not for names just typed in this builder.
  const justStarted = XMAS && Date.now() - Number(draft.updatedAt) < 20000;
  if (draftHasContent(draft) && !justStarted) setTimeout(() => toast(t('restore.welcome')), 700);

  onLangChange(() => {
    refresh();
    // The gift language follows the UI language until the creator picks one on the PIN step.
    if (state.step < PIN_STEP && !getDraft().pin) updateDraft({ lang: getLang() });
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

  go(resumeStep(draft));
}

boot();

// for debugging in the console
window.__builder = { state, getDraft, buildPayload, checkout: () => startCheckout() };
