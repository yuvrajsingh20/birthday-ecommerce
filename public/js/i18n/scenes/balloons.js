/**
 * Strings for the "balloons" scene (classic, in paper): the back wall of the box folds down, paper
 * balloons stand up on folded kraft springs, and each one popped drops a folded slip with a reason.
 * Registered by js/film/scenes/balloons.js at module load.
 *
 * Placeholders: {n} the reason's number (in the order they were found) or the number of balloons.
 * Hindi notes: the recipient is addressed as आप; nothing inflects for the recipient's gender
 * (imperatives with आप, noun phrases; adjectives only agree with nouns such as वजह / बात).
 * No emoji anywhere (spec §2.7).
 *
 * The 3D balloons scene (scenes3d/balloons.js) reuses balloons.title, balloons.popAria and
 * balloons.next. Keep those keys.
 */
export default {
  en: {
    'balloons.title': 'Pop the balloons',
    'balloons.sub': (v) => (v.n === 1 ? 'It has a reason folded inside' : 'Each one has a reason folded inside'),
    'balloons.popAria': 'Pop balloon {n}',
    'balloons.label': 'Reason no. {n}',
    'balloons.list': 'Reasons',
    'balloons.outro': (v) => (v.n === 1 ? 'Every word of it is true' : 'Every one of them is true'),
    'balloons.next': 'Keep going',
  },
  hi: {
    'balloons.title': 'गुब्बारे फोड़िए',
    'balloons.sub': (v) => (v.n === 1 ? 'इसमें एक वजह मुड़ी रखी है' : 'हर गुब्बारे में एक वजह मुड़ी रखी है'),
    'balloons.popAria': 'गुब्बारा {n} फोड़ें',
    'balloons.label': 'वजह नं. {n}',
    'balloons.list': 'वजहें',
    'balloons.outro': (v) => (v.n === 1 ? 'इसका एक-एक शब्द सच है' : 'हर एक बात सच है'),
    'balloons.next': 'आगे चलिए',
  },
};
