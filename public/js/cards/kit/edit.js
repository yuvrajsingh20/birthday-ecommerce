/**
 * A card's photos after payment: the recaps' page for it (recap/edit.js) with the card's own places.
 *
 *   createCardEdit({ root, order, id, what, edit, onDone, onToast })
 *     edit   ({ card, photos, onChange }) => [[heading, field]]. card: what the buyer wrote; photos: createCardPhotos()
 */
import { createEdit } from '../../recap/edit.js';
import { createCardPhotos } from './photos.js';
import { readCard, saveCard } from './api.js';

export function createCardEdit({ root, order, id, what, edit, onDone, onToast }) {
  return createEdit({
    root,
    order,
    onDone,
    onToast,
    title: 'Change the photos',
    what,
    captions: true,
    read: readCard,
    save: saveCard,
    createPhotos: (options) => createCardPhotos({ ...options, id }),
    form: ({ recap: { card }, photos, onChange }) => ({
      parts: edit({ card, photos, onChange }),
      state: () => '', // only the photos can change
      missing: () => '',
      ready: () => Promise.resolve(),
      body: () => ({}),
    }),
  });
}
