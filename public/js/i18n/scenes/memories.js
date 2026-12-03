/**
 * Strings for the "memories" scene (polaroids hung on a string of fairy lights). Registered by
 * js/film/scenes/memories.js at module load.
 *
 * {n} is a photo number (1-based), {total} the number of photos.
 * Hindi notes: the recipient is addressed as आप and nothing inflects for anyone's gender
 * (polite imperatives such as देखिए/चलिए, noun phrases; verbs agree only with फ़ोटो or पल).
 */
export default {
  en: {
    'memories.title': 'A walk down memory lane',
    'memories.sub': (v) => (v.n === 1 ? 'a moment worth keeping 📸' : 'swipe through 📸'),
    'memories.next': 'Keep going ✨',
    'memories.reelAria': 'Photo memories',
    'memories.reelRole': 'photo carousel',
    'memories.slideRole': 'photo',
    'memories.slideAria': (v) => (v.total === 1 ? 'Photo' : `Photo ${v.n} of ${v.total}`),
    'memories.dotsAria': 'Choose a photo',
    'memories.dotAria': 'Show photo {n}',
    'memories.missing': 'This photo could not load',
  },
  hi: {
    'memories.title': 'यादों की गलियों में एक सैर',
    'memories.sub': (v) => (v.n === 1 ? 'संजोकर रखने लायक एक पल 📸' : 'स्वाइप करके देखिए 📸'),
    'memories.next': 'आगे चलिए ✨',
    'memories.reelAria': 'यादों की तस्वीरें',
    'memories.reelRole': 'फ़ोटो गैलरी',
    'memories.slideRole': 'फ़ोटो',
    'memories.slideAria': (v) => (v.total === 1 ? 'फ़ोटो' : `${v.total} में से फ़ोटो ${v.n}`),
    'memories.dotsAria': 'फ़ोटो चुनें',
    'memories.dotAria': 'फ़ोटो {n} दिखाएँ',
    'memories.missing': 'यह फ़ोटो लोड नहीं हो पाई',
  },
};
