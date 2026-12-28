/**
 * Step 3: the photos.
 *   photosStep
 *   coverRoll({ photos, onChange })   the photos in rows. The first one is the cover, every other one can take its
 *                                     place. The edit page after payment shows it too. Returns photosField's
 */
import { h } from '../../../core/dom.js';
import { getDraft } from '../../../core/store.js';
import { photosField } from '../../kit/fields.js';
import { toGift } from '../film/gift.js';
import { poster } from '../posters/index.js';
import { word } from './parts.js';

export function coverRoll({ photos, onChange }) {
  function beside(localId) {
    const text = h('p', { attrs: { tabindex: '-1' } });
    const button = word('Make it the cover', () => {
      photos.first('roll', localId);
      text.focus({ preventScroll: true }); // the button has gone
    });
    return {
      el: h('div', { class: 'sr-mk-shot' }, text, button),
      paint(photo, n) {
        text.textContent = n === 1 ? 'The cover, behind the title' : 'Comes later in the show';
        button.setAttribute('aria-label', `Make photo ${n} the cover`);
        button.hidden = n === 1;
      },
    };
  }
  return photosField({ photos, included: 'Added', beside, onChange });
}

export function photosStep({ photos, changed }) {
  const field = coverRoll({ photos, onChange: changed });
  // The card as it is without photos: a reason that has one already has no poster.
  const { cover, reasons } = toGift({ ...getDraft(), photos: [] });
  const painted = [...new Set([cover, ...reasons].map(({ scene }) => scene))].slice(0, 4);
  return {
    title: 'Add photos',
    sub: 'Up to five of the two of you. The first one is the cover.',
    body: h('div', { class: 'ck-step' }, field.el,
      h('div', { class: 'sr-mk-painted' },
        h('p', { text: 'No photos at hand? The card looks good without them. Where there is none, we hang one of our painted posters.' }),
        h('div', {}, painted.map((scene) => h('img', { src: poster(scene), attrs: { alt: '' } }))))),
    foot: () => (field.count() ? { label: 'Continue →' } : { label: 'Skip for now', later: true }),
    destroy: field.destroy,
  };
}
