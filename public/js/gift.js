/**
 * Recipient entry (/g/:id): lock screen -> "Dear you" gate -> the film.
 */
import { register, t, setLang, getLang, hasExplicitLang, mountLangSwitch, onLangChange } from './core/i18n.js';
import filmStrings from './i18n/film.js';
import * as audio from './core/audio.js';
import { h } from './core/dom.js';
import { giftMeta, unlockGift, getConfig } from './core/api.js';
import { showLock, showGate } from './film/lock.js';
import { createPlayer, normaliseGift, firstName } from './film/player.js';
import { loadScenes } from './film/scenes/index.js';
import { makePageWorld } from './box/page-world.js';

register(filmStrings);

const app = document.getElementById('app');
const giftId = (location.pathname.match(/^\/g\/([A-Za-z0-9]{8,32})\/?$/) || [])[1] || '';

/** Simple full-page message (expired / broken / pending / offline). */
function showPage(kind, { onRetry } = {}) {
  // The painted lid label stands in for the old emoji: the page shows the box's paper, not a pictogram.
  const title = h('h1', { class: 'gift-page__title' });
  const text = h('p', { class: 'gift-page__text' });
  const cta = h('a', { class: 'btn btn-primary gift-page__cta', attrs: { href: '/' } });
  const retry = onRetry ? h('button', { class: 'btn btn-secondary gift-page__cta', type: 'button' }) : null;
  const langHost = h('div', { class: 'gift-page__lang' });
  const paint = () => {
    const key = kind === 'network' ? 'lock.network' : null;
    title.textContent = key ? t('lock.network') : t(`page.${kind}Title`);
    text.textContent = key ? '' : t(`page.${kind}Text`);
    cta.textContent = t('page.makeOwn');
    if (retry) retry.textContent = t('page.retry');
  };
  paint();
  onLangChange(paint);
  if (retry) retry.addEventListener('click', onRetry);
  app.className = 'gift-page';
  app.replaceChildren(h('div', { class: 'gift-page__card' }, title, text, retry, kind === 'network' ? null : cta), langHost);
  mountLangSwitch(langHost);
}

async function boot() {
  if (!giftId) { showPage('broken'); return; }
  let meta;
  try {
    meta = await giftMeta(giftId);
  } catch (err) {
    if (err && err.status === 404) showPage('broken');
    else showPage('network', { onRetry: () => location.reload() });
    return;
  }
  if (!hasExplicitLang() && meta.lang) setLang(meta.lang, { persist: false });
  if (meta.status === 'expired') { showPage('expired'); return; }
  if (meta.status !== 'active') { showPage('pending'); return; }

  getConfig().then((cfg) => { if (cfg.music && cfg.music.url) audio.configure({ musicUrl: cfg.music.url }); }).catch(() => {});
  const names = { to: meta.recipient, toFirst: firstName(meta.recipient), from: meta.sender, fromFirst: firstName(meta.sender) };
  document.title = names.toFirst ? t('lock.for', { name: names.toFirst }) : t('lock.forYou');
  const scenesReady = loadScenes();

  let gift = null;
  app.replaceChildren();
  // The 3D box for the whole visit (null on devices that can't: the classic screens play). Never waited
  // for: the lock screen shows at once and the box fades in when it is ready.
  const w3dReady = makePageWorld({ recipient: meta.recipient, sender: meta.sender, pinLength: meta.pinLength, addOns: meta.exterior || {} }, { lang: getLang() }).catch(() => null);
  // A reload in the same tab shouldn't ask for the PIN again.
  const memoKey = `bd.unlocked.${giftId}`;
  let remembered = '';
  try { remembered = sessionStorage.getItem(memoKey) || ''; } catch { /* ignore */ }
  if (remembered) {
    try { gift = (await unlockGift(giftId, remembered)).gift; } catch { gift = null; }
    if (!gift) { try { sessionStorage.removeItem(memoKey); } catch { /* ignore */ } }
  }
  if (gift) {
    await startFilm(gift, names, scenesReady, w3dReady);
    return;
  }
  const lock = showLock({
    world: w3dReady.then((w) => (w ? w.world : null)),
    exterior: meta.exterior || {},
    names,
    pinLength: meta.pinLength,
    hint: meta.hint,
    preview: false,
    verify: async (pin) => {
      try {
        const res = await unlockGift(giftId, pin);
        gift = res.gift;
        try { sessionStorage.setItem(memoKey, pin); } catch { /* ignore */ }
        return { ok: true };
      } catch (err) {
        if (err && err.code === 'wrong_pin') return { ok: false, error: 'wrong', attemptsLeft: err.data.attemptsLeft };
        if (err && err.code === 'locked') return { ok: false, error: 'locked', retryAfter: err.data.retryAfter };
        // The gift changed since the page loaded: show its page instead of "check your internet".
        const page = { expired: 'expired', not_ready: 'pending', not_found: 'broken' }[err && err.code];
        if (page) { lock.destroy(); showPage(page); return { ok: false, error: 'network' }; }
        return { ok: false, error: 'network' };
      }
    },
  });
  await lock.done;
  await startFilm(gift, names, scenesReady, w3dReady);
}

/**
 * While the gate is up (the recipient is reading), build the cake into the closed box and compile its
 * shaders, so scene 2 opens onto a cake that is already there instead of building it mid-animation
 * (spec §6.8). Best effort: the cake scene builds it itself if this has not finished.
 */
function prewarmBox(fw, gift) {
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 150));
  idle(() => {
    import('./film/scenes3d/cake.js')
      .then((m) => m.internals && m.internals.partsFor(fw, gift))
      .then(() => { if (fw.precompile) fw.precompile(); })
      .catch(() => {});
  }, { timeout: 1200 });
}

async function startFilm(gift, names, scenesReady, w3dReady) {
  // Warm the photos and the music while the gate is showing.
  for (const p of gift.photos || []) { const img = new Image(); img.decoding = 'async'; img.src = p.url; }
  const full = normaliseGift(gift);
  // The box if it is ready by now (a short wait at most); a slow device gets the classic film.
  const w3d = await Promise.race([w3dReady, new Promise((r) => setTimeout(() => r(null), 1500))]);
  if (!w3d) w3dReady.then((w) => w && w.dispose());
  if (w3d) {
    if (w3d.world.state === 'closed') w3d.world.unlockNow(); // opened from memory: no PIN typed
    await w3d.world.setGift(full);
  }
  if (w3d) prewarmBox(w3d.world, full);
  await showGate({ names, world: w3d ? w3d.world : null, gift: full });
  audio.preload('theme');
  const scenes = await scenesReady;
  // The film adopts the canvas and the box: no cut, no second WebGL context.
  const player = createPlayer({ gift: full, scenes, preview: false, stage3d: w3d ? w3d.stage : null, world: w3d ? w3d.world : null });
  if (w3d) w3d.release();
  player.start();
}

boot();
