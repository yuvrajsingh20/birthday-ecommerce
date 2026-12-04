/**
 * Strings for the 3D scene 3, the cake in the box (scene id: cake): light the candles, the lamp goes
 * off, hold to blow, cut the first slice onto the leaf plate.
 *
 * Reused from i18n/scenes/cake.js (same meaning, no emoji): cake.happy / cake.happyAnon (the name line),
 * cake.candle / cake.candleDigit / cake.candleLit (candle buttons), cake.hitLight / cake.hitBlow /
 * cake.hitCut / cake.hitIdle (the cake button). From i18n/box.js: box.happy (the piped line, in the
 * gift's language, when there's no name). From i18n/addons.js: addon.trick-candle.again (the trick
 * candle's line) and addon.cake-name.piped (the piped line, in the gift's language).
 *
 * Placeholders: {n} candles still to light, {total} candles in all.
 * Hindi stays gender-neutral: आप-imperatives (जलाइए, रखिए, काटिए) and noun phrases.
 */
export default {
  en: {
    'cake3d.light': (v) => (v.total === 1 ? 'Light the candle' : 'Light the candles'),
    'cake3d.lightSub': (v) => {
      if (v.n === v.total) return v.total === 1 ? 'Tap the candle to light it' : 'Tap each candle to light it';
      return v.n === 1 ? 'One more' : `${v.n} more to go`;
    },
    'cake3d.wish': 'Make a wish',
    'cake3d.wishSub': 'Hold anywhere to blow',
    'cake3d.blowing': 'Keep holding',
    'cake3d.blowAgain': 'Almost. Hold a little longer',
    'cake3d.cut': 'Now cut the first slice',
    'cake3d.cutSub': 'Tap the cake',
    'cake3d.done': 'The first slice is yours',
    'cake3d.art': 'A small paper cake sits inside the open box, its candles on top, with a plate of dried leaves waiting beside it.',
  },
  hi: {
    'cake3d.light': (v) => (v.total === 1 ? 'मोमबत्ती जलाइए' : 'मोमबत्तियाँ जलाइए'),
    'cake3d.lightSub': (v) => {
      if (v.n === v.total) return v.total === 1 ? 'मोमबत्ती पर टैप करके उसे जलाइए' : 'हर मोमबत्ती पर टैप करके उसे जलाइए';
      return v.n === 1 ? 'बस एक और' : `अभी ${v.n} बाकी`;
    },
    'cake3d.wish': 'दिल से एक ख़्वाहिश माँगिए',
    'cake3d.wishSub': 'फूँकने के लिए कहीं भी दबाकर रखिए',
    'cake3d.blowing': 'दबाए रखिए',
    'cake3d.blowAgain': 'बस थोड़ा और, दबाए रखिए',
    'cake3d.cut': 'अब पहला टुकड़ा काटिए',
    'cake3d.cutSub': 'केक पर टैप कीजिए',
    'cake3d.done': 'पहला टुकड़ा आपका',
    'cake3d.art': 'खुले डिब्बे के अंदर काग़ज़ का एक छोटा केक रखा है, ऊपर मोमबत्तियाँ, और पास में सूखे पत्तों की एक पत्तल।',
  },
};
