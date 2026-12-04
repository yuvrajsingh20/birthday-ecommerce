/**
 * Strings for the 3D scene 5, "The flip stand" (scene id: memories): a desk-calendar stand of kraft card
 * rises from the box's inner east wall with the sender's photos bound to its top; each is turned over
 * the top with a swipe.
 *
 * Reused from i18n/scenes/memories.js (same meaning): memories.title (the caption), memories.next (the
 * Continue button), memories.dotsAria / memories.dotAria (the position dots), memories.missing (a photo
 * that could not load, added to the photo button's label).
 *
 * Placeholders: {n} the photo's number (1-based) or the number of photos, {total} the number of photos.
 * Hindi stays gender-neutral: आप-imperatives (कीजिए, पलटिए) and noun phrases; verbs agree with फ़ोटो.
 */
export default {
  en: {
    'memories3d.sub': (v) => (v.n === 1 ? 'A moment worth keeping' : 'Swipe to turn each photo over'),
    'memories3d.photo': (v) => (v.total === 1 ? 'Photo' : `Photo ${v.n} of ${v.total}. Turn it over for the next one`),
    'memories3d.art': 'A small stand of kraft card, like a desk calendar, has risen from the right wall of the open box. Your photos hang from its top, bound with red-and-white thread.',
  },
  hi: {
    'memories3d.sub': (v) => (v.n === 1 ? 'संजोकर रखने लायक एक पल' : 'हर फ़ोटो पलटने के लिए स्वाइप कीजिए'),
    'memories3d.photo': (v) => (v.total === 1 ? 'फ़ोटो' : `${v.total} में से फ़ोटो ${v.n}। अगली फ़ोटो के लिए इसे पलटिए`),
    'memories3d.art': 'खुले डिब्बे की दाईं दीवार से डेस्क कैलेंडर जैसा, क्राफ़्ट कार्ड का एक छोटा स्टैंड उठ खड़ा हुआ है। उसके ऊपर से आपकी फ़ोटो लटक रही हैं, लाल-सफ़ेद धागे से बँधी हुई।',
  },
};
