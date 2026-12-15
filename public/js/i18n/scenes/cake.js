/**
 * Strings for the cake scene (light the candles, make a wish, blow them out, cut a slice).
 *
 * Placeholders: {name} recipient first name, {n} candles left, {total} candles in all,
 * {i} candle position, {d} the digit on a number candle.
 * Hindi stays gender-neutral: imperatives with आप (…इए / …एँ) and noun phrases; any verb
 * agreement is with nouns such as मोमबत्ती / ख़्वाहिश, never with the person.
 */
export default {
  en: {
    'cake.title': 'First things first 🎂',
    'cake.building': 'Fresh from the oven, just for you…',
    'cake.light': (v) => {
      if (v.total === 1) return 'Tap the candle to light it 🕯️';
      if (v.n === 1) return 'One more! Tap the last candle 🕯️';
      return `Tap the candles to light them (${v.n} left) 🕯️`;
    },
    'cake.allLit': (v) => (v.total === 1
      ? 'It’s lit! Close your eyes… and make a wish 🌠'
      : 'All lit! Close your eyes… and make a wish 🌠'),
    'cake.blow': (v) => (v.total === 1
      ? 'Press & hold the cake to blow out the candle 💨'
      : 'Press & hold the cake to blow out the candles 💨'),
    'cake.blowing': 'Keep blowing… 💨',
    'cake.blowAgain': 'Almost! Hold a little longer 💨',
    'cake.wished': 'Wish locked in 🤞',
    'cake.cut': 'Now tap the cake to cut a slice 🍰',
    'cake.sliced': 'The first slice… pure happiness 💛',
    'cake.happy': 'Happy Birthday, {name}!',
    'cake.happyAnon': 'Happy Birthday to you!',

    'cake.hitIdle': 'Birthday cake',
    'cake.hitLight': 'Birthday cake. Light the next candle',
    'cake.hitBlow': (v) => (v.total === 1
      ? 'Birthday cake. Press and hold to blow out the candle'
      : 'Birthday cake. Press and hold to blow out the candles'),
    'cake.hitCut': 'Birthday cake. Cut the first slice',
    'cake.candle': 'Light candle {i} of {n}',
    'cake.candleDigit': 'Light the number {d} candle ({i} of {n})',
    'cake.candleLit': (v) => (v.d != null ? `The number ${v.d} candle is lit` : `Candle ${v.i} of ${v.n} is lit`),

    'cake.santaTitle': 'Look who’s here 🎅',
    'cake.santa': 'And he’s brought something for you…',
    'cake.santaEmpty': 'Ho ho ho — Merry Christmas! 🦌',
    'cake.santaGifts': 'Tap each gift to open it 🎁',
    'cake.santaDoneTitle': 'Merry Christmas 🎄',
    'cake.santaDone': 'Every gift was for you 💛',
    'cake.santaNext': 'Cut the cake 🍰',
    'cake.santaGiftAria': 'Open gift {n}',
  },
  hi: {
    'cake.title': 'पहले केक, बाकी सब बाद में 🎂',
    'cake.building': 'ओवन से ताज़ा, ख़ास आपके लिए…',
    'cake.light': (v) => {
      if (v.total === 1) return 'मोमबत्ती पर टैप करके उसे जलाइए 🕯️';
      if (v.n === 1) return 'बस एक और! आख़िरी मोमबत्ती पर टैप कीजिए 🕯️';
      return `मोमबत्तियों पर टैप करके उन्हें जलाइए (${v.n} बाकी) 🕯️`;
    },
    'cake.allLit': (v) => (v.total === 1
      ? 'मोमबत्ती जल उठी ✨ अब आँखें बंद करके एक ख़्वाहिश माँगिए 🌠'
      : 'सारी मोमबत्तियाँ जल उठीं ✨ अब आँखें बंद करके एक ख़्वाहिश माँगिए 🌠'),
    'cake.blow': (v) => (v.total === 1
      ? 'मोमबत्ती बुझाने के लिए केक को दबाकर रखिए 💨'
      : 'मोमबत्तियाँ बुझाने के लिए केक को दबाकर रखिए 💨'),
    'cake.blowing': 'फूँकते रहिए… 💨',
    'cake.blowAgain': 'बस थोड़ा और… दबाए रखिए 💨',
    'cake.wished': 'ख़्वाहिश पक्की हो गई 🤞',
    'cake.cut': 'अब केक पर टैप करके पहला टुकड़ा काटिए 🍰',
    'cake.sliced': 'पहला टुकड़ा, ख़ुशियों से भरपूर 💛',
    'cake.happy': 'जन्मदिन मुबारक हो, {name}!',
    'cake.happyAnon': 'आपको जन्मदिन मुबारक हो!',

    'cake.hitIdle': 'जन्मदिन का केक',
    'cake.hitLight': 'जन्मदिन का केक। अगली मोमबत्ती जलाइए',
    'cake.hitBlow': (v) => (v.total === 1
      ? 'जन्मदिन का केक। मोमबत्ती बुझाने के लिए दबाकर रखिए'
      : 'जन्मदिन का केक। मोमबत्तियाँ बुझाने के लिए दबाकर रखिए'),
    'cake.hitCut': 'जन्मदिन का केक। पहला टुकड़ा काटिए',
    'cake.candle': 'मोमबत्ती {i} जलाइए ({n} में से)',
    'cake.candleDigit': 'अंक {d} वाली मोमबत्ती जलाइए ({n} में से {i})',
    'cake.candleLit': (v) => (v.d != null ? `अंक ${v.d} वाली मोमबत्ती जल रही है` : `मोमबत्ती ${v.i} जल रही है (${v.n} में से)`),

    'cake.santaTitle': 'देखिए, कौन आए हैं 🎅',
    'cake.santa': 'और आपके लिए कुछ लाए हैं…',
    'cake.santaEmpty': 'हो हो हो — क्रिसमस मुबारक! 🦌',
    'cake.santaGifts': 'हर तोहफ़े पर टैप करके खोलिए 🎁',
    'cake.santaDoneTitle': 'क्रिसमस मुबारक 🎄',
    'cake.santaDone': 'हर तोहफ़ा आपके लिए था 💛',
    'cake.santaNext': 'अब केक काटिए 🍰',
    'cake.santaGiftAria': 'तोहफ़ा {n} खोलें',
  },
};
