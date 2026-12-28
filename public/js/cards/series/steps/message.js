/** The hidden message: four sentences to choose from, with our film titles in them, and the posters of the chosen one. */
import { h } from '../../../core/dom.js';
import { SERIES_SECRETS } from '../../../core/cards.js';
import { getDraft } from '../../../core/store.js';
import { toGift } from '../film/gift.js';
import { poster } from '../posters/index.js';
import { setCard } from './parts.js';

export function messageField({ photos }) {
  const { group } = getDraft().card;
  /** The sentence as the film writes it, with the posters it hangs up there. */
  const partsOf = (id) => {
    const draft = getDraft();
    return toGift({ ...draft, card: { ...draft.card, secret: id }, photos: photos.toDraft() }).secret;
  };
  const films = h('div', { class: 'sr-mk-window', attrs: { 'aria-hidden': 'true' } });
  const show = (id) => films.replaceChildren(...partsOf(id).filter(({ film }) => film).map(({ scene }) => h('img', { src: poster(scene), attrs: { alt: '' } })));
  const choices = Array.from({ length: SERIES_SECRETS }, (_, i) => {
    const id = `${group}-${i + 1}`;
    const radio = h('input', { type: 'radio', attrs: { name: 'sr-secret', value: id }, on: { change: () => { setCard({ secret: id }); show(id); } } });
    radio.checked = id === getDraft().card.secret;
    return h('label', { class: 'sr-mk-secret' }, radio, h('span', {}, partsOf(id).map(({ film, text }) => (film ? h('b', { text: film }) : text))));
  });
  show(getDraft().card.secret);
  return h('div', { class: 'sr-mk-message' }, films, h('div', { class: 'sr-mk-secrets', attrs: { role: 'radiogroup', 'aria-label': 'The hidden message' } }, choices));
}
