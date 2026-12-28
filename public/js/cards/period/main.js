/** The maker page (kit/flow.js). */
import { runCard } from '../kit/flow.js';
import { photosField } from '../kit/fields.js';
import * as copy from './copy.js';
import { createWizard } from './wizard.js';
import { createFilm } from './film/index.js';
import { toGift } from './film/gift.js';

runCard({
  id: 'period',
  title: 'Create a period card',
  what: 'card',
  copy,
  createWizard,
  createFilm,
  toGift,
  edit: ({ card, photos, onChange }) => [['Your photos', photosField({ photos, ask: 'Choose up to four photos', hints: copy.offer(card.who).captions, onChange })]],
});
