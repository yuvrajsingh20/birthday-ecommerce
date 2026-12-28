/**
 * The reasons, one to five, each with a photo of its own if the buyer likes.
 *
 *   reasonsField({ photos, changed() })
 *     returns { el, missing() what still has to be done, in words, tidy() takes the empty ones out, stale() true when
 *     it has done so, destroy() }
 *   reasonPhotos({ card, photos, onChange })   only the photos, for the edit page after payment: { el, destroy() }
 */
import { h } from '../../../core/dom.js';
import { CARD_LIMITS } from '../../../core/cards.js';
import { getDraft } from '../../../core/store.js';
import { photoField } from '../../kit/fields.js';
import { toGift } from '../film/gift.js';
import { poster } from '../posters/index.js';
import { offer, reasonsTitle } from '../words/index.js';
import { lineArea, part, setCard, word } from './parts.js';

const L = CARD_LIMITS.series;
const PLACES = ['r1', 'r2', 'r3', 'r4', 'r5'];

const photoOf = ({ photos, i, onChange }) => photoField({ photos, name: PLACES[i], label: `A photo for reason ${i + 1}`, onChange });

/** Behind "Add photo" is what the film shows there otherwise: another photo, or a poster of ours. */
function hang(rows, draft, photos) {
  const { reasons } = toGift({ ...draft, photos: photos.toDraft() });
  rows.forEach(({ side }, i) => side.style.setProperty('--shown', `url("${reasons[i].photo ? reasons[i].photo.url : poster(reasons[i].scene)}")`));
}

export function reasonsField({ photos, changed }) {
  const ours = offer(getDraft().card.group).reasons;
  const texts = () => getDraft().card.reasons;
  const list = h('ol', { class: 'sr-mk-reasons' });
  const add = h('button', { class: 'rk-btn is-line', type: 'button', text: 'Add a reason', on: { click: addOne } });
  const el = part('', 'Tap the picture to put a photo of your own there.', list, add);
  const heading = el.querySelector('h2');
  let rows = [];
  let tidied = false;

  function row(text, i) {
    const area = lineArea({ label: `Reason ${i + 1}`, value: text, max: L.reason, lines: 2, idea: { list: ours, taken: texts }, onText: (now) => { setCard({ reasons: texts().map((old, n) => (n === i ? now : old)) }); changed(); } });
    const photo = photoOf({ photos, i, onChange: () => { show(); changed(); } });
    const remove = word('Remove', () => removeOne(i), `Remove reason ${i + 1}`);
    area.el.append(remove);
    const side = h('div', { class: 'sr-mk-reason__side' }, h('b', { text: String(i + 1), attrs: { 'aria-hidden': 'true' } }), photo.el);
    return { ...photo, side, input: area.input, el: h('li', { class: 'sr-mk-reason' }, side, area.el) };
  }
  const show = () => hang(rows, getDraft(), photos);
  function build() {
    for (const { destroy } of rows) destroy();
    rows = texts().map(row);
    list.replaceChildren(...rows.map((item) => item.el));
    const n = rows.length;
    heading.textContent = reasonsTitle(getDraft().card.group, n);
    list.classList.toggle('is-one', n === 1);
    add.hidden = n >= L.reasons;
    show();
    changed();
  }
  function addOne() {
    setCard({ reasons: [...texts(), ours.find((text) => !texts().includes(text)) || ''] });
    build();
    rows.at(-1).input.focus();
  }
  function takeOut(i) {
    photos.shift(PLACES, i); // the photos of the ones after it move up with them
    setCard({ reasons: texts().filter((_, n) => n !== i) });
  }
  function removeOne(i) {
    takeOut(i);
    build();
    list.children[Math.min(i, rows.length - 1)].querySelector('.sr-mk-word').focus({ preventScroll: true });
  }
  build();

  return {
    el,
    missing() {
      const empty = rows.findIndex((item, i) => item.has() && !texts()[i].trim());
      if (empty >= 0) return `Reason ${empty + 1} has a photo, but no words yet.`;
      return texts().some((text) => text.trim()) ? '' : 'Write one reason at least.';
    },
    tidy() {
      for (let i = texts().length - 1; i >= 0; i -= 1) if (!texts()[i].trim()) { takeOut(i); tidied = true; }
    },
    stale: () => tidied,
    destroy() { for (const { destroy } of rows) destroy(); },
  };
}

export function reasonPhotos({ card, photos, onChange }) {
  const rows = card.reasons.map((text, i) => {
    const photo = photoOf({ photos, i, onChange });
    const side = h('div', { class: 'sr-mk-reason__side' }, photo.el);
    return { ...photo, side, el: h('li', { class: 'sr-mk-reason' }, side, h('p', { text })) };
  });
  const show = () => hang(rows, { card }, photos);
  const stop = photos.subscribe(show); // the photos of the other part of the page go to reasons, too
  show();
  return {
    el: h('ol', { class: 'sr-mk-reasons is-fixed' }, rows.map(({ el }) => el)),
    destroy() { stop(); for (const { destroy } of rows) destroy(); },
  };
}
