/**
 * The recipient's side of a card (/g/<id>). js/gift.js loads cards/<id>/gift.js for a card, asks for the PIN if it
 * has one, and calls its playCard(gift).
 *
 *   prepare(id, sheets)               as soon as the page knows which card it is: its music, and the stylesheets of
 *                                     its film (the PIN screen wears its colours). Resolves when they are in
 *   showFilm({ id, label, make })     the film on the whole window. make(host) returns it (createFilm)
 *   giftData(src)                     what every film reads first, from a maker's draft or from the server's answer:
 *                                     { recipient, sender, to, from (the first names), letter, card, photos: { slot: [photo] } }
 */
import { h } from '../../core/dom.js';
import * as audio from '../../core/audio.js';
import { giftName } from '../../core/occasion.js';
import { useCardMusic } from './music.js';

/** The maker's page has these in its <head>. */
export function loadStyles(hrefs) {
  return Promise.all(hrefs.map((href) => new Promise((resolve) => {
    if (document.querySelector(`link[rel="stylesheet"][href^="${href}"]`)) { resolve(); return; }
    const link = h('link', { attrs: { rel: 'stylesheet', href } });
    link.onload = resolve;
    link.onerror = resolve;
    document.head.appendChild(link);
  })));
}

export function prepare(id, sheets = []) {
  useCardMusic(id);
  return loadStyles([
    '/css/recap/fonts.css', '/css/recap/base.css', '/css/cards/fonts.css', '/css/cards/stage.css', '/css/cards/gift.css',
    `/css/cards/${id}/theme.css`, ...sheets,
  ]);
}

export function showFilm({ id, label, make }) {
  audio.preload('theme');
  const host = h('main', { class: `cs-gift cs-gift--${id}`, attrs: { 'aria-label': label } });
  document.documentElement.classList.add('film-open');
  document.body.appendChild(host);
  const film = make(host);
  audio.mountMuteButton(host);
  const scene = host.querySelector('.cs-scene');
  if (scene) scene.focus({ preventScroll: true });
  return film;
}

const clean = (text) => String(text || '').trim();

export function giftData(src) {
  const photos = {};
  for (const p of src.photos || []) {
    if (!p || !p.url || !p.slot) continue;
    (photos[p.slot] ||= []).push({ url: p.url, w: Number(p.w) || 0, h: Number(p.h) || 0, caption: clean(p.caption) });
  }
  const [recipient, sender] = [clean(src.recipient), clean(src.sender)];
  return { recipient, sender, to: giftName(recipient), from: giftName(sender), letter: String(src.letter || '').trim(), card: src.card || {}, photos };
}
