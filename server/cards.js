/**
 * The four cards on sale beside the birthday, Christmas and the recaps. Each one is an occasion, like
 * Christmas or a recap (occasion.js): a gift stores `occasion`, and what the buyer wrote in `content.card`.
 *
 *   apology   an apology card           /apology-card/make
 *   series    a two-person series       /wishflix/make   (sold as SERIES_NAME: change the name here and in
 *                                       public/js/core/cards.js, and the page's title in public/series.html)
 *   period    a care card               /period-card/make
 *   wedding   a wedding invitation      /wedding-invitation/make
 *
 * This file is what the rest of the server needs to know about them. What a buyer may send is checked in
 * validate-cards.js. The browser has its own copy of the limits and the places for photos in
 * public/js/core/cards.js; tests/unit/cards.test.mjs keeps the two the same.
 *
 * `open`: a wedding invitation goes to every guest, so it opens without a PIN. The others have one, like
 * every other gift. All of them stay out of search engines and close after a year.
 */
export const SERIES_NAME = 'Wishflix';

/** The longest texts (in characters, as people count them) and how many of each there can be. */
export const CARD_LIMITS = Object.freeze({
  apology: { messages: 3, message: 90, letter: 400 },
  series: { relation: 24, title: 20, tagline: 90, note: 120, reasons: 5, reason: 90, closing: 50, signoff: 60, quiz: 8, question: 80, options: 4, option: 30, answer: 90 },
  period: { opening: 48, prizes: 3, prize: 50, letter: 200 },
  wedding: { line: 90, venue: 60, address: 120, map: 600, dress: 40, events: 6, event: 40, contact: 40 },
});

/** Where each photo is shown (its `slot`), and how many fit there. */
export const CARD_PLACES = Object.freeze({
  apology: { photo: 5 },
  series: { cover: 1, still: 4, r1: 1, r2: 1, r3: 1, r4: 1, r5: 1 },
  period: { photo: 4 },
  wedding: { couple: 1 },
});

/** What a buyer can choose. */
export const APOLOGY_REASONS = Object.freeze(['words', 'fight', 'absent', 'promise', 'forgot', 'other']);
export const SERIES_GROUPS = Object.freeze(['partner', 'family', 'friends']);
export const SERIES_SECRETS = 4;
export const PERIOD_WHO = Object.freeze(['partner', 'friends', 'sync', 'first']);
export const WEDDING_COLOURS = Object.freeze(['maroon', 'pink', 'saffron', 'peacock', 'lotus']);
export const WEDDING_STYLES = Object.freeze(['palace', 'jhoola']);

const names = (gift) => [gift.content.sender, gift.content.recipient].filter(Boolean).join(' & ');

/**
 * builderPath  the maker; shell: its file in public/ (it is served there and as its thank-you page)
 * label        what the owner's admin and the maker's page title call it
 * preview      the gift link in chats: { title, desc } in both languages. `name` is '' unless the owner
 *              shows names. A care card never says what it is about: others may see the chat
 * mail         the buyer's email: what is ready, in both languages. `first` is the recipient's name
 * waiting      of an open card: what a guest reads until the first picture is there
 * early        … and the files that picture needs (preload.js). The film's own come after it: measured, that is quickest
 */
const CARDS = {
  apology: {
    builderPath: '/apology-card/make',
    shell: 'apology.html',
    label: 'Apology card',
    makerTitle: 'Create an apology card',
    pageTitle: 'A card for you',
    product: { id: 'apology-card', name: 'Apology card link' },
    invoiceItem: 'Personalised digital apology card',
    emoji: '🧸',
    preview: (gift, name) => ({
      en: { title: name ? `${name}, someone has something to say to you` : 'Someone has something to say to you', desc: 'They took their time to find the words. Open it when you have a quiet minute, with sound on.' },
      hi: { title: name ? `${name}, किसी को आपसे कुछ कहना है` : 'किसी को आपसे कुछ कहना है', desc: 'उन्होंने शब्द ढूँढने में समय लिया है। आराम से, आवाज़ चालू करके खोलिए।' },
    }),
    mail: (first) => ({
      en: first ? `your apology card for ${first} is ready` : 'your apology card is ready',
      hi: first ? `${first} के लिए आपका माफ़ी कार्ड तैयार है` : 'आपका माफ़ी कार्ड तैयार है',
    }),
  },
  series: {
    builderPath: '/wishflix/make',
    shell: 'series.html',
    label: `${SERIES_NAME} card`,
    makerTitle: `Create a ${SERIES_NAME} card`,
    pageTitle: 'A series about you',
    product: { id: 'series-card', name: `${SERIES_NAME} card link` },
    invoiceItem: `Personalised digital ${SERIES_NAME} card`,
    emoji: '🎬',
    preview: (gift, name) => ({
      en: { title: name ? `${name}, a new series is out and you are the lead` : 'A new series is out, and you are the lead', desc: 'One season, made by someone who knows you well. Best watched with sound on.' },
      hi: { title: name ? `${name}, नई सीरीज़ आ गई है और लीड आप हैं` : 'नई सीरीज़ आ गई है, और लीड आप हैं', desc: 'एक सीज़न, जो किसी ऐसे ने बनाया है जो आपको अच्छे से जानता है। आवाज़ चालू करके देखिए।' },
    }),
    mail: (first) => ({
      en: first ? `your ${SERIES_NAME} card for ${first} is ready` : `your ${SERIES_NAME} card is ready`,
      hi: first ? `${first} के लिए आपका ${SERIES_NAME} कार्ड तैयार है` : `आपका ${SERIES_NAME} कार्ड तैयार है`,
    }),
  },
  period: {
    builderPath: '/period-card/make',
    shell: 'period.html',
    label: 'Period card',
    makerTitle: 'Create a period card',
    pageTitle: 'A little care for you',
    product: { id: 'period-card', name: 'Period card link' },
    invoiceItem: 'Personalised digital care card',
    emoji: '🌷',
    preview: (gift, name) => ({
      en: { title: name ? `${name}, someone packed you a little care` : 'Someone packed you a little care', desc: 'Get comfortable first. Then open it, with sound on.' },
      hi: { title: name ? `${name}, किसी ने आपके लिए थोड़ा सा ख़याल भेजा है` : 'किसी ने आपके लिए थोड़ा सा ख़याल भेजा है', desc: 'पहले आराम से बैठ जाइए। फिर आवाज़ चालू करके खोलिए।' },
    }),
    mail: (first) => ({
      en: first ? `your card for ${first} is ready` : 'your card is ready',
      hi: first ? `${first} के लिए आपका कार्ड तैयार है` : 'आपका कार्ड तैयार है',
    }),
  },
  wedding: {
    builderPath: '/wedding-invitation/make',
    shell: 'wedding.html',
    label: 'Wedding invitation',
    makerTitle: 'Create a wedding invitation',
    pageTitle: 'You are invited',
    open: true,
    product: { id: 'wedding-invitation', name: 'Wedding invitation link' },
    invoiceItem: 'Personalised digital wedding invitation',
    emoji: '💌',
    preview: (gift, name) => ({
      en: { title: name ? `${names(gift)} are getting married` : 'You are invited to a wedding', desc: 'The date, the venue and every celebration are inside. Open it with sound on.' },
      hi: { title: name ? `${names(gift)} की शादी है` : 'आपको शादी का न्योता है', desc: 'तारीख़, जगह और सारे कार्यक्रम अंदर हैं। आवाज़ चालू करके खोलिए।' },
    }),
    mail: () => ({ en: 'your wedding invitation is ready', hi: 'आपका शादी का न्योता तैयार है' }),
    waiting: 'Your invitation is on its way…',
    early: [
      ...['recap/fonts', 'recap/base', 'cards/fonts', 'cards/stage', 'cards/gift', 'cards/wedding/theme', 'cards/wedding/film'].map((name) => `/css/${name}.css`),
      '/js/gift.js', '/js/cards/wedding/gift.js', '/js/cards/wedding/film/index.js',
      ...['pinyon-script-latin', 'cormorant-garamond-latin-italic', 'marcellus-latin', 'cormorant-garamond-latin'].map((name) => `/fonts/${name}.woff2`),
    ],
  },
};

export const CARD_IDS = Object.freeze(Object.keys(CARDS));

/** The card a gift (or an order, or a payload) is, or null for every other occasion. */
export const cardOf = (gift) => (gift && typeof gift.occasion === 'string' && Object.hasOwn(CARDS, gift.occasion) ? CARDS[gift.occasion] : null);
export const isCard = (gift) => Boolean(cardOf(gift));
/** Opens without a PIN for anyone who has the link. */
export const isOpen = (gift) => Boolean(cardOf(gift) && cardOf(gift).open);

/** The card's link in chats, like linkPreview() in occasion.js. */
export function cardPreview(gift, name) {
  const lang = gift.lang === 'hi' ? 'hi' : 'en';
  return { image: `/img/og-${gift.occasion}.jpg`, ...cardOf(gift).preview(gift, name)[lang] };
}

/**
 * The card at an address of ours: { id, card, at } where `at` is 'make' for the maker itself, 'slash' for the
 * maker with a slash at the end, 'short' for its address without /make and 'file' for its file. Else null.
 */
export function cardAt(pathName) {
  for (const id of CARD_IDS) {
    const card = CARDS[id];
    const short = card.builderPath.replace(/\/make$/, '');
    if (pathName === card.builderPath) return { id, card, at: 'make' };
    if (pathName === `${card.builderPath}/`) return { id, card, at: 'slash' };
    if (pathName === short || pathName === `${short}/`) return { id, card, at: 'short' };
    if (pathName === `/${card.shell}`) return { id, card, at: 'file' };
  }
  return null;
}
