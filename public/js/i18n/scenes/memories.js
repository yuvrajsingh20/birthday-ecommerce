/**
 * Strings for the "memories" scene, "The flip stand": a desk-calendar stand of kraft card stands up on
 * the box's open east panel, the sender's photos bound to its top with red-and-white thread; each is
 * turned over the top with a swipe. Registered by js/film/scenes/memories.js at module load; the 3D
 * scene (js/film/scenes3d/memories.js) reuses memories.title, memories.next, memories.dotsAria,
 * memories.dotAria and memories.missing.
 *
 * {n} is a photo number (1-based), {total} the number of photos.
 * Hindi notes: the recipient is addressed as आप and nothing inflects for anyone's gender
 * (polite imperatives such as देखिए/पलटिए/चलिए, noun phrases; verbs agree only with फ़ोटो or पल).
 */
export default {
  en: {
    'memories.title': 'A walk down memory lane',
    'memories.sub': (v) => (v.n === 1 ? 'A moment worth keeping' : 'Swipe to turn each photo over'),
    'memories.next': 'Keep going',
    'memories.reelAria': 'Photo memories',
    'memories.reelRole': 'photo stand',
    'memories.slideRole': 'photo',
    'memories.slideAria': (v) => (v.total === 1 ? 'Photo' : `Photo ${v.n} of ${v.total}`),
    'memories.photo': (v) => (v.total === 1 ? 'Photo' : `Photo ${v.n} of ${v.total}. Turn it over for the next one`),
    'memories.dotsAria': 'Choose a photo',
    'memories.dotAria': 'Show photo {n}',
    'memories.missing': 'This photo could not load',
    'memories.art': (v) => (v.total === 1
      ? 'The right wall of the open box has folded down, and a small stand of kraft card, like a desk calendar, has stood up on it. Your photo hangs from its top, tied on with red-and-white thread.'
      : 'The right wall of the open box has folded down, and a small stand of kraft card, like a desk calendar, has stood up on it. Your photos hang from its top, bound with red-and-white thread.'),
  },
  hi: {
    'memories.title': 'यादों की गलियों में एक सैर',
    'memories.sub': (v) => (v.n === 1 ? 'संजोकर रखने लायक एक पल' : 'हर फ़ोटो पलटने के लिए स्वाइप कीजिए'),
    'memories.next': 'आगे चलिए',
    'memories.reelAria': 'यादों की तस्वीरें',
    'memories.reelRole': 'फ़ोटो स्टैंड',
    'memories.slideRole': 'फ़ोटो',
    'memories.slideAria': (v) => (v.total === 1 ? 'फ़ोटो' : `${v.total} में से फ़ोटो ${v.n}`),
    'memories.photo': (v) => (v.total === 1 ? 'फ़ोटो' : `${v.total} में से फ़ोटो ${v.n}। अगली फ़ोटो के लिए इसे पलटिए`),
    'memories.dotsAria': 'फ़ोटो चुनें',
    'memories.dotAria': 'फ़ोटो {n} दिखाएँ',
    'memories.missing': 'यह फ़ोटो लोड नहीं हो पाई',
    'memories.art': (v) => (v.total === 1
      ? 'खुले डिब्बे की दाईं दीवार नीचे आ गई है, और उस पर डेस्क कैलेंडर जैसा, क्राफ़्ट कार्ड का एक छोटा स्टैंड खड़ा हो गया है। उसके ऊपर से आपकी फ़ोटो लटक रही है, लाल-सफ़ेद धागे से बँधी हुई।'
      : 'खुले डिब्बे की दाईं दीवार नीचे आ गई है, और उस पर डेस्क कैलेंडर जैसा, क्राफ़्ट कार्ड का एक छोटा स्टैंड खड़ा हो गया है। उसके ऊपर से आपकी फ़ोटो लटक रही हैं, लाल-सफ़ेद धागे से बँधी हुई।'),
  },
};
