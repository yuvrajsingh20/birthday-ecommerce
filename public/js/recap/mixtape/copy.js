/**
 * What the mixtape maker offers before anything is typed: whom it is for, the three moments and their
 * captions, the sample letters and the list for next year. Plain data; everything a buyer types replaces it.
 */
export const YEAR = 2026;
export const NEXT_YEAR = 2027;

/** Never higher than the server's own limits (server/config.js): it has the last word. */
export const LIMITS = Object.freeze({ name: 30, caption: 120, letter: 320, track: 32, item: 48, roll: 12 });

/** What an empty caption shows, by the photo's place in the list. */
export const TRACK_HINTS = Object.freeze(['A good day', 'That trip', 'Birthday', 'Long talks', 'On the road', 'Rainy evening', 'Movie night', 'Sunday', 'Festival at home', 'New Year\'s eve', 'Late-night drive', 'December']);

/**
 * Whom it is for. relations: an extra hint for the maker only, it is never sent. hint: what the empty
 * name field shows, and per relation where another word helps. Of items, the first three are the list a
 * new tape starts with.
 */
export const GROUPS = Object.freeze([
  {
    id: 'partner',
    sign: '💞',
    label: 'Partner',
    relations: ['Girlfriend', 'Boyfriend', 'Wife', 'Husband'],
    hint: 'e.g. their name or nickname',
    hints: { Girlfriend: 'e.g. her name or nickname', Boyfriend: 'e.g. his name or nickname', Wife: 'e.g. her name or nickname', Husband: 'e.g. his name or nickname' },
    moments: [
      { label: 'Our best date', options: ['First date', 'Café', 'Night walk'] },
      { label: 'A first for us', options: ['First trip', 'Met family', 'Concert'] },
      { label: 'A little moment', options: ['Sundays', 'Late chai', 'Inside joke'] },
    ],
    listFor: 'Three things for next year.',
    items: ['A trip somewhere new', 'Learn something together', 'More slow Sundays', 'Cook a proper dinner', 'A day with no phones', 'Watch a sunrise'],
    letters: {
      Sweet: [
        '{name}, if this year were a song, you\'d be the part I keep rewinding. The long walks, the silly fights, the way you say goodnight twice. I\'d play all of it again from the start. Thank you for being my 2026. Come with me into the next one.',
        'Most of what I loved about 2026 was ordinary. Your voice note at lunch, your head on my shoulder on the way home, the last bite you pretend you don\'t want. Keep all of it coming, {name}. I\'m nowhere near done with us.',
      ],
      Funny: [
        '{name}, the results for 2026 are in. Arguments won by you: all of them. Blankets stolen: every night. Times you said "almost ready" and meant it: zero. Overall, I\'d like to book another year, please. Same team, more snacks.',
        'This year I learned that you can\'t pick a restaurant, can\'t end a phone call and can\'t share dessert. I also learned that I\'m no good without you. Very annoying. Let\'s see what you teach me in 2027.',
      ],
      Warm: [
        'There were heavy days in 2026, and you never let me carry them alone. You sat with me, you made tea, you didn\'t need me to explain. I hope I was that for you too. I love you, {name}. Next year, and the one after.',
        '{name}, some people make a house feel lived in. You do that to a whole year. When I look at these photos I remember how it felt, not only what we did. There is so much more I want to do with you.',
      ],
    },
  },
  {
    id: 'family',
    sign: '👪',
    label: 'Family',
    relations: ['Mother', 'Father', 'Sister', 'Brother', 'Daughter', 'Son'],
    hint: 'e.g. Mum, Dad, Didi, a name…',
    hints: { Mother: 'e.g. Mum, Mom, Maa', Father: 'e.g. Dad, Papa', Sister: 'e.g. her name, Didi', Brother: 'e.g. his name, Bhaiya', Daughter: 'e.g. her name or nickname', Son: 'e.g. his name or nickname' },
    moments: [
      { label: 'Our best day', options: ['Family trip', 'Day out', 'Festivals'] },
      { label: 'I\'m grateful for', options: ['Being there', 'Calls', 'Your cooking'] },
      { label: 'Our little ritual', options: ['Sunday lunch', 'Tea', 'Movie nights'] },
    ],
    listFor: 'Three things for the family next year.',
    items: ['A family trip', 'More meals together', 'A proper family photo', 'Learn a family recipe', 'Call more often', 'A day out, all of us'],
    letters: {
      Sweet: [
        '{name}, a family is made of small things, and this year you did so many of them. You checked in, you turned up, you kept us laughing at dinner. I may forget to say it out loud, so here it is on tape. Thank you. Here\'s to 2027.',
        'When I think of 2026, I think of our table. Too much food, everyone talking at once, and you in the middle of it. Nowhere else feels like that. Let\'s sit there more often next year, {name}.',
      ],
      Funny: [
        '{name}, thank you for the 412 forwarded messages this year. Nine of them were useful. Thank you for telling everyone my childhood stories, twice. Please never change, but please learn to mute the family group. Same madness in 2027?',
        'Things you said in 2026: "Have you eaten?", "Who left the light on?" and "I told you so." You were right about two of them. I won\'t say which. Love you anyway. See you at the next family lunch, and yes, I\'ll be on time.',
      ],
      Warm: [
        'Whatever went wrong this year, I knew whom to call. You never made me feel small for it. That is rare, {name}, and I don\'t take it for granted. I hope 2027 is gentle with you. If it isn\'t, call me first.',
        'We didn\'t get every day right this year, and we still ended up round the same table. That is what I love about us. Thank you for your patience, your care and your terrible jokes. I\'m proud to be your family.',
      ],
    },
  },
  {
    id: 'friends',
    sign: '🤝',
    label: 'Friends',
    relations: ['Him', 'Her', 'They/Them'],
    hint: 'e.g. their name or nickname',
    hints: { Him: 'e.g. his name or nickname', Her: 'e.g. her name or nickname' },
    moments: [
      { label: 'Our best day out', options: ['Big trip', 'Concert', 'Night out'] },
      { label: 'Still makes us laugh', options: ['Inside joke', 'Wrong turn', 'Pranks'] },
      { label: 'Our little thing', options: ['Chai', 'Voice notes', 'Hanging out'] },
    ],
    listFor: 'Three things for next year.',
    items: ['A trip somewhere new', 'Try something new together', 'Meet up more often', 'A day with no phones', 'A concert or a show', 'A long walk and a longer talk'],
    letters: {
      Sweet: [
        '{name}, some people you have to make plans for. You just turn up, and the day gets better. Thank you for the long walks, the voice notes that were basically podcasts, and for always being on my side. More of everything in 2027.',
        'I went to a lot of places this year, and the best seat was always the one next to you. You\'re easy to talk to and even easier to be quiet with. Don\'t you dare get busy in 2027, {name}.',
      ],
      Funny: [
        '{name}, in 2026 we made eleven plans and did three of them. Honestly, our best year so far. Thank you for the bad advice, the good snacks and the screenshots nobody must ever see. Shall we aim for four plans in 2027?',
        'If anyone ever finds our chats from this year, we\'re both in trouble. You laughed at me first and helped me second, which is the correct order. Never change. Or change a little: be on time once in 2027.',
      ],
      Warm: [
        'You saw me on a few bad days this year and you didn\'t make a big thing of it. You brought food, you changed the subject, you stayed. I don\'t forget that. Thank you for being my person, {name}. I\'ve got you next year too.',
        'Years get busy and people drift apart. We didn\'t, and I\'m really thankful for that. For every call that started with "nothing, just like that" and went on for an hour. Here\'s to many more of those, {name}.',
      ],
    },
  },
]);

export const groupOf = (id) => GROUPS.find((group) => group.id === id) || GROUPS[0];

/** What we offer for one group and one name: { moments, letters: [{ tone, letters }], items }. */
export function offer({ group, recipient }) {
  const { moments, letters, items } = groupOf(group);
  // The name can hold a "$": a function puts it in as it is.
  const named = (text) => text.replaceAll('{name}', () => String(recipient || '').trim() || 'You');
  return { moments, items, letters: Object.entries(letters).map(([tone, texts]) => ({ tone, letters: texts.map(named) })) };
}

/**
 * The first two steps decide which captions, letter and list we offer. This moves a draft on to the ones
 * for its new answers, but only where it still has ours: what the buyer wrote stays.
 *   follow(draft, { group, recipient }) -> what to change in the draft
 */
export function follow(draft, answers) {
  const next = { group: draft.group, recipient: draft.recipient, ...answers };
  const [was, now] = [offer(draft), offer(next)];
  const swap = (text, ours, theirs) => (ours.includes(text) ? theirs[ours.indexOf(text)] : text);
  const all = ({ letters }) => letters.flatMap((tone) => tone.letters);
  return {
    ...answers,
    moments: draft.moments.map((text, i) => swap(text, was.moments[i].options, now.moments[i].options)),
    letter: swap(draft.letter, all(was), all(now)),
    wishes: draft.wishes.map((text) => swap(text, was.items, now.items)),
  };
}
