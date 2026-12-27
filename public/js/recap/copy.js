/**
 * What the recap maker offers before anything is typed: the three moments and their captions, the
 * sample letters and the wishes. Plain data; everything a buyer types replaces it.
 */
export const YEAR = 2026;
export const NEXT_YEAR = 2027;

/** Never higher than the server's own limits (server/config.js): it has the last word. */
export const LIMITS = Object.freeze({ name: 20, caption: 40, letter: 320, wish: 30, roll: 5 });

/** Each moment starts with its first caption. */
export const MOMENTS = Object.freeze([
  { label: 'Our best date', options: ['Our first date', 'Café, as usual', 'Late-night walk'] },
  { label: 'A first we\'ll never forget', options: ['Our first trip', 'Met the family', 'Our first concert'] },
  { label: 'Our favourite little moment', options: ['Lazy Sunday, just us', 'Late-night chai', 'That inside joke'] },
]);

/** The film marks the last sentence of a letter, so each of these ends on the line that matters. */
export const LETTERS = Object.freeze([
  {
    tone: 'Sweet',
    letters: [
      'You turned ordinary Tuesdays into my favourite days this year. The burnt toast, the wrong turns, the way you hum when you cook. I noticed all of it. Whatever 2027 brings, I want to meet it holding your hand.',
      'I made a list of the good things in 2026, and your name is on every line. You listened when I was hard to listen to, and you stayed. Next year, let me do the same for you.',
    ],
  },
  {
    tone: 'Funny',
    letters: [
      'This year you took my fries, my hoodie and most of the blanket. I have filed no complaints. You laugh at your own jokes before you finish them, and I fall for it every time. Please renew your subscription to me for 2027.',
      'We said 2026 was the year we would wake up early. It became the year we got very good at five more minutes. I would oversleep with nobody else. Same plan for 2027?',
    ],
  },
  {
    tone: 'Warm',
    letters: [
      'Some years just go by. This one stayed with me, because you were in it. You made quiet evenings feel full and hard days feel shorter. Thank you for being the person I come home to.',
      'I keep forgetting to say this out loud, so here it is on paper. You make me braver, calmer and a slightly better cook than I was in January. I can\'t wait for our next year.',
    ],
  },
]);
export const DEFAULT_LETTER = LETTERS[0].letters[0];

export const DEFAULT_WISHES = Object.freeze(['celebrating every tiny victory', 'more blurry selfies', 'more spontaneous adventures']);
export const MORE_WISHES = Object.freeze(['chasing our dreams together', 'more midnight fun', 'more dancing, less thinking']);
