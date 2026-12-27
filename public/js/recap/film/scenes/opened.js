/**
 * Scene "opened": every surprise has been opened. Their icons fly into an empty pixel heart one after
 * the other and fill it, the heart grows ("full of love"), then everything else fades, the heart goes to
 * the middle and the wishes take over with it in the same place (wish.js starts where this one ends).
 *
 * Nothing to tap here, so it runs by itself for the recipient too: f.after, not auto. Only the step on
 * to the wishes is the preview's own, so that Pause can hold it.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { iconCamera, iconCassette, iconEnvelope } from '../icons.js';
import { heartArt, heartGlow, fillHeart } from '../heart.js';

/** ms from the start of the scene. */
const T = { fly: 450, lastFly: 1410, air: 900, full: 2430, leave: 3050, next: 3900 };
/** From an icon's middle down to the heart's, and the height of the hill it takes on the way (stage px). */
const DROP = 183.5;
const HILL = 48;
const COLUMN = 118;

const SURPRISES = {
  memories: { icon: iconCamera, label: 'the memories' },
  song: { icon: iconCassette, label: 'our song' },
  message: { icon: iconEnvelope, label: 'a message for you' },
};

/** A four-pointed star; the hollow one has a smaller star cut out of its middle. */
const STAR = 'M7 0C8.4 4.1 9.9 5.6 14 7 9.9 8.4 8.4 9.9 7 14 5.6 9.9 4.1 8.4 0 7 4.1 5.6 5.6 4.1 7 0z';
const HOLE = 'M7 3.1C7.8 5.4 8.6 6.2 10.9 7 8.6 7.8 7.8 8.6 7 10.9 6.2 8.6 5.4 7.8 3.1 7 5.4 6.2 6.2 5.4 7 3.1z';
const star = (hollow) => fromHTML(`<svg class="rf-opened-star" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="${STAR}${hollow ? HOLE : ''}"/></svg>`);

/** An icon's way into the heart: `dx` to the side, over a small hill, smaller and fainter. */
function flight(dx) {
  return Array.from({ length: 11 }, (_, i) => {
    const p = i / 10;
    const lift = Math.sin(Math.PI * p);
    return {
      transform: `translate(${dx * p}px, ${DROP * p - HILL * lift}px) rotate(${-6 * lift}deg) scale(${1 - 0.88 * p ** 1.7})`,
      opacity: 1 - 0.7 * p,
    };
  });
}

export default {
  id: 'opened',
  create(f) {
    const count = f.items.length;
    const icons = [];
    const items = f.items.map((id, i) => {
      const { icon, label } = SURPRISES[id];
      icons.push(h('span', { class: 'rf-opened-icon' }, fromHTML(icon())));
      return h('li', { class: 'rf-opened-item' },
        icons[i],
        h('span', { class: 'rf-opened-label' }, h('i', { text: i + 1 }), ` ${label}`),
        h('span', { class: 'rf-opened-state', text: '✓ opened' }));
    });
    const heart = h('span', { class: 'rf-heart' }, fromHTML(heartGlow()), fromHTML(heartArt({ empty: true })));
    const el = h('div', { class: 'rf-opened-box' },
      [false, false, true].map(star),
      f.head({
        eyebrow: count === 2 ? 'Both opened' : 'All three opened',
        title: ['You opened every ', { em: 'gift' }],
        className: 'rf-opened-head',
      }),
      h('ul', { class: 'rf-opened-items' }, items),
      heart,
      h('p', { class: 'rf-opened-love', text: 'full of love' }));

    const land = (i, flyer) => {
      if (flyer) flyer.remove();
      fillHeart(heart, (i + 1) / count);
      if (!f.reduced) {
        heart.querySelector('.rf-heart__art').animate(
          { transform: ['none', 'scale(1.07, 0.94)', 'scale(0.98, 1.03)', 'none'], offset: [0, 0.3, 0.65, 1] },
          { duration: 480, easing: 'ease-out' },
        );
      }
      f.sfx('pop');
    };
    items.forEach((item, i) => {
      const start = T.fly + (i * (T.lastFly - T.fly)) / (count - 1);
      let flyer = null;
      f.after(start, () => {
        item.classList.add('is-off');
        if (f.reduced) return;
        flyer = icons[i].cloneNode(true);
        flyer.classList.add('is-flying');
        item.appendChild(flyer);
        flyer.animate(flight(((count - 1) / 2 - i) * COLUMN), { duration: T.air, easing: 'cubic-bezier(0.3, 0.1, 0.5, 1)', fill: 'both' });
      });
      f.after(start + T.air, () => land(i, flyer));
    });
    f.after(T.full, () => { el.classList.add('is-full'); f.sfx('sparkle'); });
    f.after(T.leave, () => el.classList.add('is-leaving'));
    const on = () => f.go('wish', 'fade');
    if (!f.preview) f.after(T.next, on);
    return { el, auto: [[T.next, on]] };
  },
};
