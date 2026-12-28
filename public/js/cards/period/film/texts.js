/**
 * What the film says by itself, for each `who`: partner, friends (and family), sync (both are on it) and first
 * (somebody's first one, often a child: gentle, simple, no irony). The buyer cannot change these: for the first three
 * nothing may say that the two are under one roof.
 *
 *   opening, note   when the buyer left theirs empty
 *   moods           the four stickers of "How are you today?": [the bottle's state, the sticker, the answer to it]
 *   pictures        title, and shots: the title when all four are photos of the buyer's; drawn, what each picture
 *                   without a photo shows: [state, caption]; two: the bottle has its friend with it
 *   ask             what the chat begins with
 *   answers         to each of the chat's REQUESTS, two, so that asking again says something new
 *   bye             the last line
 */
export const REQUESTS = Object.freeze({
  chocolate: 'Chocolate, please',
  hug: 'A hug',
  distract: 'Distract me',
  space: 'Some space',
  sweet: 'Say something nice',
});

export const TEXTS = Object.freeze({
  partner: {
    opening: 'This one is for you.',
    note: 'No long words today. Do nothing, and do it slowly. I\'ll take care of the rest.',
    moods: [
      ['crying', 'Crying at ads', 'Let it all out. I have tissues, and I won\'t ask what the ad was for.'],
      ['hungry', 'Where is the food', 'On its way. Something hot first, something sweet after. You don\'t have to share either.'],
      ['furious', 'At boiling point', 'Fair enough. Tell me who it was and I\'ll be cross with them too.'],
      ['regal', 'Too grand to get up', 'As you wish, Your Majesty. Stay right there and give the orders. I\'m taking notes.'],
    ],
    pictures: {
      title: 'My week, in four parts',
      shots: 'Good days, for a slow one',
      drawn: [['cheerful', 'Monday. I am fine. Everything is fine.'], ['furious', 'Tuesday. Somebody chewed near me.'], ['hungry', 'Wednesday. Who ate my chips?'], ['regal', 'Friday. I made it. Bring the crown.']],
    },
    ask: 'What do you need right now? I\'m all yours.',
    answers: {
      chocolate: ['Already at the shop. Milk or dark? Never mind, I\'m getting both.', 'Lucky I bought four. All of them are yours. Well, three and a half.'],
      hug: ['Close your eyes. Both arms, all the way round, and I\'m not letting go first.', 'Round two. This one lasts as long as the kettle takes.'],
      distract: ['If the neighbour\'s cat had a job, what would it be? I say bank manager.', 'Did you know an octopus has three hearts? I have one, and you\'ve got it.'],
      space: ['It\'s yours. No calls, no questions. Say the word when you want me back.', 'I\'ll be right here, being quiet. A first for me.'],
      sweet: ['I\'d rather have a slow day with you than a good one without you.', 'You look after everybody. Today it\'s your turn, and I like doing it.'],
    },
    bye: 'Period or not,\nthe last slice\nis yours.',
  },
  friends: {
    opening: 'This one is for you.',
    note: 'No long words today. Rest, eat something nice, and call me whenever you like.',
    moods: [
      ['crying', 'Teary, no idea why', 'No reason needed. Send me a voice note, sniffing included.'],
      ['hungry', 'Snacks. Now.', 'Order something. Then order the other thing too. Today has no rules.'],
      ['furious', 'Don\'t test me', 'Noted. I\'m on your side, whoever it was.'],
      ['asleep', 'Back to sleep', 'Good plan. I\'ll tell everyone you\'re busy, because you are.'],
    ],
    pictures: {
      title: 'Postcards from the sofa',
      shots: 'Good days, for a slow one',
      drawn: [['asleep', 'The view here is mostly ceiling.'], ['hungry', 'Lunch, followed by lunch.'], ['crying', 'The dog in the film was fine. I wasn\'t.'], ['waving', 'Upright again. Wish you were here.']],
    },
    ask: 'What do you need right now? Say it and it\'s yours.',
    answers: {
      chocolate: ['Sending some over. If the doorbell rings, stay put and shout.', 'More? Respect. The big bar this time.'],
      hug: ['Consider yourself squeezed. The long kind, not the polite kind.', 'Another one, with the patting on the back.'],
      distract: ['Quick, rank every biscuit you know. I\'ll wait, and I will argue.', 'Would you rather have tiny hands or a very loud sneeze? Think about it.'],
      space: ['Of course. No need to answer anybody, me included.', 'Still here, still quiet. Take all the time you want.'],
      sweet: ['You\'re the first person I want to tell things to. Even the boring things.', 'If I got stuck in a lift, you\'re the one I\'d call.'],
    },
    bye: 'Period or not,\nI\'m just\none call away.',
  },
  sync: {
    opening: 'This one is for both of us.',
    note: 'No long words, I\'m lying down too. Rest well. We\'ll talk when we\'re both upright.',
    moods: [
      ['crying', 'Crying, and you?', 'Twice since lunch. Once because we ran out of lemons.'],
      ['hungry', 'My fridge is empty', 'Mine too. Same pizza, two addresses?'],
      ['furious', 'Everyone is loud', 'So loud. I\'ve put the clock in a drawer.'],
      ['asleep', 'Not getting up', 'Same here. I\'ve been under this blanket since eleven.'],
    ],
    pictures: {
      title: 'Our week, in four parts',
      shots: 'Us, on better days',
      drawn: [['asleep', 'Day one. Nobody is making the tea.'], ['furious', 'Day two. We agree. Everyone is loud.'], ['hungry', 'Day three. One bar, two of us.'], ['cheerful', 'Day four. Look at us. Upright.']],
      two: true,
    },
    ask: 'What do you need right now? I\'m asking from under a blanket.',
    answers: {
      chocolate: ['I have one bar left. Fine. Half. The bigger half.', 'Now we\'re both out. One of us has to get dressed. Not me.'],
      hug: ['From my blanket to yours. Nobody has to get up.', 'Again, but gently. I\'m sore too.'],
      distract: ['Let\'s list everyone who annoyed us today. I\'ll start. The kettle.', 'First one to move loses. I haven\'t blinked since noon.'],
      space: ['Perfect, me too. Talk in an hour? Or tomorrow. No rush.', 'Going quiet. If you hear snoring, that\'s support.'],
      sweet: ['If I have to feel like this, I\'m glad it\'s with you.', 'With everyone else I have to explain. With you I don\'t.'],
    },
    bye: 'Period or not,\nI\'d pick you\nfor my team.',
  },
  first: {
    opening: 'Hello, you.',
    note: 'No long words today. Go slowly, eat something nice, and ask me anything you like.',
    moods: [
      ['smiling', 'I feel fine', 'That\'s lovely to hear. Fine is allowed. If that changes, you know where I am.'],
      ['wobbly', 'A bit wobbly', 'New things do that. It passes, and I\'m here the whole time.'],
      ['asleep', 'Just sleepy', 'Then sleep. Everything can wait until you wake up.'],
      ['hungry', 'Hungry, mostly', 'Good. What would you like? Today you choose.'],
    ],
    pictures: {
      title: 'Nice things for a slow day',
      shots: 'Good days, to look at today',
      drawn: [['warm', 'Something warm to hold.'], ['hungry', 'The snack you like best.'], ['asleep', 'An early night, if you feel like it.'], ['waving', 'Somebody to ask. Any time.']],
    },
    ask: 'What do you need right now? Just tell me.',
    answers: {
      chocolate: ['Yes, of course. You get the good one, the one I keep for guests.', 'Have another piece. I\'ll have one too, to keep you company.'],
      hug: ['Come here. Or stay there, and I\'ll come to you.', 'Here is one more. I always have another.'],
      distract: ['Let\'s pick a film. You choose, and I promise not to talk.', 'This bottle still needs a name. I say Toasty. What do you say?'],
      space: ['Of course. I\'m nearby when you want me, and not before.', 'Take your time. Nothing needs doing today.'],
      sweet: ['I was proud of you yesterday, I am today, and I will be tomorrow.', 'Of everyone I know, I like talking to you best.'],
    },
    bye: 'Period or not,\nyou\'re still you.\nI\'m still here.',
  },
});
