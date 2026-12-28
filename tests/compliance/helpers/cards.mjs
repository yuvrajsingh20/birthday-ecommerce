/** One filled-in card of each kind (server/cards.js), as its maker sends it: { letter, card }. */
export const CARDS = Object.freeze({
  apology: {
    letter: 'I said it to win the argument, and I hurt you.\nI am sorry.',
    card: { reason: 'words', messages: ['I was wrong on Sunday.', 'You did not deserve that.'] },
  },
  series: {
    letter: '',
    card: {
      group: 'partner', relation: 'Wife', title: 'Us, Mostly', tagline: 'Two people, one blanket', note: 'You always ask how it ends',
      reasons: ['You save me the last bite', 'You sing the wrong words'], closing: 'To be continued', signoff: 'Renewed for next year',
      secret: 'partner-2',
      quiz: [{ q: 'Who fell asleep first?', options: ['Me', 'You', 'The cat'], right: 1, note: 'Within ten minutes.' }],
    },
  },
  period: {
    letter: 'The hot water bottle is filled. I am on my way.',
    card: { who: 'partner', opening: 'Today you do nothing', prizes: ['A foot rub', 'The good chocolate'] },
  },
  wedding: {
    letter: '',
    card: {
      line: 'It started with a missed train', date: '2027-02-14', time: '19:30', venue: 'The Lake House', address: 'Fateh Sagar Road, Udaipur',
      map: 'https://maps.app.goo.gl/AbC123', dress: 'Pastels',
      events: [
        { name: 'Mehendi', date: '2027-02-12', time: '16:00', same: true, venue: '', dress: 'Green' },
        { name: 'Sangeet', date: '2027-02-13', time: '', same: false, venue: 'Hotel Aravali', dress: '' },
      ],
      rsvpName: 'Neha', rsvpPhone: '+919876543210', colour: 'maroon', style: 'palace',
    },
  },
});

/** The address of each one's maker. */
export const MAKERS = Object.freeze({ apology: '/apology-card/make', series: '/wishflix/make', period: '/period-card/make', wedding: '/wedding-invitation/make' });
