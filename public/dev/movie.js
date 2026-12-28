/**
 * Dev page for the wedding film: pictures of exact moments side by side, without waiting for them.
 *
 *   /dev/movie.html?style=palace|jhoola&colour=maroon|pink|saffron|peacock|lotus|all
 *     &shot=opening|meet|events-1|events-2|day|poster|video   default: opening
 *     &from=0&to=<ms>&every=1000   the moments (t of the shot; for `video` the time of the whole video)
 *     &at=1200,3400                or exactly these
 *     &high=693.33                 the height of the picture (a phone: up to 900)
 *     &w=195                       how wide each picture is shown
 *     &as=link|video|poster        default: link (video for shot=video, poster for shot=poster)
 *     &photo=1  &name=…&from2=…  &set=<JSON for the card>  &still=1
 *   document.body.dataset.ready is '1' when everything is drawn; every picture has its moment under it.
 */
import { createMovie, timeline, VIDEO_HIGH } from '../js/cards/wedding/film/movie.js';
import { COLOURS } from '../js/cards/wedding/film/colours.js';
import { toGift } from '../js/cards/wedding/film/gift.js';

const q = new URLSearchParams(location.search);
const shot = q.get('shot') || 'opening';
const w = Number(q.get('w')) || 195;
const high = Number(q.get('high')) || VIDEO_HIGH;
const card = {
  line: 'Ten years of friendship, one very good question', date: '2027-02-14', time: '19:30', venue: 'Lake House Lawns', address: 'Fateh Sagar Road, Udaipur, Rajasthan 313001', map: '', dress: 'Indian festive',
  events: [
    { name: 'Mehendi', date: '2027-02-12', time: '16:00', same: false, venue: 'Our home, Shastri Circle', dress: 'Shades of green' },
    { name: 'Haldi', date: '2027-02-13', time: '10:00', same: true, venue: '', dress: 'Yellow' },
    { name: 'Sangeet', date: '2027-02-13', time: '19:00', same: false, venue: 'The Terrace, Lake House', dress: 'Something you can dance in' },
    { name: 'Reception', date: '2027-02-15', time: '20:00', same: true, venue: '', dress: '' },
  ],
  rsvpName: 'Rohan', rsvpPhone: '+919820000000', style: q.get('style') === 'jhoola' ? 'jhoola' : 'palace',
  ...(q.get('set') ? JSON.parse(q.get('set')) : {}),
};
const as = q.get('as') || (shot === 'video' || shot === 'poster' ? shot : 'link');
const density = (w / 390) * Math.min(3, window.devicePixelRatio || 1);
const grid = document.getElementById('grid');

for (const colour of q.get('colour') === 'all' ? Object.keys(COLOURS) : [q.get('colour') || 'maroon']) {
  const gift = toGift({
    sender: q.get('from2') || 'Aarav', recipient: q.get('name') || 'Meera', card: { ...card, colour },
    photos: q.get('photo') ? [{ slot: 'couple', url: '/dev/samples/photo-1.jpg', w: 800, h: 600 }] : [],
  });
  const movie = await createMovie({ gift, high, density, as, still: q.get('still') === '1' });
  const film = timeline(movie);
  const own = shot === 'poster' ? 0 : shot === 'video' ? film.seconds * 1000 : movie.shots.find(({ id }) => id === shot).ms;
  const [from, to, every] = [Number(q.get('from')) || 0, q.has('to') ? Number(q.get('to')) : own, Number(q.get('every')) || 1000];
  const moments = q.get('at') ? q.get('at').split(',').map(Number) : shot === 'poster' ? [0] : Array.from({ length: Math.floor((to - from) / every) + 1 }, (_, i) => from + i * every);
  const ids = movie.shots.map(({ id }) => id);
  for (const t of moments) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(390 * density);
    canvas.height = Math.round(high * density);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${(w / 390) * high}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(density, 0, 0, density, 0, 0);
    const began = performance.now();
    if (shot === 'poster') movie.poster(ctx);
    else if (shot === 'video') movie.draw(ctx, film.at(t));
    else movie.draw(ctx, { id: shot, t, before: ids[ids.indexOf(shot) - 1] || '', now: t + (ids.indexOf(shot) > 1 ? 8000 : 0) });
    const took = performance.now() - began;
    const caption = document.createElement('figcaption');
    caption.textContent = `${colour} ${shot === 'video' ? film.at(t).id : shot} ${t} ms (${took.toFixed(1)} ms)`;
    const figure = document.createElement('figure');
    figure.append(canvas, caption);
    grid.append(figure);
  }
}
document.body.dataset.ready = '1';
