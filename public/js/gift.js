/**
 * Recipient entry (/g/:id): lock screen -> "Dear you" gate -> the film. A recap goes from the lock
 * screen straight to its own film (recap/gift.js, recap/mixtape/gift.js).
 *
 * The server marks a Christmas gift's page with <meta name="occasion">, so core/occasion.js knows
 * before anything is drawn; the gift's own answer from the API settles it.
 */
import { register, t, setLang, hasExplicitLang, mountLangSwitch, onLangChange } from './core/i18n.js';
import filmStrings from './i18n/film.js';
import * as audio from './core/audio.js';
import { h, sleep } from './core/dom.js';
import { giftMeta, unlockGift, getConfig } from './core/api.js';
import { showLock, showGate, serviceFooter } from './film/lock.js';
import { createPlayer, normaliseGift, firstName } from './film/player.js';
import { loadScenes, useConfiguredMusic, useChristmasMusic, useRecapMusic, CHRISTMAS_IDS } from './film/scenes/index.js';
import { initAnalytics, track } from './core/analytics.js';
import { giftName, isChristmas, isMixtape, isRecap, paths, setOccasion } from './core/occasion.js';
import recapStrings from './i18n/recap.js';
import mixtapeStrings from './i18n/mixtape.js';

register(filmStrings);
register(recapStrings);
register(mixtapeStrings);

const app = document.getElementById('app');
const giftId = (location.pathname.match(/^\/g\/([A-Za-z0-9]{8,32})\/?$/) || [])[1] || '';

/** Simple full-page message (expired / broken / pending / removed / offline). days: how long an expired link was open for. */
function showPage(kind, { onRetry, days = 0 } = {}) {
  const emoji = { expired: isMixtape() ? '📼' : isRecap() ? '💿' : isChristmas() ? '🎄' : '🎈', broken: '🔗', pending: '🎁', removed: '🎁', network: '📶' }[kind] || '🎁';
  const title = h('h1', { class: 'gift-page__title' });
  const text = h('p', { class: 'gift-page__text' });
  const cta = h('a', { class: 'btn btn-primary gift-page__cta', attrs: { href: paths().home, rel: 'noreferrer' } });
  const retry = onRetry ? h('button', { class: 'btn btn-secondary gift-page__cta', type: 'button' }) : null;
  const langHost = h('div', { class: 'gift-page__lang' });
  const paint = () => {
    const key = kind === 'network' ? 'lock.network' : null;
    title.textContent = key ? t('lock.network') : t(`page.${kind}Title`);
    text.textContent = key ? '' : t(`page.${kind}Text`, { days });
    cta.textContent = t('page.makeOwn');
    if (retry) retry.textContent = t('page.retry');
  };
  paint();
  onLangChange(paint);
  if (retry) retry.addEventListener('click', onRetry);
  app.className = 'gift-page';
  app.replaceChildren(h('div', { class: 'gift-page__card' }, h('div', { class: 'gift-page__emoji', text: emoji, attrs: { 'aria-hidden': 'true' } }), title, text, retry, kind === 'network' ? null : cta, kind === 'network' ? null : serviceFooter('gift-page__foot')), langHost);
  mountLangSwitch(langHost);
}

async function boot() {
  // Fixed title and a masked URL (/g/[gift]): nothing that identifies the gift or its people.
  initAnalytics({
    pageType: isMixtape() ? 'mixtape_gift' : isRecap() ? 'recap_gift' : isChristmas() ? 'christmas_gift' : 'gift',
    title: isMixtape() ? 'Mixtape recap' : isRecap() ? 'Yearly recap' : isChristmas() ? 'Christmas surprise' : 'Birthday surprise',
  });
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
  if (meta.status === 'expired') { showPage('expired', { days: meta.openDays }); return; }
  if (meta.status === 'removed') { showPage('removed'); return; }
  if (meta.status !== 'active') { showPage('pending'); return; }

  // A Christmas gift that can play: its song starts buffering now, long before the PIN and the gate,
  // so "Unwrap it" (lock.js showGate) starts it at once. Expired, removed and pending links never
  // download it.
  if (isChristmas()) useChristmasMusic();
  else if (isRecap()) useRecapMusic();
  getConfig().then(useConfiguredMusic).catch(() => {});
  const shortName = isChristmas() || isRecap() ? giftName : firstName;
  const names = { to: meta.recipient, toFirst: shortName(meta.recipient), from: meta.sender, fromFirst: shortName(meta.sender) };
  document.title = `🎁 ${names.toFirst}`;
  // A recap has its own film, whose colours the lock screen wears too: wait for them, but not for long.
  const recap = isMixtape() ? import('./recap/mixtape/gift.js') : isRecap() ? import('./recap/gift.js') : null;
  if (recap) await Promise.race([recap.then((m) => m.styles).catch(() => {}), sleep(3000)]);
  const scenesReady = recap || loadScenes(isChristmas() ? CHRISTMAS_IDS : undefined);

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
        if (page) { lock.destroy(); showPage(page, { days: err.data.openDays }); return { ok: false, error: 'network' }; }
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
  if (isRecap()) {
    // Its first scene has the start button, so there is no gate.
    audio.preload('theme');
    try {
      await (await scenesReady).playRecap(gift);
    } catch (err) {
      console.error(err);
      showPage('network', { onRetry: () => location.reload() });
    }
    return;
  }
  await showGate({ names });
  audio.preload('theme');
  const scenes = await scenesReady;
  const player = createPlayer({ gift: normaliseGift(gift), scenes, preview: false });
  player.start();
}

boot();
