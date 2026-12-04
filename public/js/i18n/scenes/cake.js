/**
 * Strings for the cake scene (classic, in paper): light the candles, the lamp goes off, hold to blow,
 * cut the first slice onto the leaf plate.
 *
 * Placeholders: {name} recipient first name, {n} candles still to light, {total} candles in all,
 * {i} candle position, {d} the digit on a number candle.
 * Hindi stays gender-neutral: imperatives with आप (…इए / …एँ) and noun phrases; any verb
 * agreement is with nouns such as मोमबत्ती / ख़्वाहिश, never with the person.
 * No emoji anywhere (spec §2.7).
 *
 * The 3D cake (scenes3d/cake.js) reuses: cake.happy, cake.happyAnon, cake.hit*, cake.candle,
 * cake.candleDigit, cake.candleLit. Keep those keys.
 */
export default {
  en: {
    'cake.title': 'First things first',
    'cake.lightTitle': (v) => (v.total === 1 ? 'Light the candle' : 'Light the candles'),
    'cake.lightSub': (v) => {
      if (v.n === v.total) return v.total === 1 ? 'Tap the candle to light it' : 'Tap each candle to light it';
      return v.n === 1 ? 'One more' : `${v.n} more to go`;
    },
    'cake.wishEyebrow': 'Close your eyes',
    'cake.wishTitle': 'Make a wish',
    'cake.wishSub': 'Hold anywhere to blow',
    'cake.blowing': 'Keep holding',
    'cake.blowAgain': 'Almost. Hold a little longer',
    'cake.cutTitle': 'Now cut the first slice',
    'cake.cutSub': 'Tap the cake',
    'cake.done': 'The first slice is yours',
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
  },
  hi: {
    'cake.title': 'पहले केक, बाकी सब बाद में',
    'cake.lightTitle': (v) => (v.total === 1 ? 'मोमबत्ती जलाइए' : 'मोमबत्तियाँ जलाइए'),
    'cake.lightSub': (v) => {
      if (v.n === v.total) return v.total === 1 ? 'मोमबत्ती पर टैप करके उसे जलाइए' : 'हर मोमबत्ती पर टैप करके उसे जलाइए';
      return v.n === 1 ? 'बस एक और' : `अभी ${v.n} बाकी`;
    },
    'cake.wishEyebrow': 'आँखें बंद कीजिए',
    'cake.wishTitle': 'दिल से एक ख़्वाहिश माँगिए',
    'cake.wishSub': 'फूँकने के लिए कहीं भी दबाकर रखिए',
    'cake.blowing': 'दबाए रखिए',
    'cake.blowAgain': 'बस थोड़ा और, दबाए रखिए',
    'cake.cutTitle': 'अब पहला टुकड़ा काटिए',
    'cake.cutSub': 'केक पर टैप कीजिए',
    'cake.done': 'पहला टुकड़ा आपका',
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
  },
};
