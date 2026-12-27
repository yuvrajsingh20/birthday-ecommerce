/**
 * A message in photos: a red digital camera. Its screen says "Our 2026", goes through the film roll
 * and stops at "END OF ROLL".
 */
import { h, fromHTML } from '../../../core/dom.js';
import { YEAR } from '../../copy.js';
import { photoImg } from '../photo.js';
import { HEART_PRINTS } from '../samples.js';

/* The preview's rhythm: the start picture, each photo, the end of the roll. */
const START_MS = 1500;
const PHOTO_MS = 1500;
const END_MS = 1000;

/* Drawn on 80×50 and 40×40 grids. */
const BOW = '<svg class="rf-camera-bow" viewBox="0 0 80 50" aria-hidden="true"><path d="M36.5 23 24.6 45.8l8 3.4L41.5 25zM43.5 23l11.9 22.8-8 3.4L38.5 25z"/><path d="M39 21.5C32 10.5 17 1.5 10.5 8 5 13.5 8.5 26.5 17 28.3c8.5 1.7 16-2.3 22-6.8zM41 21.5C48 10.5 63 1.5 69.5 8c5.5 5.5 2 18.5-6.5 20.3-8.5 1.7-16-2.3-22-6.8z"/><rect x="34.6" y="15.2" width="10.8" height="11.6" rx="4.8"/></svg>';
const CHARM = '<svg class="rf-camera-charm" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 36.8C13.5 31.5 8 26.3 8 19.2c0-4.4 3-7.9 6.8-7.9 2.3 0 4.2 1.3 5.2 3.4 1-2.1 2.9-3.4 5.2-3.4 3.8 0 6.8 3.5 6.8 7.9 0 7.1-5.5 12.3-12 17.6z"/><path d="M11.8 19.8c-.5-3 .8-5.4 2.9-5.7 1.5-.2 2.5.9 2.1 2.4-.4 1.7-2.4 2-3.1 3.7-.4 1.1-1.7.9-1.9-.4z"/></svg>';
const BATTERY = '<svg class="rf-camera-battery" viewBox="0 0 16 9" aria-hidden="true"><rect x=".6" y=".6" width="13" height="7.8" rx="1.8" fill="none" stroke="#fff" stroke-width="1.1"/><rect x="2.2" y="2.2" width="8.8" height="4.6" rx=".5" fill="#fff"/><path d="M14.3 3.2h1.2v2.6h-1.2z" fill="#fff"/></svg>';
const ARROW = '<svg viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0l10 5L0 10z" fill="currentColor"/></svg>';

export default {
  id: 'camera',
  create(f) {
    const { roll } = f.gift;
    const end = roll.length + 1;
    let at = -1; // 0 the start picture, 1 to n the photos, then the end of the roll

    // Asked for right away, so that none of them is still loading when its turn comes.
    const photos = roll.map((p, i) => photoImg(p.url, { attrs: { alt: `Photo ${i + 1} of ${roll.length}`, decoding: 'sync' }, instead: HEART_PRINTS[1].url }));
    const screen = h('div', { class: 'rf-camera-screen', attrs: { 'aria-live': f.preview ? null : 'polite' } });
    const number = h('span');
    const info = h('div', { class: 'rf-camera-info', attrs: { 'aria-hidden': 'true' } }, h('span', { class: 'rf-camera-file' }, fromHTML(ARROW), number), fromHTML(BATTERY));

    function page(i) {
      if (i === 0) return h('p', { class: 'rf-camera-page is-start', text: `Our ${YEAR}` });
      if (i < end) return h('div', { class: 'rf-camera-page' }, photos[i - 1]);
      return h('p', { class: 'rf-camera-page is-end' }, h('b', { text: 'END OF ROLL' }), `${roll.length} ${roll.length === 1 ? 'memory' : 'memories'} · ${YEAR}`);
    }

    function show(i) {
      if (i === at) return;
      at = i;
      screen.replaceChildren(page(i)); // a new page each time: it flashes in
      info.hidden = i === 0 || i === end;
      number.textContent = `100-${String(i).padStart(4, '0')}`;
    }

    /** After the end the roll starts again; before the first photo there is only the start picture. */
    function step(by) {
      const to = at + by;
      if (to < 0) return;
      f.sfx('tap');
      show(to > end ? Math.min(1, end) : to);
    }

    const button = (name, label, onClick, ...inside) => h('button', { class: `rf-camera-${name}`, type: 'button', attrs: { 'aria-label': label }, on: { click: onClick } }, ...inside);
    const back = () => step(-1);
    const next = () => step(1);
    const camera = h('div', { class: 'rf-camera-body' },
      h('i', { class: 'rf-camera-shutter' }),
      h('i', { class: 'rf-camera-finder' }),
      h('i', { class: 'rf-camera-light' }),
      h('div', { class: 'rf-camera-lcd' },
        screen,
        info,
        button('half is-left', 'Previous memory', back),
        button('half is-right', 'Next memory', next)),
      h('div', { class: 'rf-camera-zoom', attrs: { 'aria-hidden': 'true' } }, h('span', { text: 'W' }), h('span', { text: 'T' })),
      h('div', { class: 'rf-camera-pad' },
        button('key is-up', 'Previous photo in this moment', back, fromHTML(ARROW)),
        button('key is-left', 'Previous memory', back, fromHTML(ARROW)),
        button('ok', 'Show or hide the caption', () => { f.sfx('tap'); info.classList.toggle('is-off'); }, 'OK'),
        button('key is-right', 'Next memory', next, fromHTML(ARROW)),
        button('key is-down', 'Next photo in this moment', next, fromHTML(ARROW))),
      h('span', { class: 'rf-camera-menu', text: 'MENU', attrs: { 'aria-hidden': 'true' } }),
      h('i', { class: 'rf-camera-gloss' }),
      fromHTML(BOW),
      fromHTML(CHARM));

    show(0);
    // The start picture goes away by itself; from there the recipient turns the photos.
    if (!f.preview) f.after(START_MS, () => { if (at === 0) show(1); });

    return {
      el: [
        f.head({ eyebrow: 'A message for you · in photos', title: ['Moments I never want to ', { em: 'forget' }] }),
        camera,
        f.nav({ next: 'Back to surprises ✓', onNext: () => f.finish('message'), onBack: () => f.go('letter', 'back'), backLabel: 'Go back' }),
      ],
      /** From wherever the screen is: a pause goes on with the next photo, and nobody is pulled back. */
      auto() {
        const list = [];
        let ms = 0;
        for (let i = at; i < end; i += 1) {
          ms += i === 0 ? START_MS : PHOTO_MS;
          const to = i + 1;
          list.push([ms, () => { if (at < to) show(to); }]);
        }
        list.push([ms + END_MS, () => f.finish('message')]);
        return list;
      },
    };
  },
};
