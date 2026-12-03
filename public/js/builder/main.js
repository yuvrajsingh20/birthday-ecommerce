/**
 * Builder controller: wizard navigation, preview (lock -> film), checkout and the sealed state.
 *
 * Flow: 1 star -> 2 cake -> 3 balloons -> 4 photos -> 5 letter -> 6 lock
 *       -> crafting -> preview lock screen -> film (preview) -> finale "Send it" -> checkout
 *       -> share sheet -> sealed screen ("Create another gift" starts over)
 */
import { register, t, onLangChange, getLang, mountLangSwitch } from '../core/i18n.js';
import builderStrings from '../i18n/builder.js';
import filmStrings from '../i18n/film.js';
import * as audio from '../core/audio.js';
import { h, clamp } from '../core/dom.js';
import { getConfig, ownerStatus } from '../core/api.js';
import { getDraft, updateDraft, draftHasContent, getOrder, setOrder, resetDraft, saveNow, onDraftChange } from '../core/store.js';
import { toast, clearToasts } from '../core/ui.js';
import { createShell } from './shell.js';
import { stepStar, stepCake, stepBalloons, stepPhotos, stepLetter, stepLock, stepHeader, firstName } from './steps.js';
import { createPhotoManager } from './photos.js';
import { runCrafting } from './crafting.js';
import { openCheckout, buildPayload } from './checkout.js';
import { openShare } from './share.js';
import { showLock } from '../film/lock.js';
import { createPlayer, normaliseGift } from '../film/player.js';
import { loadScenes } from '../film/scenes/index.js';

register(builderStrings);
register(filmStrings);

const DEFAULT_CONFIG = {
  brand: 'Birthday Surprise',
  price: { amount: 199, mrp: 0, currency: 'INR' },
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
};

const FACTORIES = { 1: stepStar, 2: stepCake, 3: stepBalloons, 4: stepPhotos, 5: stepLetter, 6: stepLock };

/* ------------------------------------------------------------------ wizard */
function go(step) {
  if (state.view && state.view.destroy) state.view.destroy();
  clearToasts();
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

async function next() {
  if (state.busy) return;
  audio.unlock();
  if (!state.view.validate()) { audio.sfx('tap'); return; }
  audio.sfx('tap');
  if (state.step < 5) { go(state.step + 1); return; }
  if (state.step === 5) {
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
  audio.sfx('tap');
  if (state.step === 6 && state.pinMode === 'back') { state.pinMode = 'preview'; startPreview({ quick: true }); return; }
  if (state.step > 1) go(state.step === 6 ? 5 : state.step - 1);
}

/* ------------------------------------------------------------------ preview */
async function startPreview({ quick = false } = {}) {
  if (state.busy) return;
  state.busy = true;
  saveNow();
  const draft = getDraft();
  const photos = state.photos.toDraft();
  const gift = normaliseGift({ ...draft, photos });
  const [craft, scenes] = await Promise.all([
    quick ? Promise.resolve(null) : runCrafting(draft, photos.length),
    loadScenes(),
  ]);
  audio.preload('theme');
  state.busy = false;

  const names = { to: gift.recipient, toFirst: firstName(gift.recipient), from: gift.sender, fromFirst: firstName(gift.sender) };
  if (!state.pinViewed) {
    const lock = showLock({
      names,
      pinLength: draft.pinLength,
      hint: draft.hint,
      preview: true,
      verify: async (pin) => (pin === getDraft().pin ? { ok: true } : { ok: false, error: 'wrong' }),
      onBackToEdit: () => go(5),
      onChangePin: () => { state.pinMode = 'back'; go(6); },
    });
    if (craft) craft.remove();
    await lock.done;
    state.pinViewed = true;
  } else if (craft) {
    craft.remove();
  }
  launchFilm(gift, scenes);
}

function launchFilm(gift, scenes) {
  const name = firstName(gift.recipient);
  const paid = currentPaidOrder();
  state.player = createPlayer({
    gift,
    scenes,
    preview: true,
    onExit: () => { state.player = null; go(5); },
    finaleCta: {
      label: paid ? t('finale.open') : (name ? t('finale.send', { name }) : t('finale.sendAnon')),
      hint: paid ? '' : t('finale.sendHint'),
      onClick: () => onFinaleCta(),
    },
  });
  state.player.start();
}

/** The paid order for exactly this draft, if any. */
function currentPaidOrder() {
  const order = getOrder();
  if (!order || order.status !== 'active') return null;
  return order;
}

async function onFinaleCta() {
  audio.sfx('tap');
  const paid = currentPaidOrder();
  if (paid) { await openShare({ order: paid, config: state.config, onAnother: startOver }); return; }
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
  const res = await openCheckout({ draft, photos: state.photos.toDraft(), config: state.config });
  if (res.status !== 'paid') return;
  if (state.player) { state.player.destroy(); state.player = null; }
  showSealed(res.order);
  openShare({ order: res.order, config: state.config, onAnother: startOver });
}

/* ------------------------------------------------------------------ after payment */
function showSealed(order) {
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
      h('div', { class: 'sealed-emoji', text: '🎁', attrs: { 'aria-hidden': 'true' } }),
      title,
      sub,
      h('div', { class: 'sealed-actions' }, shareBtn, watch, another)),
    tools);
  mountLangSwitch(tools);
  paint();
  onLangChange(paint);
  shareBtn.addEventListener('click', () => openShare({ order, config: state.config, onAnother: startOver }));
  another.addEventListener('click', () => {
    if (window.confirm(t('share.anotherConfirm'))) startOver();
  });
  state.shell = null;
  state.root.replaceChildren(wrap);
}

function startOver() {
  setOrder(null);
  resetDraft();
  location.href = '/';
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
    if (err && (err.status === 404 || err.status === 403)) setOrder(null);
  }
  return null;
}

async function boot() {
  state.root = document.getElementById('app');
  try {
    state.config = { ...DEFAULT_CONFIG, ...(await getConfig()) };
  } catch {
    state.config = DEFAULT_CONFIG;
  }
  if (state.config.music && state.config.music.url) audio.configure({ musicUrl: state.config.music.url });

  // Browsers allow sound only after a gesture: unlock on the first one anywhere.
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true, once: true });
  window.addEventListener('keydown', unlock, { capture: true, once: true });

  const paid = await restoreOrder();
  if (paid) {
    showSealed(paid);
    const fresh = getOrder();
    if (fresh && !fresh.shared) openShare({ order: fresh, config: state.config, onAnother: startOver });
    return;
  }

  state.shell = createShell(state.root, { onBack: back, onCta: next });
  const draft = getDraft();
  state.photos = createPhotoManager({
    max: 5,
    draftId: draft.id,
    onChange: () => updateDraft({ photos: state.photos.toDraft() }),
    onToast: (key, vars) => toast(t(key, vars), { ms: 3400 }),
  });
  if (draft.photos.length) state.photos.restore(draft.photos);
  if (draftHasContent(draft)) setTimeout(() => toast(t('restore.welcome')), 700);

  onLangChange(() => {
    refresh();
    // The gift language follows the UI language until the creator picks one on the lock step.
    if (state.step < 6 && !getDraft().pin) updateDraft({ lang: getLang() });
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

  const startStep = clamp(Number(draft.step) || 1, 1, 6);
  go(startStep === 6 && !draft.recipient ? 1 : startStep);
}

boot();

// for debugging in the console
window.__builder = { state, getDraft, buildPayload, checkout: () => startCheckout() };
