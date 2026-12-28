/**
 * Everything the film says that the buyer did not write. Buttons are the recipient's own words, so that a tap is an
 * answer and not a "next". {to} and {from} are the first names.
 */
export const HELLO = {
  title: (to) => `${to}, have you got a minute?`,
  /** The line that writes itself, by what happened (the maker's step 2). */
  about: {
    words: 'I keep going back to what I said.',
    fight: 'I keep going back to that argument.',
    absent: 'I keep going back to the day you needed me.',
    promise: 'I keep going back to what I promised you.',
    forgot: 'I keep going back to what I forgot.',
    other: 'I keep going back to what happened.',
  },
  go: 'I’m listening',
};

/** Over the buyer's messages, in this order. ofTwo: when there are only two, nobody knows which one was left out. */
export const SAY = [
  { title: 'I was wrong.', go: 'Go on' },
  { title: 'You didn’t deserve it.', ofTwo: 'I’m sorry.', go: 'I hear you' },
  { title: 'I want to put it right.', go: 'Is there more?' },
];

export const PHOTOS = {
  title: 'I still keep these.',
  titleOne: 'I still keep this one.',
  hint: 'Take one down to see it closer.',
  hintOne: 'Take it down to see it closer.',
  back: 'Tap to hang it up again',
  go: 'What else?',
};

export const ENVELOPE = { title: 'The rest needed paper.', go: 'Break the seal' };

export const NOTE = { hi: (to) => `Hi ${to},`, all: 'Show the whole letter', go: 'I’ve read it' };

export const ASK = {
  title: 'Can you forgive me?',
  slider: 'How close are we?',
  hint: 'There’s no hurry. Stop wherever you like.',
  yes: 'I forgive you',
  no: 'Not yet',
  /** What the small button says as it steps aside, twice. The third tap is taken for what it is. */
  answers: ['That’s honest. Take a breath first?', 'All right. Tap once more and I’ll give you time.'],
};

export const THANKS = {
  title: (to) => `Thank you, ${to}.`,
  line: 'I’ll take good care of this.',
  tell: (from) => `Tell ${from}`,
  again: 'Read it again',
  /** What the recipient sends back, ready to go as it is. */
  message: (from) => `${from}, I read your card to the end. We’re okay. Call me when you have a minute?`,
};

export const LATER = {
  title: 'That’s all right.',
  line: (from) => `Take all the time you need. ${from} will be there, and this card stays open.`,
  go: 'Back to the question',
};
