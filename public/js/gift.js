/**
 * Recipient entry (/g/:id): lock screen -> "Dear you" gate -> the film. A recap goes from the lock
 * screen straight to its own film (recap/gift.js, recap/mixtape/gift.js), and so does a card
 * (cards/<id>/gift.js). A wedding invitation has no lock: every guest opens it with the link.
 *
 * The server marks a Christmas gift's page with <meta name="occasion">, so core/occasion.js knows
 * before anything is drawn; the gift's own answer from the API settles it.
 */
import { register, t, setLang, hasExplicitLang, mountLangSwitch, onLangChange } from './core/i18n.js';
import filmStrings from './i18n/film.js';
import * as audio from './core/audio.js';
import { h, sleep } from './core/dom.js';
import { giftMeta, unlockGift, openGift, getConfig } from './core/api.js';
import { showLock, showGate, serviceFooter } from './film/lock.js';
import { createPlayer, normaliseGift, firstName } from './film/player.js';
import { loadScenes, useConfiguredMusic, useChristmasMusic, useRecapMusic, CHRISTMAS_IDS } from './film/scenes/index.js';
import { initAnalytics, track } from './core/analytics.js';
import { getOccasion, giftName, isCard, isChristmas, isMixtape, isRecap, paths, setOccasion } from './core/occasion.js';
import { CARDS } from './core/cards.js';
import recapStrings from './i18n/recap.js';
import mixtapeStrings from './i18n/mixtape.js';
import cardStrings from './i18n/cards.js';

register(filmStrings);
register(recapStrings);
register(mixtapeStrings);
register(cardStrings);

const app = document.getElementById('app');
const giftId = (location.pathname.match(/^\/g\/([A-Za-z0-9]{8,32})\/?$/) || [])[1] || '';

/** The page for a gift that no longer opens, by the server's word for it. */
const CLOSED = { expired: 'expired', removed: 'removed', not_ready: 'pending', not_found: 'broken' };

/** Simple full-page message (expired / broken / pending / removed / offline). days: how long an expired link was open for. */
function showPage(kind, { onRetry, days = 0 } = {}) {
  const emoji = { expired: isCard() ? '💌' : isMixtape() ? '📼' : isRecap() ? '💿' : isChristmas() ? '🎄' : '🎈', broken: '🔗', pending: '🎁', removed: '🎁', network: '📶' }[kind] || '🎁';
  const title = h('h1', { class: 'gift-page__title' });
  const text = h('p', { class: 'gift-page__text' });
  const cta = h('a', { class: 'btn btn-primary gift-page__cta', attrs: { href: isCard() ? paths().create : paths().home, rel: 'noreferrer' } });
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
    pageType: isCard() ? `${getOccasion()}_gift` : isMixtape() ? 'mixtape_gift' : isRecap() ? 'recap_gift' : isChristmas() ? 'christmas_gift' : 'gift',
    title: isCard() ? CARDS[getOccasion()].name : isMixtape() ? 'Mixtape recap' : isRecap() ? 'Yearly recap' : isChristmas() ? 'Christmas surprise' : 'Birthday surprise',
  });
  if (!giftId) { showPage('broken'); return; }
  // Nobody has to type anything for an invitation: what is in it comes along with the first answer.
  const opened = isCard() && CARDS[getOccasion()].open ? openGift(giftId) : null;
  if (opened) opened.catch(() => {}); // looked at below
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
  if (!isCard()) getConfig().then(useConfiguredMusic).catch(() => {}); // a card's film brings its own
  const shortName = isChristmas() || isRecap() || isCard() ? giftName : firstName;
  const names = { to: meta.recipient, toFirst: shortName(meta.recipient), from: meta.sender, fromFirst: shortName(meta.sender) };
  document.title = meta.open ? `${names.from} & ${names.to}` : `🎁 ${names.toFirst}`;
  // A recap or a card has its own film, whose colours the lock screen wears too: wait for them, but not for long.
  const recap = isCard() ? import(`./cards/${getOccasion()}/gift.js`) : isMixtape() ? import('./recap/mixtape/gift.js') : isRecap() ? import('./recap/gift.js') : null;
  if (recap) await Promise.race([recap.then((m) => m.styles).catch(() => {}), sleep(3000)]);
  const scenesReady = recap || loadScenes(isChristmas() ? CHRISTMAS_IDS : undefined);

  let gift = null;
  if (meta.open) {
    try {
      gift = (await (opened || openGift(giftId))).gift;
    } catch (err) {
      const page = CLOSED[err && err.code];
      if (page) showPage(page, { days: err.data.openDays });
      else showPage('network', { onRetry: () => location.reload() });
      return;
    }
    app.replaceChildren();
    await startFilm(gift, names, scenesReady);
    return;
  }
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
        const page = CLOSED[err && err.code];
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
  if (isRecap() || isCard()) {
    // Its first scene has the start button, so there is no gate.
    if (!isCard()) audio.preload('theme'); // a card says which track first (cards/kit/gift.js)
    try {
      const film = await scenesReady;
      await (film.playCard || film.playRecap)(gift);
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
