/**
 * Strings for the "fireworks" scene (tap the night sky to launch fireworks, then a grand finale
 * and a glowing birthday headline). Registered by js/film/scenes/fireworks.js at module load.
 *
 * Placeholders: {name} recipient first name. 'fireworks.headline' is split around {name} by the
 * scene so the name can sit on its own line: keep {name} in it, with the greeting before it.
 *
 * Hindi stays gender-neutral: imperatives with आप (कर दीजिए, टैप करें, छोड़ें) and noun
 * phrases; nothing inflects for the recipient's gender.
 */
export default {
  en: {
    'fireworks.title': 'Light up the sky ✨',
    'fireworks.sub': 'tap anywhere for fireworks',
    'fireworks.skyAria': 'Launch a firework into the sky',
    'fireworks.headline': 'Happy Birthday, {name}!',
    'fireworks.headlineAnon': 'Happy Birthday!',
    'fireworks.next': 'One more thing 🎁',
  },
  hi: {
    'fireworks.title': 'आसमान रोशन कर दीजिए ✨',
    'fireworks.sub': 'आतिशबाज़ी के लिए कहीं भी टैप करें',
    'fireworks.skyAria': 'आसमान में आतिशबाज़ी छोड़ें',
    'fireworks.headline': 'जन्मदिन मुबारक हो, {name}!',
    'fireworks.headlineAnon': 'जन्मदिन मुबारक हो!',
    'fireworks.next': 'बस एक चीज़ और 🎁',
  },
};
