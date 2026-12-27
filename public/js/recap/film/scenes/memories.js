/**
 * The memories: three polaroids dealt out in a zigzag, each with its number and caption beside it.
 * Tapping one lifts it up close over the others; a tap anywhere, or Escape, puts it back.
 */
import { h, fromHTML, clamp } from '../../../core/dom.js';
import { YEAR } from '../../copy.js';
import { photoImg } from '../photo.js';
import { HEART_PRINTS } from '../samples.js';

/* The small prints, in stage pixels. A photo that lies is 119.66 wide; one that stands is narrower and
   taller. Anything longer than 4:3 is cropped to that here and shown whole up close. */
const LYING = { ratio: 4 / 3, w: 119.66 };
const STANDING = { ratio: 3 / 4, w: 93.4 };
const EDGE = 8;
const FOOT = 25.8; // the white strip under the photo
const LAP = 44.4; // each print starts this far above the end of the one before it
const GAP = 43; // the least room between the first and the third: the second caption goes there
const ONE_LINE = 45; // a number with one line of caption under it is about 40 high

/* Up close: the whole photo, as large as this box allows. */
const CLOSE = { w: 326, h: 368 };

const HEART = '<svg class="rf-memories-heart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.3 9.2c-.7-2.2-2.2-3.4-4-3.2-2.1.2-3.4 2-3.2 4.3.3 3.8 4.2 6.9 7.7 10.7M12.3 9.2c.4-3 1.8-4.9 3.8-4.9 2.4.1 3.7 2.6 3.2 5.5-.8 4.1-4.5 7.3-7.3 10.8"/></svg>';

const ratioOf = ({ w, h: tall }) => (w > 0 && tall > 0 ? w / tall : LYING.ratio);

function smallSize(photo) {
  const ratio = clamp(ratioOf(photo), STANDING.ratio, LYING.ratio);
  const k = (ratio - STANDING.ratio) / (LYING.ratio - STANDING.ratio);
  const w = STANDING.w + k * (LYING.w - STANDING.w);
  return { w, h: w / ratio };
}

function closeSize(photo) {
  const ratio = ratioOf(photo);
  const w = Math.min(CLOSE.w, CLOSE.h * ratio);
  return { w, h: w / ratio };
}

/** A white print: the photo, and a heart drawn on the strip under it. */
function print(photo, size, big = false) {
  return h('span', { class: ['rf-memories-print', big && 'is-big'] },
    h('span', { class: 'rf-memories-photo', style: { width: `${size.w}px`, height: `${size.h}px` } },
      photoImg(photo.url, { attrs: { decoding: big ? 'sync' : 'async' }, instead: HEART_PRINTS[0].url })),
    fromHTML(HEART));
}

export default {
  id: 'memories',
  create(f) {
    const { moments } = f.gift;
    const items = moments.map((m, i) => {
      const size = smallSize(m.photo);
      const tall = EDGE + size.h + FOOT;
      const pick = h('button', { class: 'rf-memories-item', type: 'button', attrs: { 'aria-label': `Pick up highlight ${i + 1}` } }, print(m.photo, size));
      const note = h('p', { class: 'rf-memories-note' }, h('b', { text: `0${i + 1}` }), m.caption ? h('span', { text: m.caption }) : null);
      for (const part of [pick, note]) { // a caption belongs to its photo: a tap on the words lifts it too
        part.style.setProperty('--w', `${size.w + 2 * EDGE}px`);
        part.style.setProperty('--h', `${tall}px`);
        part.addEventListener('click', () => lift(i, true));
      }
      return { pick, note, tall };
    });

    // Rows of the zigzag. They grow when a caption needs more lines, so nothing ever lies on the words.
    const [first, second, third] = items.map((it) => it.tall);
    const gap = Math.max(GAP, second - 2 * LAP);
    const beside = second - LAP - gap; // how far the second hangs down next to the third
    const list = h('div', { class: 'rf-memories-list' }, items.map((it) => [it.pick, it.note]));
    list.style.gridTemplateRows = [first - LAP, LAP, gap, beside, third - beside].map((px) => `minmax(${px}px, auto)`).join(' ');
    // The second caption lies between two prints: with more than one line it needs some air around it.
    const words = new ResizeObserver(([entry]) => items[1].note.classList.toggle('is-long', entry.contentRect.height > ONE_LINE));
    words.observe(items[1].note);

    const table = h('div', { class: 'rf-memories-table' },
      f.head({ eyebrow: `The memories · ${YEAR}`, title: ['Our most ', { em: 'precious' }, ' moments'] }),
      h('div', { class: 'rf-memories-spread' },
        list,
        h('p', { class: 'rf-memories-hint' }, h('i', { text: '👆', attrs: { 'aria-hidden': 'true' } }), 'Tap any photo to see it up close')));
    const nav = f.nav({ next: 'Back to surprises ✓', onNext: () => f.finish('memories'), onBack: () => f.go('chooser', 'back') });
    const el = h('div', { class: 'rf-memories-all' }, table, nav);

    let up = null; // the lifted one: { i, layer }

    function lift(i, byHand = false) {
      if (up && up.i === i) return;
      if (up) drop({ fade: false });
      const { caption, photo } = moments[i];
      const since = performance.now(); // the second tap of a double tap doesn't put it back
      const layer = h('button', {
        class: 'rf-memories-up',
        type: 'button',
        attrs: { 'aria-label': caption || `Photo ${i + 1}`, 'aria-describedby': 'rf-memories-back' },
        on: { click: (e) => { if (e.timeStamp - since > 350) putBack(true); } },
      },
      h('span', { class: 'rf-memories-near' },
        print(photo, closeSize(photo), true),
        h('span', { class: 'rf-memories-no', text: `No. ${i + 1}` }),
        caption ? h('span', { class: 'rf-memories-caption', text: caption }) : null,
        h('span', { class: 'rf-memories-back', id: 'rf-memories-back', text: 'tap to put it back' })));
      up = { i, layer };
      nav.before(layer);
      el.classList.add('is-up');
      table.inert = true;
      document.addEventListener('keydown', onKey);
      if (!byHand) return; // the preview's own hand leaves the focus and the speakers alone
      layer.focus({ preventScroll: true });
      f.sfx('paper');
    }

    function drop({ fade }) {
      const { layer } = up;
      up = null;
      el.classList.remove('is-up');
      table.inert = false;
      document.removeEventListener('keydown', onKey);
      if (!fade) { layer.remove(); return; }
      layer.classList.add('is-leaving');
      f.after(200, () => layer.remove());
    }

    function putBack(byHand = false) {
      if (!up) return;
      const { i, layer } = up;
      const hadFocus = document.activeElement === layer;
      drop({ fade: true });
      if (hadFocus) items[i].pick.focus({ preventScroll: true });
      if (byHand) f.sfx('paper');
    }

    function onKey(e) {
      if (e.key === 'Escape') putBack(true);
    }

    return {
      el,
      auto: [[1650, () => lift(0)], [3700, () => putBack()], [5000, () => f.finish('memories')]],
      destroy() {
        words.disconnect();
        document.removeEventListener('keydown', onKey);
      },
    };
  },
};
