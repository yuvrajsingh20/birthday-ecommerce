/**
 * The year's photos, each with its caption beside it: the recaps' photo field (../fields.js) as a list of
 * rows. The maker's fifth step and the page after payment show the same one.
 *
 *   tracksField({ roll, onChange() }) -> { el, count() uploaded or uploading, destroy() }
 *     roll   the photo manager of createRecapPhotos (../photos.js)
 */
import { h, clipChars } from '../../core/dom.js';
import { limitText, rollField } from '../fields.js';
import { LIMITS, TRACK_HINTS } from './copy.js';

export function tracksField({ roll, onChange = () => {} }) {
  function captionOf(localId) {
    const { caption } = roll.items.find((photo) => photo.localId === localId);
    const input = h('input', { class: 'rk-input is-small', type: 'text', attrs: { autocomplete: 'off', enterkeyhint: 'next' } });
    input.value = clipChars(caption, LIMITS.track);
    limitText(input, LIMITS.track, (text) => {
      roll.setCaption(localId, text); // kept with the photo, so it may still be on its way up
      onChange();
    });
    return {
      el: h('label', { class: 'mt-track' }, h('span', { class: 'mt-track__label', text: 'Caption (optional)' }), input),
      // The text itself is never painted again: that would move the cursor of whoever is typing it.
      paint(photo, n) {
        input.placeholder = `e.g. ${TRACK_HINTS[n - 1]}`;
        input.setAttribute('aria-label', `Caption (optional) for photo ${n}`);
      },
    };
  }

  return rollField({
    roll,
    max: LIMITS.roll,
    ask: 'Choose a photo, or just drop it here',
    included: '📸 Included',
    beside: captionOf,
    onChange,
  });
}
