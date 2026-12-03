/**
 * Strings for the "balloons" scene (pop a balloon, reveal a reason). Registered by
 * js/film/scenes/balloons.js at module load.
 *
 * Hindi notes: the recipient is addressed as आप; nothing inflects for the recipient's gender
 * (imperatives with आप, noun phrases; adjectives only agree with nouns such as वजह).
 */
const HI_ORDINALS = ['पहली', 'दूसरी', 'तीसरी', 'चौथी', 'पाँचवीं'];

export default {
  en: {
    'balloons.title': 'Pop the balloons 🎈',
    'balloons.sub': (v) => (v.n === 1
      ? 'One balloon. One reason you’re loved. Pop it 🎈'
      : `${v.n} balloons. Each one holds a reason you’re loved. Pop them all 🎈`),
    'balloons.popAria': 'Pop balloon {n}',
    'balloons.chip': 'Reason No.{n} 💖',
    'balloons.outro': (v) => (v.n === 1 ? 'Every word of it is true 💛' : 'Every one of them is true 💛'),
    'balloons.next': 'Keep going ✨',
  },
  hi: {
    'balloons.title': 'गुब्बारे फोड़िए 🎈',
    'balloons.sub': (v) => (v.n === 1
      ? 'एक गुब्बारा, उसमें छिपी है आपको चाहने की एक वजह। इसे फोड़िए 🎈'
      : `${v.n} गुब्बारे, हर एक में छिपी है आपको चाहने की एक वजह। सारे फोड़ डालिए 🎈`),
    'balloons.popAria': 'गुब्बारा {n} फोड़ें',
    'balloons.chip': (v) => `${HI_ORDINALS[v.n - 1] || `${v.n}वीं`} वजह 💖`,
    'balloons.outro': (v) => (v.n === 1 ? 'इसका एक-एक शब्द सच है 💛' : 'इनमें से हर एक वजह सच्ची है 💛'),
    'balloons.next': 'आगे चलिए ✨',
  },
};
