/**
 * Occasions a gift can be made for: a birthday, Christmas (made at /christmas/make), a yearly
 * recap (made at /yearly-recap/make), or a mixtape recap (made at /mixtape-recap/make).
 *
 * A Christmas gift stores `occasion: 'christmas'` beside its language, and its tree with the rest of
 * its content. A recap stores `occasion: 'recap'` and its moments, song and wishes. A mixtape stores
 * `occasion: 'mixtape'`, who it is for (group), its moments and wishes. A birthday gift stores nothing,
 * like every gift made before Christmas existed, so old links, answers and records are unchanged.
 * The cards (an apology, a series, a period card, a wedding invitation) are occasions too: cards.js.
 * The browser's side of this is public/js/core/occasion.js.
 */
import { cardOf, cardPreview, isCard } from './cards.js';

export const CHRISTMAS = 'christmas';
export const RECAP = 'recap';
export const MIXTAPE = 'mixtape';
/** The three trees a buyer can choose (the film picks the lights that go with each). */
export const TREES = new Set(['classic', 'rose', 'snow']);
/** The Christmas film always has the plum cake; it is stored so the content has the same shape. */
export const CHRISTMAS_CAKE = 'plum';
/** The recap film's record; stored so content still has a cake-shaped field. */
export const RECAP_CAKE = 'vinyl';
export const MIXTAPE_CAKE = 'tape';

export const isChristmas = (gift) => Boolean(gift && gift.occasion === CHRISTMAS);
export const isMixtape = (gift) => Boolean(gift && gift.occasion === MIXTAPE);
/** Either recap: the yearly one or the mixtape. */
export const isRecap = (gift) => Boolean(gift && (gift.occasion === RECAP || gift.occasion === MIXTAPE));

/** { occasion } for Christmas, a recap or a card, {} for a birthday: spread into records and answers. */
export const occasionField = (gift) => {
  if (isChristmas(gift)) return { occasion: CHRISTMAS };
  if (isRecap(gift) || isCard(gift)) return { occasion: gift.occasion };
  return {};
};

const BIRTHDAY_DETAILS = {
  builderPath: '/birthday',
  product: { id: 'birthday-surprise', name: 'Birthday surprise link' },
  invoiceItem: 'Personalised digital birthday surprise',
  emoji: '🎂',
};
const CHRISTMAS_DETAILS = {
  builderPath: '/christmas/make',
  product: { id: 'christmas-surprise', name: 'Christmas surprise link' },
  invoiceItem: 'Personalised digital Christmas surprise',
  emoji: '🎄',
};
const RECAP_DETAILS = {
  builderPath: '/yearly-recap/make',
  product: { id: 'yearly-recap', name: 'Yearly recap link' },
  invoiceItem: 'Personalised digital yearly recap',
  emoji: '💿',
};
const MIXTAPE_DETAILS = {
  builderPath: '/mixtape-recap/make',
  product: { id: 'mixtape-recap', name: 'Mixtape recap link' },
  invoiceItem: 'Personalised digital mixtape recap',
  emoji: '📼',
};
/** What invoices, emails and the ad and analytics events call this gift. */
export const detailsFor = (gift) => {
  if (isChristmas(gift)) return CHRISTMAS_DETAILS;
  if (isMixtape(gift)) return MIXTAPE_DETAILS;
  if (isRecap(gift)) return RECAP_DETAILS;
  return cardOf(gift) || BIRTHDAY_DETAILS;
};

/**
 * Words that mean a name is two people, a relation, a title or a group, so it is never cut to its
 * first word. Kept identical to public/js/core/occasion.js (tests/unit/occasion.test.mjs).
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

/** How to address the recipient in short: the first word, but "Maa and Papa" stays whole on every gift but a birthday one. */
export function shortName(gift) {
  const s = String((gift && gift.content && gift.content.recipient) || '').trim();
  if (gift && gift.occasion === 'period') return s; // its maker asks what they call each other: "Meri Jaan" is no first name
  const words = s.toLowerCase().replace(/[.'’]/g, '').split(/\s+/);
  const whole = (isChristmas(gift) || isRecap(gift) || isCard(gift)) && (/[&+,/]/.test(s) || words.some((w) => WHOLE_NAME_WORDS.has(w)));
  return whole ? s : s.split(/\s+/)[0];
}

/** Title, description and picture of the gift link in chats. `name` is '' unless the owner shows names. */
export function linkPreview(gift, name) {
  if (isCard(gift)) return cardPreview(gift, name);
  const hi = Boolean(gift && gift.lang === 'hi');
  if (isChristmas(gift)) {
    return {
      image: '/img/og-christmas.jpg',
      title: hi
        ? (name ? `${name}, आपके क्रिसमस ट्री को सितारे का इंतज़ार है 🎄` : 'आपके क्रिसमस ट्री को सितारे का इंतज़ार है 🎄')
        : (name ? `${name}, your Christmas tree is missing its star 🎄` : 'Your Christmas tree is missing its star 🎄'),
      desc: hi
        ? 'किसी ने आपके लिए यह पेड़ सजाया है। आराम से, आवाज़ चालू करके खोलिए।'
        : 'Someone made this tree for you. Open it when you have a quiet minute, with sound on.',
    };
  }
  if (isMixtape(gift)) {
    return {
      image: '/img/og-gift.jpg',
      title: hi
        ? (name ? `${name}, आपका साल इस टेप पर है` : 'आपका साल इस टेप पर है')
        : (name ? `${name}, your year is on this tape` : 'Your year is on this tape'),
      desc: hi
        ? 'किसी ने आपका साल एक मिक्सटेप पर रखा है: तस्वीरें, पल और एक चिट्ठी। आराम से, आवाज़ चालू करके खोलिए।'
        : 'Someone put your year on a mixtape: the photos, the moments and a letter. Open it when you have a quiet minute, with sound on.',
    };
  }
  if (isRecap(gift)) {
    return {
      image: '/img/og-gift.jpg',
      title: hi
        ? (name ? `${name}, यह साल आपके लिए घुमाया गया है` : 'यह साल आपके लिए घुमाया गया है')
        : (name ? `${name}, this year was spun just for you` : 'This year was spun just for you'),
      desc: hi
        ? 'किसी ने आपके साल की यादें, गाना और चिट्ठी एक रिकॉर्ड पर रखी है। आराम से, आवाज़ चालू करके खोलिए।'
        : 'Someone put your year on a record: the moments, the song and a letter. Open it when you have a quiet minute, with sound on.',
    };
  }
  return {
    image: '/img/og-gift.jpg',
    title: hi
      ? (name ? `${name} के लिए जन्मदिन का सरप्राइज़ 🎂` : 'आपके लिए जन्मदिन का सरप्राइज़ 🎂')
      : (name ? `A birthday surprise for ${name} 🎂` : 'A birthday surprise for you 🎂'),
    desc: hi
      ? 'किसी ने आपके लिए कुछ ख़ास बनाया है। आराम से, आवाज़ चालू करके खोलिए।'
      : 'Someone made you something special. Open it when you have a quiet minute, with sound on.',
  };
}
