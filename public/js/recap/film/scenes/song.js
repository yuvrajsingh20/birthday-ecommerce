/**
 * "Our song": a record peeking out of its red sleeve. Tapping the picture slides the record out, sets it
 * spinning and opens the real YouTube player over the picture (f.openSong). A song that was only named
 * has nothing to play: its record spins to the film's own music until it is tapped again.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { YEAR } from '../../copy.js';

const svg = (body, attrs = '') => fromHTML(`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" ${attrs}>${body}</svg>`);
const HEART = 'M12 20.2C7.2 16.9 2.9 13.4 2.9 8.9 2.9 6 5.1 3.9 7.7 3.9c1.8 0 3.4 1 4.3 2.6.9-1.6 2.5-2.6 4.3-2.6 2.6 0 4.8 2.1 4.8 5 0 4.5-4.3 8-9.1 11.3z';

/** The sleeve's own picture: paper hearts cut in four layers. [x, y, size, tilt] on a 100×100 sheet. */
const PRINT = [
  [9, 10, 21, -14], [35, 5, 15, 10], [58, 12, 23, 8], [86, 8, 20, -9],
  [25, 27, 18, 16], [78, 31, 17, 14], [4, 38, 17, 9], [98, 40, 19, -12],
  [39, 40, 20, -10], [62, 41, 16, 12], [17, 56, 24, -8], [83, 60, 25, 10],
  [44, 67, 17, 9], [64, 73, 19, -13], [5, 80, 18, 13], [30, 84, 22, -9],
  [53, 94, 20, 7], [80, 90, 18, -8], [99, 81, 14, 9],
];
const LAYERS = [['#911b2e', 1], ['#cb3a55', 0.74], ['#f08ea1', 0.48], ['#fff', 0.24]];
const print = () => fromHTML(`<svg class="rf-song-print" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${PRINT.map(([x, y, size, tilt]) => `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${size / 18.2})">${LAYERS.map(([fill, k]) => `<path fill="${fill}" transform="scale(${k}) translate(-12 -11)" d="${HEART}"/>`).join('')}</g>`).join('')}</svg>`);

export default {
  id: 'song',
  create(f) {
    const { song } = f.gift;
    let spinning = false;

    // YouTube answers an unknown id with a small grey picture: that one stays hidden too.
    const photo = song.id ? h('img', { class: 'rf-song-photo', attrs: { alt: '', decoding: 'async', referrerpolicy: 'no-referrer' } }) : null;
    if (photo) {
      photo.addEventListener('load', () => { if (photo.naturalWidth > 200) photo.classList.add('is-in'); });
      photo.src = `https://i.ytimg.com/vi/${encodeURIComponent(song.id)}/hqdefault.jpg`;
    }
    const picture = h('button', { class: 'rf-song-picture', type: 'button', on: { click: tap } },
      print(), photo,
      h('span', { class: 'rf-song-play' },
        svg('<path d="M7.4 5.9c0-.5.6-.8 1-.5l9.2 6.1c.4.2.4.8 0 1l-9.2 6.1c-.4.3-1 0-1-.5z"/>', 'fill="currentColor" class="rf-song-go"'),
        svg('<rect x="6.6" y="6" width="3.7" height="12" rx="1.2"/><rect x="13.7" y="6" width="3.7" height="12" rx="1.2"/>', 'fill="currentColor" class="rf-song-halt"')));
    const like = h('button', { class: 'rf-song-like', type: 'button', attrs: { 'aria-label': 'Like this song', 'aria-pressed': 'false' }, on: { click: toggleLike } },
      svg(`<path d="${HEART}"/>`));
    const record = h('div', { class: 'rf-song-spot' },
      h('div', { class: 'rf-song-disc', attrs: { 'aria-hidden': 'true' } }, h('i', { class: 'rf-song-wax' })),
      h('div', { class: 'rf-song-sleeve' },
        picture,
        h('div', { class: 'rf-song-info' },
          h('div', { class: 'rf-song-names' },
            h('p', { class: 'rf-song-title', text: song.title }),
            song.artist ? h('p', { class: 'rf-song-artist', text: song.artist }) : null),
          like)));

    function spin(on) {
      spinning = on;
      record.classList.toggle('is-playing', on);
      picture.setAttribute('aria-label', on ? 'Stop our song' : 'Play our song');
    }

    function tap() {
      if (spinning) { spin(false); return; }
      f.sfx('tap');
      spin(true);
      const tube = f.openSong(picture, () => { picture.disabled = false; spin(false); });
      if (!tube) { f.music(); return; }
      picture.disabled = true; // it is under the player now
      f.after(420, tube.place); // tapped while the scene was still sliding in
    }

    function toggleLike() {
      const on = like.getAttribute('aria-pressed') !== 'true';
      like.setAttribute('aria-pressed', String(on));
      f.sfx('tap');
    }

    spin(false);
    return {
      el: [
        f.head({ eyebrow: `Our song · ${YEAR}`, title: ['Our song of ', { em: String(YEAR) }], sub: 'The one we played the most this year' }),
        record,
        f.nav({ next: 'Back to surprises ✓', onNext: () => f.finish('song'), onBack: () => f.go('chooser', 'back') }),
      ],
      auto: [[4600, () => f.finish('song')]],
    };
  },
};
