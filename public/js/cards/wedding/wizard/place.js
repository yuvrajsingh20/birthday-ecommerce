/** Step 2: the day, the time, the place and the way there, and what to wear. */
import { h } from '../../../core/dom.js';
import { CARD_LIMITS, mapsLink } from '../../../core/cards.js';
import { textField } from '../../kit/fields.js';
import { LACK, dateNote, withDate } from '../copy.js';
import { dateField, timeField, remark, put } from './fields.js';

const MAX = CARD_LIMITS.wedding;
const NO_MAP = 'Leave it empty and the map button looks for the venue and the address.';
const BAD_MAP = 'That isn\'t a maps link. In Google Maps, open the place, tap Share, copy the link and paste it here.';

/**
 * The maps app shares the place's name, a line break and the link, and a one-line field drops the line break.
 * So the link may stand right behind a word.
 */
const linkIn = (text) => mapsLink(text) || mapsLink(text.replace(/https?:\/\//gi, ' $&'));

export function placeStep({ store, changed }) {
  const { card } = store.get();
  const aboutDate = remark(dateNote(card.date));
  const aboutMap = remark();
  const text = (key, label, options) => textField({
    label, value: card[key], max: MAX[key], ...options,
    onText: (words) => { put(store, { [key]: words }); changed(); },
  });

  const day = dateField({
    label: 'Wedding date', value: card.date,
    onDate(date) {
      store.set({ card: withDate(store.get().card, date) });
      aboutDate.say(dateNote(date));
      changed();
    },
  });
  const time = timeField({ value: card.time, onTime: (at) => { put(store, { time: at }); changed(); } });
  const venue = text('venue', 'Venue', { hint: 'Name of the place', required: true, attrs: { autocapitalize: 'words' } });
  const address = text('address', 'Address', { optional: true, hint: 'Street, area, city', attrs: { autocapitalize: 'words' } });
  const dress = text('dress', 'What to wear', { optional: true, hint: 'Indian formals', last: true });

  const map = textField({
    label: 'Google Maps link', optional: true, hint: 'Paste it here', value: card.map, max: MAX.map,
    attrs: { inputmode: 'url', autocapitalize: 'none', spellcheck: 'false' },
    onText(words) {
      const link = linkIn(words);
      put(store, { map: link || words });
      aboutMap.say(link === '' ? NO_MAP : link ? '' : BAD_MAP);
      map.input.setAttribute('aria-invalid', String(link === null));
      changed();
    },
  });
  // Once it is in, the field shows the link alone, without the place's name in front of it.
  map.input.addEventListener('change', () => { map.input.value = store.get().card.map; });
  aboutMap.say(!card.map ? NO_MAP : linkIn(card.map) ? '' : BAD_MAP);

  return {
    title: 'The day and the place',
    sub: 'A date and a venue are enough to begin with.',
    body: h('div', { class: 'wm-step' },
      h('div', { class: 'wm-group' }, h('div', { class: 'wm-pair is-when' }, day.el, time.el), aboutDate.el),
      venue.el, address.el,
      h('div', { class: 'wm-group' }, map.el, aboutMap.el),
      dress.el),
    lack: () => LACK.place(store.get()),
  };
}
