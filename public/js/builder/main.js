/**
 * Builder controller: wizard navigation, preview (lock -> film), checkout and the sealed state.
 *
 * Flow: 1 star -> 2 cake -> 3 balloons -> 4 photos -> 5 letter -> 6 lock
 *       -> crafting -> preview lock screen -> film (preview) -> finale "Send it" -> checkout
 *       -> share sheet -> sealed screen ("Create another gift" starts over)
 *
 * One WebGL context for the whole session (spec §6.10): the workbench (builder/workbench.js) owns the
 * stage and draws the box being made in the panel / phone band; crafting mounts the same canvas full
 * screen; the preview's lock screen and film borrow it (makePageWorld(gift, { stage })), and going back
 * to edit returns it to the workbench, which rebuilds its bench world.
 */
import '../core/paper.js';
import { register, t, tIn, onLangChange, getLang, mountLangSwitch } from '../core/i18n.js';
import builderStrings from '../i18n/builder.js';
import filmStrings from '../i18n/film.js';
import * as audio from '../core/audio.js';
import { h, clamp, cleanName, sleep } from '../core/dom.js';
import { getConfig, ownerStatus } from '../core/api.js';
import { getDraft, updateDraft, draftHasContent, getOrder, setOrder, resetDraft, saveNow, onDraftChange } from '../core/store.js';
import { toast, clearToasts } from '../core/ui.js';
import { createShell } from './shell.js';
import { mountWorkbench } from './workbench.js';
import { stepStar, stepCake, stepBalloons, stepPhotos, stepLetter, stepLock, stepHeader, firstName } from './steps.js';
import { totalLine } from './extras.js';
import { createPhotoManager } from './photos.js';
import { runCrafting } from './crafting.js';
import { openCheckout, buildPayload } from './checkout.js';
import { openShare } from './share.js';
import { showLock } from '../film/lock.js';
import { createPlayer, normaliseGift } from '../film/player.js';
import { loadScenes } from '../film/scenes/index.js';
import { makePageWorld } from '../box/page-world.js';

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
  previewing: false,  // crafting / lock screen / film is over the wizard
  sheet: null,        // the open checkout or share sheet (a promise), one at a time
  lock: null,         // the preview's lock screen while it is up
  w3d: null,          // the preview's 3D box world (lock screen -> film), or null
  wb: null,           // the workbench: the live box in the panel / band (one stage for the session)
};
let previewEntry = false; // the preview owns the current history entry
let backPending = 0;      // our own history.back() calls whose popstate hasn't come yet

const FACTORIES = { 1: stepStar, 2: stepCake, 3: stepBalloons, 4: stepPhotos, 5: stepLetter, 6: stepLock };

/** Extras that show on the outside of the closed box (server/addons.js `exterior`): the recipient's
 *  lock screen knows them as flags only (gift meta `exterior`), so the preview's lock screen does too. */
const EXTERIOR = ['gold-foil-name', 'lid-photo'];
const exteriorFlags = (addOns = {}) => Object.fromEntries(EXTERIOR.filter((id) => addOns[id] === true).map((id) => [id, true]));
/** The gift's language (the words printed on the box), which can differ from the page's. */
const giftLang = (d) => (d.lang === 'hi' ? 'hi' : 'en');

/** Free the preview's 3D canvas (the film, if any, has already freed its box). */
function dropWorld3d() {
  const w = state.w3d;
  state.w3d = null;
  if (w) setTimeout(() => w.dispose(), 320); // after the film's fade-out
}

/* ------------------------------------------------------------------ wizard */
function go(step) {
  setPreviewing(false);
  dropWorld3d();
  // back from the preview (or the crafting screen): the canvas returns to the bench
  if (state.wb) state.wb.resume();
  if (state.view && state.view.destroy) state.view.destroy();
  clearToasts();
  // The focused input is removed with the old step without a focusout, so reset typing mode.
  state.shell.setTyping(false);
  state.step = clamp(step, 1, 6);
  // catalog: the add-ons the server sells (extras rows); photos: step 4, and the lid photo's requirement
  const opts = { onChange: refresh, catalog: state.config.addOns, photos: state.photos };
  if (state.step === 4) Object.assign(opts, { onSkip: () => go(5) });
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
  // Running total above the footer buttons, only once an extra is picked (a text one once written).
  if (state.shell && state.shell.total) {
    const line = totalLine(d, state.config);
    state.shell.total.textContent = line;
    state.shell.total.hidden = !line;
  }
  const name = firstName(d.recipient);
  document.title = name ? t('doc.titleFor', { name }) : t('doc.title');
  // the box follows the step and its validity (blank until valid: the part inks with the CTA)
  if (state.wb) state.wb.refresh();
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
  state.busy = true;
  setPreviewing(true);
  saveNow();
  const draft = getDraft();
  const photos = state.photos.toDraft();
  const gift = normaliseGift({ ...draft, photos });
  dropWorld3d();
  const wb = state.wb;
  // Crafting: the workbench's canvas goes full screen (the finished box, one slow arc).
  const [craft, scenes] = await Promise.all([
    quick ? Promise.resolve(null) : runCrafting(draft, photos.length, { onStage: (el, info) => { if (wb) wb.craft(el, info); } }),
    loadScenes(),
  ]);
  audio.preload('theme');
  if (!state.previewing) { state.busy = false; if (craft) craft.remove(); return; } // closed with Back meanwhile
  // The preview draws on the same stage (never two WebGL contexts): a 300 ms veil to the room colour,
  // the bench world goes (the kit stays), and the room world is built on it for the lock screen. A bench
  // world still being built is simply let go (handOver cancels it; a world finishing late never shows).
  let stage = null;
  if (wb) {
    const mode = await Promise.race([wb.ready, new Promise((r) => setTimeout(() => r(wb.mode), 2500))]);
    if (mode === '3d' && wb.mode === '3d') {
      // the 300 ms veil (a Web Animation runs on frames: a starved device must not hold the preview up)
      if (craft && craft.veil) await Promise.race([craft.veil(wb.veilColor), sleep(700)]);
      if (!state.previewing) { state.busy = false; if (craft) craft.remove(); return; }
      stage = wb.handOver();
    }
  }
  state.busy = false;
  // The preview's lock screen shows the box the recipient's will (gift.js): before the PIN only the
  // public meta (the names, the PIN length, the exterior extras as flags), its words in the GIFT's
  // language; the age stamp and the lid photo arrive with setGift() once the PIN is right.
  // The 3D box is never waited for by the lock screen (it fades in when ready).
  const exterior = exteriorFlags(draft.addOns);
  const meta = { recipient: gift.recipient, sender: gift.sender, pinLength: draft.pinLength, addOns: exterior };
  const w3dReady = makePageWorld(meta, { lang: giftLang(draft), stage }).catch(() => null);
  const keepWorld = (w) => {
    if (!w) return null;
    if (!state.previewing) { w.dispose(); return null; }
    state.w3d = w;
    return w;
  };

  const names = { to: gift.recipient, toFirst: firstName(gift.recipient), from: gift.sender, fromFirst: firstName(gift.sender) };
  if (!state.pinViewed) {
    const lock = showLock({
      world: w3dReady.then((w) => { const k = keepWorld(w); return k ? k.world : null; }),
      exterior,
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
  } else {
    if (craft) craft.remove();
  }
  // The film adopts the box if it is ready by now (a short wait at most); otherwise it plays without it.
  const w3d = keepWorld(await Promise.race([w3dReady, new Promise((r) => setTimeout(() => r(null), 1500))])) || null;
  if (!w3d) w3dReady.then((w) => { if (w && state.w3d !== w) w.dispose(); });
  if (w3d) {
    if (w3d.world.state === 'closed') w3d.world.unlockNow(); // re-watching: the lock already lies open
    // the PIN is right: the whole gift (the age stamp, photo 1 under the lid's butter paper), as gift.js
    try { await w3d.world.setGift(gift); } catch (err) { console.error('[preview] box', err); }
  }
  if (!state.previewing) return;
  launchFilm(gift, scenes, stage);
}

/** `stage`: the workbench's stage the preview borrowed. The film adopts it even when the room world was
 *  late (it then builds its box on it), so the page never holds a second WebGL context. */
function launchFilm(gift, scenes, stage = null) {
  if (state.player) state.player.destroy(); // never two films on top of each other
  const name = firstName(gift.recipient);
  const paid = currentPaidOrder();
  const w3d = state.w3d;
  const player = createPlayer({
    gift,
    scenes,
    preview: true,
    stage3d: w3d ? w3d.stage : stage,
    world: w3d ? w3d.world : null,
    onExit: () => { if (state.player === player) state.player = null; go(5); },
    finaleCta: {
      // functions, so the finale re-reads them when the language changes mid-film
      label: () => (paid ? t('finale.open') : (name ? t('finale.send', { name }) : t('finale.sendAnon'))),
      hint: () => (paid ? '' : t('finale.sendHint')),
      onClick: () => onFinaleCta(),
    },
  });
  state.player = player;
  if (w3d) w3d.release();
  player.start();
}

/** Open the checkout / share sheet unless one is already open (the finale CTA can fire again). */
function openSheet(open) {
  if (state.sheet) return null;
  // the box behind the sheet holds still meanwhile (no frames drawn)
  if (state.wb) state.wb.pause(true);
  const p = Promise.resolve().then(open);
  state.sheet = p;
  p.catch(() => {}).then(() => {
    if (state.sheet === p) state.sheet = null;
    if (state.wb) state.wb.pause(false);
  });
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
  const res = await openSheet(() => openCheckout({ draft, photos: state.photos.toDraft(), config: state.config }));
  if (!res || res.status !== 'paid') return;
  if (state.player) { state.player.destroy(); state.player = null; }
  showSealed(res.order);
  openShare({ order: res.order, config: state.config, onAnother: startOver });
}

/* ------------------------------------------------------------------ after payment */
/**
 * The sealed screen's picture of the box: the lid label painted in 2D (box/label.js) on a kraft tile,
 * rotated -2deg (builder.css): the name in sindoor ink (or flat gold foil when that extra was bought),
 * the gift language's small line, the age stamp and the pet-name stamp. Names only via fillText.
 */
function sealedLabel(order) {
  const canvas = h('canvas', { attrs: { width: '640', height: '366' } });
  const wrap = h('div', { class: 'sealed-label', attrs: { 'aria-hidden': 'true' } }, canvas);
  const d = getDraft();
  const name = cleanName(order.recipient || d.recipient || '');
  // extras and the age come from the draft this order was paid for (same recipient)
  const same = cleanName(d.recipient) === name;
  const lang = order.lang === 'hi' || order.lang === 'en' ? order.lang : d.lang;
  const age = same && /^\d{1,3}$/.test(String(d.age || '')) ? String(Number(d.age)) : '';
  const petRaw = same && d.addOns ? d.addOns['pet-name'] : '';
  const pet = typeof petRaw === 'string' ? cleanName(petRaw) : '';
  const foil = Boolean(same && d.addOns && d.addOns['gold-foil-name'] === true);
  Promise.all([import('../box/label.js'), import('../three/canvas-tex.js'), import('../three/random.js'), import('../box/tex.js')])
    .then(async ([L, C, R, X]) => {
      const opts = {
        name,
        forLine: tIn(lang, 'box.for'),
        forPos: lang === 'hi' ? 'after' : 'before',
        stamp: age ? tIn(lang, 'box.turning', { n: age }) : '',
        aka: pet ? tIn(lang, 'box.aka', { pet }) : '',
        nameStyle: foil ? 'foil-flat' : 'ink',
        paper: C.paperCanvas({ size: 512, base: X.PALETTE.rag, fibres: 260, fibreDark: 0.05, mottle: 0.035, specks: 30, rand: R.makeRandom(41) }),
        mask: C.deckleMask({ width: 640, height: 366, edge: 0.03, rand: R.makeRandom(43) }),
        seed: 1,
      };
      await L.labelFonts(opts);
      L.paintLabel(canvas.getContext('2d'), 640, 366, opts);
    })
    .catch(() => { /* the screen works without its picture */ });
  return wrap;
}

function showSealed(order) {
  setPreviewing(false);
  dropWorld3d();
  // the builder is gone: free the workbench's stage (the only WebGL context)
  if (state.wb) { state.wb.destroy(); state.wb = null; }
  if (state.shell && state.shell.destroy) state.shell.destroy();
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
      sealedLabel(order),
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
  // Same page and query (keeps ?lang=, and the path if the app lives under e.g. /birthday/).
  location.assign(location.pathname + location.search);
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
  // Always open on step 1 (the starting page). Draft fields stay filled so a refresh never dumps
  // someone mid-wizard on the letter / PIN step; they walk forward again with their words intact.
  if (draftHasContent(draft)) setTimeout(() => toast(t('restore.welcome')), 700);
  // The workbench: the box being made, live in the panel / band (3D, or the 2D label art without WebGL2).
  state.wb = mountWorkbench(state.shell.wbHost, {
    getDraft,
    onDraftChange,
    getStep: () => state.step,
    isValid: () => Boolean(state.view && state.view.isValid && state.view.isValid()),
    photos: state.photos,
    shell: state.shell,
  });

  onLangChange(() => {
    refresh();
    // The gift language follows the UI language until the creator picks one on the lock step.
    if (state.step < 6 && !getDraft().pin) updateDraft({ lang: getLang() });
  });
  // checkout.js read the prices afresh (a 409 price change): the footer's running total follows
  window.addEventListener('bd:config-change', () => refresh());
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

  go(1);
}

boot();

// for debugging in the console
window.__builder = { state, getDraft, buildPayload, checkout: () => startCheckout() };
