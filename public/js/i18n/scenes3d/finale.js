/**
 * Strings for the 3D scene 9, "Closed, kept" (scene id: finale): everything that happened is in place on
 * the open box, then it folds itself shut, the lid goes back on, four cat stickers are pressed onto it and
 * confetti falls over it.
 *
 * Reused from i18n/scenes/finale.js (same meaning): finale.nameAnon, finale.byAnon, finale.cta ({name}),
 * finale.ctaAnon, finale.ctaHint, finale.replay, finale.replayAria, finale.makeOwn, finale.makeOwnAria.
 * From i18n/addons.js: addon.pet-name.aka ({pet}).
 *
 * Placeholders: {from} the sender's first name; {n} a sticker's number, {total} how many there are.
 * Hindi stays gender-neutral: आप-imperatives (कीजिए) and noun phrases; nothing agrees with a person.
 * No emoji (spec §2.7). The title is set in capitals by CSS for Latin only (Devanagari has no case).
 */
export default {
  en: {
    'finale3d.title': 'Happy Birthday',
    'finale3d.by': 'Made with love, just for you, {from}',
    'finale3d.sticker': 'Cat sticker {n} of {total}. Tap to peel up its corner',
    'finale3d.art': 'The open box folds itself shut, wall by wall, and the lid goes back on. Four cat stickers are pressed onto it, and confetti falls over the box and the table.',
  },
  hi: {
    'finale3d.title': 'जन्मदिन मुबारक',
    'finale3d.by': 'ढेर सारे प्यार से, सिर्फ़ आपके लिए, {from}',
    'finale3d.sticker': 'बिल्ली का स्टिकर, {total} में से {n}। कोना उठाने के लिए टैप कीजिए',
    'finale3d.art': 'खुला डिब्बा दीवार-दर-दीवार अपने-आप बंद हो जाता है, और ढक्कन फिर से लग जाता है। उस पर बिल्लियों के चार स्टिकर चिपकाए जाते हैं, और डिब्बे और मेज़ पर कॉन्फ़ेटी बिखर जाती है।',
  },
};
