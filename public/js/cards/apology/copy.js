/**
 * What the apology card's maker offers, and what it makes of a draft.
 *
 *   REASONS              what happened: { id, label }, in the order of the list
 *   STARTERS             for the letter: [{ tone, texts }]
 *   follow(draft, id)    another reason was tapped: { card, letter }. Our own words move along with it as long as
 *                        nobody has touched them; what the buyer has written, or taken out, stays as it is
 *   putIn(letter, text, draft)   a starter was tapped: the new letter, or null when there is no room left for it
 *   fill, clean, words   see kit/flow.js
 *
 * draft.card is { reason, messages: [three texts, may be empty] }, draft.letter the letter.
 */
import { charLength, clipChars } from '../../core/dom.js';
import { APOLOGY_REASONS, CARD_LIMITS } from '../../core/cards.js';

export const { messages: MESSAGES, message: MESSAGE_MAX, letter: LETTER_MAX } = CARD_LIMITS.apology;

const LABELS = {
  words: 'I said things I shouldn\'t have',
  fight: 'We argued, and it got loud',
  absent: 'I should have been there',
  promise: 'I gave my word and broke it',
  forgot: 'I forgot, and it mattered',
  other: 'Something else',
};
export const REASONS = APOLOGY_REASONS.map((id) => ({ id, label: LABELS[id] }));

/** The first message says what one did, the second what it did to them, the third what comes now. */
const OURS = {
  words: {
    messages: ['I said something cruel, and I said it to win.', 'You went quiet, and I knew exactly why.', 'Next time I\'ll stop before I say it, not after.'],
    letter: 'I\'ve played that sentence back in my head all week. It was unfair, and it wasn\'t even true. You\'ve let me see where it hurts, and that is exactly where I aimed. I\'m sorry. You don\'t have to make this easy for me. I\'d like to earn back the way we used to talk, about nothing, for hours.',
  },
  fight: {
    messages: ['I was busy winning, and I stopped hearing you.', 'You were trying to tell me something, and I kept interrupting.', 'I\'d like to hear it again, from the start. I\'ll keep quiet this time.'],
    letter: 'What I remember most is your face when I raised my voice. I should have sat down. I should have asked what was wrong and waited for the answer. I\'m sorry for the shouting, and for the silence I left you with afterwards. Can we have that conversation again, slower, with tea?',
  },
  absent: {
    messages: ['You needed me there, and I wasn\'t.', 'You handled all of it alone, and you shouldn\'t have had to.', 'From now on, when it matters to you, I\'m in the room.'],
    letter: 'You asked for one thing: that I show up. I didn\'t, and you got through it without me. I can\'t give you that day back, and I won\'t pretend a message makes up for it. I\'m sorry I left you on your own with it. Tell me how it was, all of it, whenever you feel like telling me. I have the whole evening.',
  },
  promise: {
    messages: ['I gave you my word, and I didn\'t keep it.', 'You planned around me, and I let you find out the hard way.', 'I\'ll promise less from now on, and keep all of it.'],
    letter: 'I said I would, and you believed me. That is the part I keep thinking about, that you believed me. I broke it, and then I took too long to say so. I\'m sorry. I\'m not going to hand you another big promise today. I\'d like to start with a small one and keep it, and then the next one.',
  },
  forgot: {
    messages: ['It mattered to you, and I forgot it.', 'You waited for me to remember. You shouldn\'t have had to remind me.', 'It\'s in my calendar now, and so is making it up to you.'],
    letter: 'I forgot, and there is no better word for it. You remember everything about me: my interviews, my bad days, how I take my tea. I owed you the same. I\'m sorry you had to sit there and wait for me to notice. Let me make it up to you, late and done properly. You pick what we do.',
  },
  other: {
    messages: ['I got this wrong, and I know it.', 'You\'ve been carrying this around, and that\'s on me.', 'Tell me what would help, and I\'ll start there.'],
    letter: 'I\'ve written this four times and deleted it three. So here it is, plain. I hurt you, and I\'m sorry. You don\'t owe me an answer today. I\'d just like you to know that I\'ve stopped explaining and started thinking about what it was like for you. When you want to talk, I\'m here, and I\'ll listen first.',
  },
};

export const STARTERS = [
  { tone: 'English', texts: [
    'I was wrong. I\'m not going to dress it up or explain it away. You were hurt, I did that, and I\'m sorry.',
    'I miss us on normal days. The memes at midnight, the fights over the last momo. I\'m sorry I put a crack in that.',
    'You don\'t have to reply. I only wanted you to have this in writing: I\'m sorry, and I mean it.',
    'I\'ve been practising this in the shower for three days. It always ends the same way: I\'m sorry, and I\'d like to make it right.',
  ] },
  { tone: 'Hinglish', texts: [
    'Galti meri thi, poori ki poori. Koi bahana nahi. Sorry, dil se.',
    'Tumse baat nahi hoti toh din adhoora lagta hai. Chai pe milo? Is baar pehle tumhari baat, shuru se end tak.',
    'Yaar tu naraz hai toh kuch bhi theek nahi lagta. Galti meri hai, maan li. Aaja, momos meri taraf se.',
    'Sorry bolna aasaan hai, theek karna mushkil. Mujhe theek karna hai. Jitna time chahiye utna lo, main yahin hoon.',
  ] },
];

export function follow(draft, reason) {
  const { messages } = draft.card;
  const [was, now] = [OURS[draft.card.reason], OURS[reason]];
  const move = (text, old, next) => ((was ? text === old : !text) ? next : text);
  return {
    card: { reason, messages: messages.map((text, i) => move(text, was && was.messages[i], now.messages[i])) },
    letter: move(draft.letter, was && was.letter, now.letter),
  };
}

export function putIn(letter, text, { card }) {
  const texts = STARTERS.flatMap((tone) => tone.texts);
  const so = letter.trim();
  if (!so || so === OURS[card.reason]?.letter || texts.includes(so)) return text; // nothing of the buyer's own is lost
  if (so.includes(text)) return so;
  const both = `${so} ${text}`;
  return charLength(both) <= LETTER_MAX ? both : null;
}

const asText = (value, max) => (typeof value === 'string' ? clipChars(value, max) : '');

export function fill(draft) {
  const card = draft.card || {};
  const texts = Array.isArray(card.messages) ? card.messages : [];
  const known = APOLOGY_REASONS.includes(card.reason);
  return {
    card: {
      reason: known ? card.reason : draft.step > 2 ? 'other' : '', // past step 2 there has to be one
      messages: Array.from({ length: MESSAGES }, (_, i) => asText(texts[i], MESSAGE_MAX)),
    },
    letter: asText(draft.letter, LETTER_MAX),
  };
}

export function clean(draft) {
  return {
    card: { reason: draft.card.reason || 'other', messages: draft.card.messages.map((text) => text.replace(/\s+/g, ' ').trim()).filter(Boolean) }, // one line each, also of a pasted text
    letter: draft.letter.trim(),
  };
}

export const words = (draft) => draft.letter.trim();
