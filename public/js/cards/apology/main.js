/** The apology card's maker page (kit/flow.js). */
import { runCard } from '../kit/flow.js';
import { photosField } from '../kit/fields.js';
import * as copy from './copy.js';
import { CAPTIONS, createWizard } from './wizard.js';
import { createFilm } from './film/index.js';
import { toGift } from './film/gift.js';

runCard({
  id: 'apology',
  title: 'Create an apology card',
  what: 'apology card',
  copy,
  createWizard,
  createFilm,
  toGift,
  edit: ({ photos, onChange }) => [['Your photos', photosField({ photos, hints: CAPTIONS, onChange })]],
});
