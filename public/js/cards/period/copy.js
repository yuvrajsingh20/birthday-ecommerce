/**
 * What the period card's maker offers for each `who` (core/cards.js PERIOD_WHO), and what the shop needs to know
 * about a draft (kit/flow.js): fill, clean and words. What the film says by itself is in film/texts.js.
 *
 *   WHO                 the four choices of the first step
 *   NAME_HINTS[who]     what the two empty name fields show
 *   offer(who)          { openings: [3], prizes: [6, the first three are in the draft already], notes: [3],
 *                       captions: [4 hints for the empty captions] }
 *   follow(draft, who)  what changes in a draft with another `who`: only the texts that are still ours, untouched
 */
import { CARD_LIMITS, PERIOD_WHO } from '../../core/cards.js';
import { clipChars } from '../../core/dom.js';

export const LIMITS = CARD_LIMITS.period;
export const NAME_MAX = 30;

export const WHO = Object.freeze([
  { id: 'partner', label: 'My partner', small: 'Warm, with a little teasing' },
  { id: 'friends', label: 'Friend or family', small: 'Snacks, calls and no fuss' },
  { id: 'sync', label: 'Both of us', small: 'You\'re on it together' },
  { id: 'first', label: 'Their first one', small: 'Gentle and simple' },
]);

export const NAME_HINTS = Object.freeze({
  partner: ['Meera, or a nickname', 'Kabir, or a nickname'],
  friends: ['Riya, or a nickname', 'Your first name will do'],
  sync: ['Zoya, or a nickname', 'Tara, or a nickname'],
  first: ['Anvi, or a pet name', 'Mum, Dad, Didi, Maasi'],
});

const OURS = Object.freeze({
  partner: {
    openings: ['Cancel everything. I brought snacks.', 'You, sofa. Me, kitchen.', 'Nobody move. This calls for a blanket.'],
    prizes: ['One chocolate run, even at 2 am', 'A foot rub, both feet, no rush', 'The remote is yours till Sunday', 'All the dishes this week', 'My hoodie, for as long as you like', 'Dinner in bed, crumbs allowed'],
    notes: [
      'Stay where you are. I have the snacks, the charger and the good blanket. Nobody needs you to be cheerful today, least of all me. Tell me what hurts, or tell me nothing. I\'m here either way.',
      'I can\'t swap places with you, so here is what I can do: tea, dinner, the dishes, and ten minutes of silence whenever you ask. All you have to do is lie there and be nice to yourself.',
      'If anybody wants you today, they can ask me first. There is soup in the kitchen and a very average back rub waiting. I love you, even when you steal the whole blanket.',
    ],
    captions: ['Goa, in the rain', 'Us, before breakfast', 'The dosa incident', 'Our first sofa'],
  },
  friends: {
    openings: ['I heard. Supplies are on the way.', 'Stay in bed. That is an order.', 'I can\'t fix it. I can bring snacks.'],
    prizes: ['A parcel of snacks at your door', 'A long call about nothing', 'Cancel your plans, blame me', 'One rant, zero advice', 'Your film, and I won\'t say a word', 'Chai at yours, I bring the biscuits'],
    notes: [
      'I know it\'s a bad one today. Leave me on read, cancel our plans, cry at a dog video. I\'m not going anywhere. Say the word and I\'ll come over, or I\'ll just send food.',
      'You always turn up for me with food and bad jokes, so now it\'s my turn. Get under something warm, put your phone down after this, and let today be a small one.',
      'No big speech. I just don\'t like that you\'re hurting and I\'m not there to make the tea. Rest as long as you want. Nobody is counting. I\'ll call you tonight.',
    ],
    captions: ['Hostel, second year', 'The great momo hunt', 'Nobody had a map', 'Your birthday, 2 am'],
  },
  sync: {
    openings: ['Two of us, and nobody is getting up.', 'You too? Great. I mean, terrible.', 'Same week, same snacks, zero plans.'],
    prizes: ['The bigger half of my chocolate', 'You get the hot water bottle', 'We both cancel Saturday', 'A film we both know by heart', 'Ice cream, one tub, two spoons', 'A whole day of answering nobody'],
    notes: [
      'I can\'t get up either, so this is me holding your hand from my own sofa. Same ache, same cravings, same list of people to ignore. Send me every silly video you find.',
      'Of all the things we do together, I could have skipped this one. Still, nobody gets it like you do. Drink your tea, I\'m drinking mine. First one to feel human calls the other.',
      'We had so many plans for this week and we\'re doing none of them. Good. You rest there, I\'ll rest here, and on Sunday we compare snacks.',
    ],
    captions: ['Last good Saturday', 'Two plates each', 'Front row, no voice', 'Same shoes again'],
  },
  first: {
    openings: ['Nothing is wrong. You are doing fine.', 'Something new, and you\'ve got this.', 'Hello, you. I\'m proud of you.'],
    prizes: ['Hot chocolate, made by me', 'You choose dinner tonight', 'A film, a blanket, just us two', 'The softest socks I can find', 'Breakfast in bed on Sunday', 'Any question you like, any time'],
    notes: [
      'It can feel strange at first, and that\'s all right. You can ask me anything, even the question you think is silly. I may not know everything, but we\'ll find out together. Hot chocolate first.',
      'This is an ordinary day with one new thing in it. Go slowly, wear your softest clothes, and come and find me whenever you like. We can talk about it, or just watch something.',
      'You don\'t have to know everything today, and you don\'t have to do anything special. Rest if you want to, play if you want to. I\'m close by, and there are biscuits.',
    ],
    captions: ['You and the big kite', 'The train to Nani', 'Best cake so far', 'You, winning again'],
  },
});

export const offer = (who) => OURS[who] || OURS[PERIOD_WHO[0]];

export function follow(draft, who) {
  const [was, now] = [offer(draft.card.who), offer(who)];
  const swap = (text, ours, theirs) => (ours.includes(text) ? theirs[ours.indexOf(text)] : text);
  const { opening, prizes } = draft.card;
  return {
    card: { ...draft.card, who, opening: swap(opening, was.openings, now.openings), prizes: prizes.map((text) => swap(text, was.prizes, now.prizes)) },
    letter: swap(draft.letter, was.notes, now.notes),
  };
}

/** The whole card, whatever the draft has already. A text the buyer has emptied stays empty. */
export function fill(draft) {
  const card = draft.card || {};
  const who = PERIOD_WHO.includes(card.who) ? card.who : PERIOD_WHO[0];
  const { openings, prizes, notes } = offer(who);
  const own = (text, max, ours) => (typeof text === 'string' ? clipChars(text, max) : ours);
  const had = Array.isArray(card.prizes) ? card.prizes : null;
  return {
    card: {
      who,
      opening: own(card.opening, LIMITS.opening, openings[0]),
      prizes: prizes.slice(0, LIMITS.prizes).map((ours, i) => own(had ? had[i] || '' : null, LIMITS.prize, ours)),
    },
    letter: draft.started ? clipChars(draft.letter, LIMITS.letter) : notes[0],
  };
}

export const clean = ({ card, letter }) => ({
  card: { who: card.who, opening: card.opening.trim(), prizes: card.prizes.map((text) => text.trim()).filter(Boolean) },
  letter: letter.trim(),
});

export const words = ({ card, letter }) => card.opening.trim() || letter.trim();
