/**
 * Occasions a gift can be made for: a birthday, or Christmas (made at /christmas/make).
 *
 * A Christmas gift stores `occasion: 'christmas'` beside its language, and its tree with the rest of
 * its content. A birthday gift stores nothing, like every gift made before Christmas existed, so old
 * links, answers and records are unchanged. The browser's side of this is public/js/core/occasion.js.
 */
export const CHRISTMAS = 'christmas';
/** The three trees a buyer can choose (the film picks the lights that go with each). */
export const TREES = new Set(['classic', 'rose', 'snow']);
/** The Christmas film always has the plum cake; it is stored so the content has the same shape. */
export const CHRISTMAS_CAKE = 'plum';

export const isChristmas = (gift) => Boolean(gift && gift.occasion === CHRISTMAS);

/** { occasion: 'christmas' } for a Christmas gift, {} for a birthday: spread into records and answers. */
export const occasionField = (gift) => (isChristmas(gift) ? { occasion: CHRISTMAS } : {});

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
/** What invoices, emails and the ad and analytics events call this gift. */
export const detailsFor = (gift) => (isChristmas(gift) ? CHRISTMAS_DETAILS : BIRTHDAY_DETAILS);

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

/** How to address the recipient in short: the first word, but "Maa and Papa" stays whole on a Christmas gift. */
export function shortName(gift) {
  const s = String((gift && gift.content && gift.content.recipient) || '').trim();
  const words = s.toLowerCase().replace(/[.'’]/g, '').split(/\s+/);
  const whole = isChristmas(gift) && (/[&+,/]/.test(s) || words.some((w) => WHOLE_NAME_WORDS.has(w)));
  return whole ? s : s.split(/\s+/)[0];
}

/** Title, description and picture of the gift link in chats. `name` is '' unless the owner shows names. */
export function linkPreview(gift, name) {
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
