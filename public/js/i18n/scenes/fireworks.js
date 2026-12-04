/**
 * Strings for the "fireworks" scene (classic, in paper): the night panel. The box's west wall folds
 * down and a dark indigo card stands up on it; every tap pricks a burst of pinholes that light comes
 * through, and at the end their first name is pricked into the card. Registered by
 * js/film/scenes/fireworks.js at module load.
 *
 * Placeholders: {name} recipient first name. 'fireworks.headline' is the line shown once the name is
 * pricked: keep {name} in it.
 * Hindi stays gender-neutral: imperatives with आप (टैप कीजिए) and noun phrases; nothing inflects for
 * the recipient's gender. No emoji (spec §2.7).
 */
export default {
  en: {
    'fireworks.eyebrow': 'After dark',
    'fireworks.title': 'Tap the sky',
    'fireworks.sub': 'Every tap pricks a burst of stars into the card',
    'fireworks.skyAria': 'Prick a burst of stars into the night card',
    'fireworks.headline': 'Happy Birthday, {name}!',
    'fireworks.headlineAnon': 'Happy Birthday!',
    'fireworks.next': 'One more thing',
  },
  hi: {
    'fireworks.eyebrow': 'रात हो गई',
    'fireworks.title': 'आसमान पर टैप कीजिए',
    'fireworks.sub': 'हर टैप पर कार्ड में तारों का एक गुच्छा चुभ जाता है',
    'fireworks.skyAria': 'रात के कार्ड में तारों का एक गुच्छा चुभोइए',
    'fireworks.headline': 'जन्मदिन मुबारक हो, {name}!',
    'fireworks.headlineAnon': 'जन्मदिन मुबारक हो!',
    'fireworks.next': 'एक आख़िरी चीज़',
  },
};
