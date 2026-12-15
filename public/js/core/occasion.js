/**
 * The occasion a page is about: 'birthday' (every page unless told otherwise) or 'christmas'.
 *
 * The Christmas surprise is the same product with its own film and wording: one builder, one
 * checkout and one gift page serve both. What differs hangs off this one value:
 *   - wording: core/i18n.js uses "<key>@christmas" wherever that string exists (i18n/christmas.js);
 *   - the saved draft and order: core/store.js keeps them under separate names, so a birthday gift
 *     and a Christmas gift can be in progress in the same browser;
 *   - addresses: paths() below;
 *   - the server stores it on the gift (server/occasion.js). A gift without one is a birthday gift.
 *
 * It is known before anything is drawn: from the address of our own pages, or on the recipient's
 * page (/g/<id>) from a <meta name="occasion"> the server adds to Christmas gifts.
 */
export const BIRTHDAY = 'birthday';
export const CHRISTMAS = 'christmas';

/** The three trees a Christmas gift can have, and the lights each one comes with. */
export const TREES = Object.freeze(['classic', 'rose', 'snow']);
export const TREE_LIGHTS = Object.freeze({ classic: 'warm', rose: 'multi', snow: 'berry' });

/** home: the page to send people to. create: the builder. thanks: after paying (Meta's conversion URL). */
const PATHS = {
  [BIRTHDAY]: { home: '/birthday', create: '/birthday', thanks: '/thank-you' },
  [CHRISTMAS]: { home: '/christmas', create: '/christmas/make', thanks: '/thank-you?occasion=christmas' },
};

function fromPage() {
  try {
    const p = location.pathname.replace(/\/+$/, '');
    if (p === '/christmas' || p.startsWith('/christmas/')) return CHRISTMAS;
    if (p === '/thank-you' && new URLSearchParams(location.search).get('occasion') === CHRISTMAS) return CHRISTMAS;
    const meta = document.querySelector('meta[name="occasion"]');
    if (meta && meta.content === CHRISTMAS) return CHRISTMAS;
  } catch { /* no page (tests): the default */ }
  return BIRTHDAY;
}

let current = fromPage();
// Christmas colours hang off <html data-occasion="christmas"> (builder.css, film.css).
if (current === CHRISTMAS && typeof document !== 'undefined') document.documentElement.dataset.occasion = CHRISTMAS;

export const getOccasion = () => current;
export const isChristmas = () => current === CHRISTMAS;

/** For a page that only learns it later (the gift page, if the server's tag is missing). */
export function setOccasion(occasion) {
  current = occasion === CHRISTMAS ? CHRISTMAS : BIRTHDAY;
  if (current === CHRISTMAS) document.documentElement.dataset.occasion = CHRISTMAS;
  else delete document.documentElement.dataset.occasion;
  return current;
}

export const paths = (occasion = current) => PATHS[occasion] || PATHS[BIRTHDAY];

/**
 * Words that mean a name is two people, a relation, a title or a group ("Maa and Papa", "Mummy Papa",
 * "Priya Didi", "Mehta Sir", "Design Team", "The Sharmas"). Christmas gifts often go to them, and the
 * first word alone would be wrong. Kept identical in server/occasion.js (tests/unit/occasion.test.mjs).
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

/** How a Christmas gift addresses someone: the first name, or the whole name when it must stay whole. */
export function giftName(name) {
  const s = String(name || '').trim();
  const words = s.toLowerCase().replace(/[.'’]/g, '').split(/\s+/);
  return /[&+,/]/.test(s) || words.some((w) => WHOLE_NAME_WORDS.has(w)) ? s : s.split(/\s+/)[0];
}
