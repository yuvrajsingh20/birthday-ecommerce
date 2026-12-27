/**
 * Side A: the year's photos, one after the other along a line. The line fills down to the middle of the
 * screen with a heart riding on its end, and the track that is passing there lights up: its number, its
 * small heart on the line and the photo, which turns from a pink and violet tint to its own colours.
 * Further up it goes dark again.
 */
import { h, fromHTML, clamp } from '../../../core/dom.js';
import { photoImg } from '../../film/photo.js';
import { HEART_PRINTS } from '../../film/samples.js';
import { YEAR } from '../copy.js';

/** A track swings in once it begins above this share of the height: later than the film's other blocks. */
const SWING = 0.725;
/** A track is lit while a piece of it is between these two heights of the screen (shares of H). */
const LIT_FROM = 0.35;
const LIT_TO = 0.55;
/** The next part stands still as soon as its content, this high, is in the middle of the screen. */
const NEXT_H = 398;

const HEART = '<svg viewBox="0 0 24 22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 3.9C10.7 2.2 8.7 1.2 6.6 1.2 3.2 1.2.7 3.8.7 7.1c0 2.6 1.3 4.3 3 6l7.2 7.1q1.1 1 2.2 0l7.2-7.1c1.7-1.7 3-3.4 3-6 0-3.3-2.5-5.9-5.9-5.9-2.1 0-4.1 1-5.4 2.7z"/></svg>';

const twoDigits = (n) => String(n).padStart(2, '0');

function track({ caption, photo }, i, all) {
  const picture = photoImg(photo.url, { attrs: { decoding: 'async' }, instead: HEART_PRINTS[i % HEART_PRINTS.length].url });
  // It fades in when it has arrived: until then a browser may draw a torn picture in its place.
  picture.addEventListener('load', () => picture.classList.add('is-here'));
  return h('li', { class: 'mx-side-a-track mx-rv' },
    fromHTML(HEART),
    h('p', { class: 'mx-side-a-no' }, h('b', { text: twoDigits(i + 1) }), ' ', h('span', { text: `of ${twoDigits(all.length)}` })),
    h('figure', { class: 'mx-side-a-card', attrs: { 'aria-label': caption ? null : `Photo ${i + 1}` } },
      h('div', { class: 'mx-side-a-photo' }, picture),
      caption ? h('figcaption', { text: caption }) : null));
}

export default {
  id: 'side-a',
  create(f) {
    const { tracks } = f.gift;
    if (!tracks.length) return null;

    const title = f.lean(f.reveal(h('header', { class: 'mx-side-a-title mx-col' },
      h('span', { class: 'mx-kicker', text: `Side A · Our ${YEAR} · ${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}` }),
      h('h2', { class: 'mx-h' }, 'Play it back,', h('br'), h('i', { text: 'one by one.' })))));
    const items = tracks.map(track);
    const fill = h('b');
    const line = h('i', { class: 'mx-side-a-line' }, fill);
    const rider = h('span', { class: 'mx-side-a-rider' }, fromHTML(HEART));
    const run = h('div', { class: 'mx-side-a-run mx-col' }, line, rider, h('ol', {}, items));
    const el = h('section', { class: 'mx-part mx-side-a' }, title, run);

    let place = null; // where everything is, counted from the top of this part
    let filled = 0;

    function resize() {
      const from = run.offsetTop;
      place = {
        height: el.offsetHeight,
        line: from,
        length: line.offsetHeight,
        tracks: items.map((item) => ({ item, top: from + item.offsetTop, end: from + item.offsetTop + item.offsetHeight })),
      };
    }

    function scroll({ y, H, top }) {
      const edge = y - top; // the upper edge of the screen, counted from the top of this part
      // When the opening is over the title already looks over the lower edge: it doesn't wait for a scroll.
      if (edge > -H) title.classList.add('is-in');

      const end = clamp(edge + H / 2 - place.line, 0, place.length);
      if (end !== filled) {
        filled = end;
        fill.style.transform = `scaleY(${end / place.length})`;
        rider.style.transform = `translateY(${end}px)`;
      }
      for (const { item, top: begins, end: ends } of place.tracks) {
        if (begins < edge + H * SWING) item.classList.add('is-in');
        item.classList.toggle('is-lit', begins < edge + H * LIT_TO && ends > edge + H * LIT_FROM);
      }
    }

    return {
      el,
      sky: 'violet',
      resize,
      scroll,
      stops: [{ at: ({ H, top }) => top + place.height - (H - NEXT_H) / 2, speed: 520 }],
    };
  },
};
