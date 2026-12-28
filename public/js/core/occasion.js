/**
 * The occasion a page is about: 'birthday' (every page unless told otherwise), 'christmas', 'recap'
 * (the yearly recap), 'mixtape' (the other recap: the year on a tape), or one of the cards: 'apology',
 * 'series', 'period' or 'wedding' (cards.js).
 *
 * They are the same product with their own film and wording: one checkout and one gift page serve
 * all of them. What differs hangs off this one value:
 *   - wording: core/i18n.js uses "<key>@christmas" or "<key>@recap" wherever that string exists, and on
 *     a mixtape page "<key>@mixtape" before "<key>@recap". A card's page uses "<key>@<card>", then
 *     "<key>@card";
 *   - the saved draft and order: core/store.js keeps them under separate names, so gifts for
 *     different occasions can be in progress in the same browser;
 *   - addresses: paths() below;
 *   - the server stores it on the gift (server/occasion.js). A gift without one is a birthday gift.
 *
 * It is known before anything is drawn: from the address of our own pages, or on the recipient's
 * page (/g/<id>) from a <meta name="occasion"> the server adds.
 */
import { CARDS, CARD_IDS } from './cards.js';

export const BIRTHDAY = 'birthday';
export const CHRISTMAS = 'christmas';
export const RECAP = 'recap';
export const MIXTAPE = 'mixtape';
const OCCASIONS = [CHRISTMAS, RECAP, MIXTAPE, ...CARD_IDS];

/** The three trees a Christmas gift can have, and the lights each one comes with. */
export const TREES = Object.freeze(['classic', 'rose', 'snow']);
export const TREE_LIGHTS = Object.freeze({ classic: 'warm', rose: 'multi', snow: 'berry' });

/** home: the page to send people to. create: the builder. thanks: after paying (Meta's conversion URL). */
const PATHS = {
  [BIRTHDAY]: { home: '/birthday', create: '/birthday', thanks: '/thank-you' },
  [CHRISTMAS]: { home: '/christmas', create: '/christmas/make', thanks: '/thank-you?occasion=christmas' },
  [RECAP]: { home: '/yearly-recaps', create: '/yearly-recap/make', thanks: '/thank-you?occasion=recap' },
  [MIXTAPE]: { home: '/yearly-recaps', create: '/mixtape-recap/make', thanks: '/thank-you?occasion=mixtape' },
  // The cards have no page of their own: the home page shows them.
  ...Object.fromEntries(CARD_IDS.map((id) => [id, { home: '/', create: CARDS[id].create, thanks: `/thank-you?occasion=${id}` }])),
};

function fromPage() {
  try {
    const p = location.pathname.replace(/\/+$/, '');
    if (p === '/christmas' || p.startsWith('/christmas/')) return CHRISTMAS;
    if (p === '/yearly-recap' || p.startsWith('/yearly-recap/')) return RECAP;
    if (p === '/mixtape-recap' || p.startsWith('/mixtape-recap/')) return MIXTAPE;
    const card = CARD_IDS.find((id) => p === CARDS[id].create);
    if (card) return card;
    if (p === '/thank-you') {
      const occasion = new URLSearchParams(location.search).get('occasion');
      if (OCCASIONS.includes(occasion)) return occasion;
    }
    const meta = document.querySelector('meta[name="occasion"]');
    if (meta && OCCASIONS.includes(meta.content)) return meta.content;
  } catch { /* no page (tests): the default */ }
  return BIRTHDAY;
}

let current = fromPage();
// Occasion colours hang off <html data-occasion> (builder.css, film.css).
if (current !== BIRTHDAY && typeof document !== 'undefined') document.documentElement.dataset.occasion = current;

export const getOccasion = () => current;
export const isChristmas = () => current === CHRISTMAS;
/** Either recap: the yearly one or the mixtape. */
export const isRecap = () => current === RECAP || current === MIXTAPE;
export const isMixtape = () => current === MIXTAPE;
/** One of the four cards. */
export const isCard = () => CARD_IDS.includes(current);

/** For a page that only learns it later (the gift page, if the server's tag is missing). */
export function setOccasion(occasion) {
  current = OCCASIONS.includes(occasion) ? occasion : BIRTHDAY;
  if (current !== BIRTHDAY) document.documentElement.dataset.occasion = current;
  else delete document.documentElement.dataset.occasion;
  return current;
}

export const paths = (occasion = current) => PATHS[occasion] || PATHS[BIRTHDAY];

/**
 * Words that mean a name is two people, a relation, a title or a group ("Maa and Papa", "Mummy Papa",
 * "Priya Didi", "Mehta Sir", "Design Team", "The Sharmas"). Christmas and recap gifts often go to them,
 * and the first word alone would be wrong. Kept identical in server/occasion.js (tests/unit/occasion.test.mjs).
 */
export const WHOLE_NAME_WORDS = new Set(`
  and n aur और एवं
  mr mrs ms miss dr prof sir maam mam madam teacher coach shri smt श्री श्रीमती डॉ सर मैम मैडम
  maa ma mom mum mummy mumma mama papa pa dad daddy appa amma ammi abbu baba parents
  माँ मां मम्मी पापा पिताजी अम्मा अम्मी अब्बू अप्पा बाबा
  dada dadi nana nani grandma grandpa दादा दादी नाना नानी
  bhai bhaiya bhaiyya didi di brother sister भाई भैया दीदी दी
  uncle aunty auntie aunt chacha chachi mami mausi masi bua kaka kaki tau tai
  अंकल आंटी चाचा चाची मामा मामी मौसी बुआ काका काकी ताऊ ताई
  ji जी the your our my dear team family group gang squad class parivar everyone all
  टीम परिवार मेरी मेरे मेरा हमारी हमारे आपकी
`.trim().split(/\s+/));

/** How a Christmas or recap gift, or a card, addresses someone: the first name, or the whole name when it must stay whole. */
export function giftName(name) {
  const s = String(name || '').trim();
  if (current === 'period') return s; // its maker asks what they call each other: "Meri Jaan" is no first name
  const words = s.toLowerCase().replace(/[.'’]/g, '').split(/\s+/);
  return /[&+,/]/.test(s) || words.some((w) => WHOLE_NAME_WORDS.has(w)) ? s : s.split(/\s+/)[0];
}
