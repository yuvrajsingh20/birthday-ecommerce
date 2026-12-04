/**
 * Strings for the paid extras ("add-ons"): their names and lines in the builder rows, the extras UI
 * (heading, "See it", notes, running total), and the film lines that belong to an add-on. The builder
 * and the film both register this bundle.
 *
 * Keys: addon.<id> (name, also the bill line), addon.<id>.desc (the one line in the row),
 *       addon.<id>.see (what the recipient will see, in words: the "See it" note when no 3D preview
 *       is showing), addon.<id>.* (placeholders, samples and film lines), extras.* (the extras UI).
 *
 * Placeholders: {name} recipient's first name (may be empty: the functions then say "their name"),
 * {pet} the pet name, {secret} the lid line, {age} the age (may be empty), {greeting} the line piped
 * on the cake in the GIFT's language ("Happy Birthday Ananya", from addon.cake-name.piped via tIn),
 * {price} {gift} {extras} rupee amounts.
 * Function strings only choose a template from what is (or isn't) filled in; they never paste a value
 * in themselves, so t() fills each placeholder once and never re-reads someone's text as a template.
 * Hindi stays gender-neutral: noun phrases, passives and आप-imperatives (…इए); verbs agree with
 * nouns (फ़ोटो, मोमबत्ती, पंखुड़ियाँ), never with the sender or the recipient. No emoji anywhere.
 */

/**
 * Spec §4.6: letter balloons only for a Latin first name of at most 8 characters; any other first
 * name (Devanagari, other scripts, longer) gets one foil banner. The same rule as foilKind() in
 * box/parts/foil-balloons.js, which builds it, so the words always describe what is made.
 */
const LATIN_CHAR = /^\p{Script=Latin}$/u;
function graphemes(s) {
  try {
    return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment);
  } catch {
    return Array.from(s);
  }
}
const foilBanner = (name) => {
  const g = graphemes(String(name || '').trim().split(/\s+/)[0] || '');
  return g.length > 0 && !(g.length <= 8 && g.every((c) => LATIN_CHAR.test(c)));
};

export default {
  en: {
    /* ---------------------------------------------------------------- extras UI (builder) */
    'extras.title': 'A little extra · optional',
    'extras.price': '+₹{price}',
    'extras.see': 'See it',
    'extras.seeAria': 'See it: {name}',
    'extras.preview': 'Preview, not added',
    'extras.pending': 'Added once you write it',
    'extras.needsPhoto': 'Add a photo first',
    'extras.photoRemoved': 'Their photo on the lid was removed: there’s no photo now.',
    'extras.total': 'Gift ₹{gift} · extras ₹{extras}',
    // the server refused to charge a total the page didn't show (409 price_changed, routes.js)
    'extras.priceChanged': 'A price changed while this page was open. Check the new total, then pay.',

    /* ---------------------------------------------------------------- step 1 */
    'addon.gold-foil-name': 'Their name in gold foil',
    'addon.gold-foil-name.desc': 'Their name on the lid label in gold foil. It’s the first thing they see, right on the lock screen.',
    'addon.gold-foil-name.see': (v) => (v.name
      ? 'On the lock screen, before the PIN: {name} on the lid label, in gold foil.'
      : 'On the lock screen, before the PIN: their name on the lid label, in gold foil.'),

    'addon.pet-name': 'Their pet name',
    'addon.pet-name.desc': 'The name only family uses, like Chinu or Golu. It’s stamped under their name.',
    'addon.pet-name.see': 'After the PIN, a rubber stamp prints “aka {pet}” under their name, and your letter opens with “Dear {pet},”.',
    'addon.pet-name.field': 'Their pet name',
    'addon.pet-name.ph': 'e.g. Chinu',
    'addon.pet-name.sample': 'Chinu',
    'addon.pet-name.aka': 'aka {pet}',
    'addon.pet-name.dear': 'Dear {pet},',

    /* ---------------------------------------------------------------- step 2 */
    'addon.cake-name': 'Their name on the cake',
    'addon.cake-name.desc': (v) => `${cakeQuote(v, 'en')} piped on top, like the bakery does. The first slice cuts through a letter.`,
    'addon.cake-name.see': (v) => `Their cake has ${cakeQuote(v, 'en')} piped on top, and the first slice they cut carries half a letter.`,
    'addon.cake-name.piped': 'Happy Birthday {name}',

    'addon.trick-candle': 'A trick candle',
    'addon.trick-candle.desc': 'One candle lights itself again after they blow. They’ll laugh, and blow again.',
    'addon.trick-candle.see': 'They blow the candles out, one lights itself again, and the screen says “Ha! Once more.”',
    'addon.trick-candle.again': 'Ha! Once more.',

    /* ---------------------------------------------------------------- step 3 */
    'addon.foil-balloons': 'Foil balloons: name and age',
    'addon.foil-balloons.desc': (v) => (foilBanner(v.name)
      ? 'A silver foil banner with their first name and gold numbers for their age, tied to the box.'
      : 'Silver letter balloons of their first name and gold numbers for their age, tied to the box.'),
    'addon.foil-balloons.see': (v) => {
      if (!v.name) {
        return v.age
          ? 'When the balloon wall opens, their first name in silver foil and a gold {age} rise beside the box, tied to it.'
          : 'When the balloon wall opens, their first name in silver foil rises beside the box, tied to it.';
      }
      if (foilBanner(v.name)) {
        return v.age
          ? 'When the balloon wall opens, a silver foil banner with {name} and a gold {age} rise beside the box, tied to it.'
          : 'When the balloon wall opens, a silver foil banner with {name} rises beside the box, tied to it.';
      }
      return v.age
        ? 'When the balloon wall opens, silver letters of {name} and a gold {age} rise beside the box, tied to it.'
        : 'When the balloon wall opens, silver letters of {name} rise beside the box, tied to it.';
    },

    /* ---------------------------------------------------------------- step 4 */
    'addon.lid-photo': 'Their photo on the lid',
    'addon.lid-photo.desc': 'Your first photo in a window on the lid, under butter paper. It’s uncovered when they pull the thread.',
    'addon.lid-photo.see': 'Your first photo waits in the lid window under butter paper, and shows as they pull the thread.',

    /* ---------------------------------------------------------------- step 5 */
    'addon.rose-petals': 'Rose petals in the letter',
    'addon.rose-petals.desc': 'A few dried rose petals fall out when they open your letter.',
    'addon.rose-petals.see': 'As they open your letter, a few dried rose petals slip out and fall onto the box.',

    'addon.lid-secret': 'A secret under the lid',
    'addon.lid-secret.desc': 'One line written inside the lid, only for them. They find it when the lid comes off.',
    'addon.lid-secret.see': 'When the lid comes off, they find your line inside it: “{secret}”',
    'addon.lid-secret.field': 'Your line inside the lid',
    'addon.lid-secret.ph': 'e.g. I still owe you that coffee',
    'addon.lid-secret.sample': 'I still owe you that coffee',
    'addon.lid-secret.aria': 'A note inside the lid',
  },

  hi: {
    'extras.title': 'थोड़ा और · अगर चाहें',
    'extras.price': '+₹{price}',
    'extras.see': 'झलक देखिए',
    'extras.seeAria': 'झलक देखिए: {name}',
    'extras.preview': 'सिर्फ़ झलक, जोड़ा नहीं गया',
    'extras.pending': 'लिखने पर ही जुड़ेगा',
    'extras.needsPhoto': 'पहले एक फ़ोटो जोड़िए',
    'extras.photoRemoved': 'ढक्कन वाली फ़ोटो हटा दी गई: अब कोई फ़ोटो नहीं है।',
    'extras.total': 'तोहफ़ा ₹{gift} · एक्स्ट्रा ₹{extras}',
    'extras.priceChanged': 'पेज खुला रहते हुए एक क़ीमत बदल गई। नया कुल देख लीजिए, फिर भुगतान कीजिए।',

    'addon.gold-foil-name': 'गोल्ड फ़ॉइल में उनका नाम',
    'addon.gold-foil-name.desc': 'ढक्कन के लेबल पर उनका नाम गोल्ड फ़ॉइल में। लॉक स्क्रीन पर सबसे पहले यही दिखेगा।',
    'addon.gold-foil-name.see': (v) => (v.name
      ? 'लॉक स्क्रीन पर, PIN से पहले ही: ढक्कन के लेबल पर {name}, गोल्ड फ़ॉइल में।'
      : 'लॉक स्क्रीन पर, PIN से पहले ही: ढक्कन के लेबल पर उनका नाम, गोल्ड फ़ॉइल में।'),

    'addon.pet-name': 'घर का नाम',
    'addon.pet-name.desc': 'वो नाम जिससे सिर्फ़ घरवाले बुलाते हैं, जैसे चिनू या गोलू। उनके नाम के नीचे इसकी मोहर लगेगी।',
    'addon.pet-name.see': 'PIN के बाद उनके नाम के नीचे “उर्फ़ {pet}” की मोहर लगेगी, और आपकी चिट्ठी “प्रिय {pet},” से शुरू होगी।',
    'addon.pet-name.field': 'घर का नाम',
    'addon.pet-name.ph': 'जैसे चिनू',
    'addon.pet-name.sample': 'चिनू',
    'addon.pet-name.aka': 'उर्फ़ {pet}',
    'addon.pet-name.dear': 'प्रिय {pet},',

    'addon.cake-name': 'केक पर उनका नाम',
    'addon.cake-name.desc': (v) => `बेकरी की तरह केक के ऊपर क्रीम से ${cakeQuote(v, 'hi')}। पहला टुकड़ा किसी अक्षर के बीच से कटेगा।`,
    'addon.cake-name.see': (v) => `केक के ऊपर क्रीम से ${cakeQuote(v, 'hi')} लिखा होगा, और पहले टुकड़े के साथ आधा अक्षर भी कटकर आएगा।`,
    'addon.cake-name.piped': 'जन्मदिन मुबारक {name}',

    'addon.trick-candle': 'शरारती मोमबत्ती',
    'addon.trick-candle.desc': 'फूँकने के बाद एक मोमबत्ती फिर जल उठेगी। हँसी आएगी, और फिर से फूँकना पड़ेगा।',
    'addon.trick-candle.see': 'मोमबत्तियाँ बुझते ही एक मोमबत्ती फिर जल उठेगी, और स्क्रीन पर लिखा आएगा “हा! एक बार और।”',
    'addon.trick-candle.again': 'हा! एक बार और।',

    'addon.foil-balloons': 'नाम और उम्र वाले फ़ॉइल गुब्बारे',
    'addon.foil-balloons.desc': (v) => (foilBanner(v.name)
      ? 'उनके पहले नाम वाला चाँदी जैसा फ़ॉइल बैनर और उम्र के सुनहरे अंक, डिब्बे से बँधे हुए।'
      : 'पहले नाम के चाँदी जैसे अक्षर और उम्र के सुनहरे अंक, डिब्बे से बँधे हुए।'),
    'addon.foil-balloons.see': (v) => {
      if (!v.name) {
        return v.age
          ? 'गुब्बारों वाली दीवार खुलते ही डिब्बे के पास चाँदी जैसे फ़ॉइल में उनका पहला नाम और सुनहरा {age} उठेंगे, डिब्बे से बँधे हुए।'
          : 'गुब्बारों वाली दीवार खुलते ही डिब्बे के पास चाँदी जैसे फ़ॉइल में उनका पहला नाम उठेगा, डिब्बे से बँधा हुआ।';
      }
      if (foilBanner(v.name)) {
        return v.age
          ? 'गुब्बारों वाली दीवार खुलते ही डिब्बे के पास {name} वाला चाँदी जैसा फ़ॉइल बैनर और सुनहरा {age} उठेंगे, डिब्बे से बँधे हुए।'
          : 'गुब्बारों वाली दीवार खुलते ही डिब्बे के पास {name} वाला चाँदी जैसा फ़ॉइल बैनर उठेगा, डिब्बे से बँधा हुआ।';
      }
      return v.age
        ? 'गुब्बारों वाली दीवार खुलते ही डिब्बे के पास {name} के चाँदी जैसे अक्षर और सुनहरा {age} उठेंगे, डिब्बे से बँधे हुए।'
        : 'गुब्बारों वाली दीवार खुलते ही डिब्बे के पास {name} के चाँदी जैसे अक्षर उठेंगे, डिब्बे से बँधे हुए।';
    },

    'addon.lid-photo': 'ढक्कन पर फ़ोटो',
    'addon.lid-photo.desc': 'आपकी पहली फ़ोटो ढक्कन की खिड़की में, बटर पेपर के नीचे। धागा खींचते ही दिखेगी।',
    'addon.lid-photo.see': 'आपकी पहली फ़ोटो ढक्कन की खिड़की में बटर पेपर के नीचे रहेगी, और धागा खींचते ही दिखेगी।',

    'addon.rose-petals': 'चिट्ठी में गुलाब की पंखुड़ियाँ',
    'addon.rose-petals.desc': 'चिट्ठी खोलते ही सूखे गुलाब की कुछ पंखुड़ियाँ गिरेंगी।',
    'addon.rose-petals.see': 'आपकी चिट्ठी खुलते ही सूखे गुलाब की कुछ पंखुड़ियाँ निकलकर डिब्बे पर गिरेंगी।',

    'addon.lid-secret': 'ढक्कन के अंदर एक राज़',
    'addon.lid-secret.desc': 'ढक्कन के अंदर लिखी एक लाइन, सिर्फ़ उनके लिए। ढक्कन खुलते ही मिलेगी।',
    'addon.lid-secret.see': 'ढक्कन खुलते ही उसके अंदर आपकी लाइन मिलेगी: “{secret}”',
    'addon.lid-secret.field': 'ढक्कन के अंदर की लाइन',
    'addon.lid-secret.ph': 'जैसे, वो कॉफ़ी अब भी उधार है',
    'addon.lid-secret.sample': 'वो कॉफ़ी अब भी उधार है',
    'addon.lid-secret.aria': 'ढक्कन के अंदर लिखी बात',
  },
};

/**
 * The quoted cake line as a template: {greeting} when the caller passes the gift-language line,
 * else this language's own words. Without a name it says "and their name" after the greeting.
 */
function cakeQuote(v, lang) {
  const own = lang === 'hi' ? 'जन्मदिन मुबारक' : 'Happy Birthday';
  if (v.name) return v.greeting ? '“{greeting}”' : `“${own} {name}”`;
  const quote = v.greeting ? '“{greeting}”' : `“${own}”`;
  return lang === 'hi' ? `${quote} और उनका नाम` : `${quote} and their name`;
}
