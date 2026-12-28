/**
 * Dev harness for the films of the four cards, with a sample gift.
 *
 *   /dev/card.html?card=apology|series|period|wedding
 *     &mode=preview|gift     plays by itself as in the maker's phone (the default), or waits for taps like a link
 *     &scene=<id>            begins with this scene (not the wedding)
 *     &photos=<n>            how many photos, from none on; default 3
 *     &name=…  &from=…       the two names
 *     &letter=…              the apology's letter, the period card's note
 *     &card=…                is the card; its content is changed with &set=<JSON>, e.g. &set={"who":"first"}
 *     &as=link|video|poster  the wedding's three things
 *   For tests: window.__film is the film, window.__gift what it reads.
 */
import { CARD_PLACES } from '../js/core/cards.js';
import { useCardMusic } from '../js/cards/kit/music.js';
import { loadStyles } from '../js/cards/kit/gift.js';

const q = new URLSearchParams(location.search);
const id = CARD_PLACES[q.get('card')] ? q.get('card') : 'apology';

const SAMPLES = {
  apology: {
    letter: 'I keep going back to what I said on Sunday. You did not deserve any of it, and I knew it the moment you went quiet. I am not asking you to forget it. I only want to do better, starting now.',
    card: { reason: 'words', messages: ['I was tired and I took it out on you.', 'You asked me one simple thing, and I made it a fight.', 'I want to be the person you can call first.'] },
  },
  series: {
    letter: '',
    card: {
      group: 'partner', relation: 'Wife', title: 'Two Cups of Chai', tagline: 'It began on platform four. It never really ended.', note: 'Lights off, phone away. This one is only for you.',
      reasons: ['You laugh before the joke is over', 'You save me the last bite, then steal it back', 'You remember names, even the dog\'s', 'You sing in every traffic jam', 'You make a rented flat feel like home'],
      closing: 'Season two starts today', signoff: 'With you till the last episode', secret: 'partner-1',
      quiz: [
        { q: 'Who falls asleep first on film night?', options: ['Me', 'You', 'Both of us', 'The cat'], right: 1, note: 'Before the titles are over. Every time.' },
        { q: 'What did we eat on our first date?', options: ['Momos', 'Dosa', 'Pizza', 'Nothing, we forgot'], right: 0, note: 'Two plates, and one for the road.' },
        { q: 'Who says "five minutes"?', options: ['Me', 'You'], right: 0, note: 'Fine. It is always me.' },
        { q: 'Where do we go next?', options: ['Hills', 'Sea', 'Anywhere, together'], right: 2, note: 'Bags are packed.' },
      ],
    },
  },
  period: {
    letter: 'You do not have to be brave today. Stay in bed, let the phone ring, and let me take care of dinner. Everything else can wait.',
    card: { who: 'partner', opening: 'Guess who is back in town', prizes: ['One chocolate run, any hour', 'Foot rub, no questions asked', 'You pick the film'] },
  },
  wedding: {
    letter: '',
    card: {
      line: 'Ten years of friendship, one very good question', date: '2027-02-14', time: '19:30', venue: 'Lake House Lawns', address: 'Fateh Sagar Road, Udaipur, Rajasthan 313001', map: 'https://maps.app.goo.gl/sample', dress: 'Indian festive',
      events: [
        { name: 'Mehendi', date: '2027-02-12', time: '16:00', same: false, venue: 'Our home, Shastri Circle', dress: 'Shades of green' },
        { name: 'Haldi', date: '2027-02-13', time: '10:00', same: true, venue: '', dress: 'Yellow' },
        { name: 'Sangeet', date: '2027-02-13', time: '19:00', same: false, venue: 'The Terrace, Lake House', dress: 'Something you can dance in' },
        { name: 'Reception', date: '2027-02-15', time: '20:00', same: true, venue: '', dress: '' },
      ],
      rsvpName: 'Rohan', rsvpPhone: '+919820000000', colour: 'maroon', style: 'palace',
    },
  },
};

const sample = SAMPLES[id];
const change = q.get('set') ? JSON.parse(q.get('set')) : {};
const slots = Object.entries(CARD_PLACES[id]).flatMap(([slot, n]) => Array(n).fill(slot));
const wanted = q.has('photos') ? Number(q.get('photos')) : id === 'wedding' ? 0 : 3;
const CAPTIONS = ['Goa, the long way round', 'Nobody told us it would rain', '', 'Diwali, 2 am'];
const src = {
  recipient: q.get('name') || 'Meera',
  sender: q.get('from') || (id === 'wedding' ? 'Aarav' : 'Kabir'),
  letter: q.has('letter') ? q.get('letter') : sample.letter,
  card: { ...sample.card, ...change },
  photos: slots.slice(0, wanted).map((slot, i) => ({ slot, url: `/dev/samples/photo-${(i % 8) + 1}.jpg`, w: 800, h: 600, caption: CAPTIONS[i % 4] })),
};

useCardMusic(id);
await loadStyles([
  '/css/recap/fonts.css', '/css/recap/base.css', '/css/cards/fonts.css', '/css/cards/stage.css', '/css/cards/maker.css',
  `/css/cards/${id}/theme.css`, `/css/cards/${id}/film.css`,
]);
const [{ createFilm }, { toGift }] = await Promise.all([import(`../js/cards/${id}/film/index.js`), import(`../js/cards/${id}/film/gift.js`)]);
const mode = q.get('mode') === 'gift' ? 'gift' : 'preview';
const gift = toGift(src, { preview: mode === 'preview' });
window.__gift = gift;
window.__film = createFilm({ host: document.getElementById('film'), gift, mode, ...(q.get('scene') ? { start: q.get('scene') } : {}), ...(q.get('as') ? { as: q.get('as') } : {}) });
