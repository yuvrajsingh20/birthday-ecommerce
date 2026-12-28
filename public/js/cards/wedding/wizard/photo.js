/** Step 5: one photo of the couple. It stands in an arch on the page "Meet us" (kit/fields.js has the field). */
import { h } from '../../../core/dom.js';
import { photoField } from '../../kit/fields.js';

export function photoStep({ photos, changed }) {
  const couple = photos.field('couple');
  const field = photoField({ photos, name: 'couple', label: 'A photo of the two of you', tall: true, onChange: changed });
  return {
    title: 'A photo of the two of you',
    sub: 'It goes into the arch on the page where guests meet you.',
    body: h('div', { class: 'wm-step wm-arch' }, field.el,
      h('p', { class: 'wm-plain', text: 'Upright photos fill it best. Without one, your initials stand there in a ring of flowers.' })),
    lack() {
      if (couple.failed()) return 'The photo didn\'t upload. Tap it to try again, or remove it.';
      return couple.busy() ? 'Your photo is on its way up.' : '';
    },
    skip: () => (couple.items.length ? '' : 'Do this later'),
    destroy: field.destroy,
  };
}
