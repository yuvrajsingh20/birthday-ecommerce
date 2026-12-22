/**
 * Recipient entry (/g/:id): lock screen -> "Dear you" gate -> the film.
 *
 * The server marks a Christmas gift's page with <meta name="occasion">, so core/occasion.js knows
 * before anything is drawn; the gift's own answer from the API settles it.
 */
import { register, t, setLang, hasExplicitLang, mountLangSwitch, onLangChange } from './core/i18n.js';
import filmStrings from './i18n/film.js';
import * as audio from './core/audio.js';
import { h } from './core/dom.js';
import { giftMeta, unlockGift, getConfig } from './core/api.js';
import { showLock, showGate, serviceFooter } from './film/lock.js';
import { createPlayer, normaliseGift, firstName } from './film/player.js';
import { loadScenes, useConfiguredMusic, useChristmasMusic, CHRISTMAS_IDS } from './film/scenes/index.js';
import { initAnalytics, track } from './core/analytics.js';
import { giftName, isChristmas, paths, setOccasion } from './core/occasion.js';

register(filmStrings);

const app = document.getElementById('app');
const giftId = (location.pathname.match(/^\/g\/([A-Za-z0-9]{8,32})\/?$/) || [])[1] || '';

/** Simple full-page message (expired / broken / pending / removed / offline). */
function showPage(kind, { onRetry } = {}) {
  const emoji = { expired: isChristmas() ? '🎄' : '🎈', broken: '🔗', pending: '🎁', removed: '🎁', network: '📶' }[kind] || '🎁';
  const title = h('h1', { class: 'gift-page__title' });
  const text = h('p', { class: 'gift-page__text' });
  const cta = h('a', { class: 'btn btn-primary gift-page__cta', attrs: { href: paths().home, rel: 'noreferrer' } });
  const retry = onRetry ? h('button', { class: 'btn btn-secondary gift-page__cta', type: 'button' }) : null;
  const langHost = h('div', { class: 'gift-page__lang' });
  // How long links stay open comes from the server (LINK_EXPIRY_DAYS); the text waits for it.
  let days = 0;
  let daysKnown = kind !== 'expired';
  const paint = () => {
    const key = kind === 'network' ? 'lock.network' : null;
    title.textContent = key ? t('lock.network') : t(`page.${kind}Title`);
    text.textContent = key || !daysKnown ? '' : t(`page.${kind}Text`, { days });
    cta.textContent = t('page.makeOwn');
    if (retry) retry.textContent = t('page.retry');
  };
  paint();
  onLangChange(paint);
  if (kind === 'expired') {
    getConfig().then((cfg) => { days = Number(cfg.linkExpiryDays) || 0; }, () => {}).then(() => { daysKnown = true; paint(); });
  }
  if (retry) retry.addEventListener('click', onRetry);
  app.className = 'gift-page';
  app.replaceChildren(h('div', { class: 'gift-page__card' }, h('div', { class: 'gift-page__emoji', text: emoji, attrs: { 'aria-hidden': 'true' } }), title, text, retry, kind === 'network' ? null : cta, kind === 'network' ? null : serviceFooter('gift-page__foot')), langHost);
  mountLangSwitch(langHost);
}

async function boot() {
  // Fixed title and a masked URL (/g/[gift]): nothing that identifies the gift or its people.
  initAnalytics({ pageType: isChristmas() ? 'christmas_gift' : 'gift', title: isChristmas() ? 'Christmas surprise' : 'Birthday surprise' });
  if (!giftId) { showPage('broken'); return; }
  let meta;
  try {
    meta = await giftMeta(giftId);
  } catch (err) {
    if (err && err.status === 404) showPage('broken');
    else showPage('network', { onRetry: () => location.reload() });
    return;
  }
  setOccasion(meta.occasion);
  if (!hasExplicitLang() && meta.lang) setLang(meta.lang, { persist: false });
  if (meta.status === 'expired') { showPage('expired'); return; }
  if (meta.status === 'removed') { showPage('removed'); return; }
  if (meta.status !== 'active') { showPage('pending'); return; }

  // A Christmas gift that can play: its song starts buffering now, long before the PIN and the gate,
  // so "Unwrap it" (lock.js showGate) starts it at once. Expired, removed and pending links never
  // download it.
  if (isChristmas()) useChristmasMusic();
  getConfig().then(useConfiguredMusic).catch(() => {});
  const shortName = isChristmas() ? giftName : firstName;
  const names = { to: meta.recipient, toFirst: shortName(meta.recipient), from: meta.sender, fromFirst: shortName(meta.sender) };
  document.title = `🎁 ${names.toFirst}`;
  const scenesReady = loadScenes(isChristmas() ? CHRISTMAS_IDS : undefined);

  let gift = null;
  app.replaceChildren();
  // A reload in the same tab shouldn't ask for the PIN again.
  const memoKey = `bd.unlocked.${giftId}`;
  let remembered = '';
  try { remembered = sessionStorage.getItem(memoKey) || ''; } catch { /* ignore */ }
  if (remembered) {
    try { gift = (await unlockGift(giftId, remembered)).gift; } catch { gift = null; }
    if (!gift) { try { sessionStorage.removeItem(memoKey); } catch { /* ignore */ } }
  }
  if (gift) {
    await startFilm(gift, names, scenesReady);
    return;
  }
  const lock = showLock({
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
        const page = { expired: 'expired', removed: 'removed', not_ready: 'pending', not_found: 'broken' }[err && err.code];
        if (page) { lock.destroy(); showPage(page); return { ok: false, error: 'network' }; }
        return { ok: false, error: 'network' };
      }
    },
  });
  await lock.done;
  await startFilm(gift, names, scenesReady);
}

async function startFilm(gift, names, scenesReady) {
  track('birthday_experience_opened', { lang: gift.lang === 'hi' ? 'hi' : 'en', photo_count: (gift.photos || []).length });
  // Warm the photos and the music while the gate is showing (a Christmas song: since the page opened).
  for (const p of gift.photos || []) { const img = new Image(); img.decoding = 'async'; img.src = p.url; }
  await showGate({ names });
  audio.preload('theme');
  const scenes = await scenesReady;
  const player = createPlayer({ gift: normaliseGift(gift), scenes, preview: false });
  player.start();
}

boot();
