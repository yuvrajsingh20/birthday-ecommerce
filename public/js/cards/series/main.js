/** The series card's maker page (kit/flow.js). */
import { runCard } from '../kit/flow.js';
import { SERIES_NAME } from '../../core/cards.js';
import * as copy from './copy.js';
import { createWizard } from './wizard.js';
import { createFilm } from './film/index.js';
import { toGift } from './film/gift.js';
import { coverRoll } from './steps/photos.js';
import { reasonPhotos } from './steps/reasons.js';

runCard({
  id: 'series',
  title: `Create a ${SERIES_NAME} card`,
  what: `${SERIES_NAME} card`,
  copy,
  createWizard,
  createFilm,
  toGift,
  edit: ({ card, photos, onChange }) => [
    ['The cover and your other photos', coverRoll({ photos, onChange })],
    ['A photo for a reason', reasonPhotos({ card, photos, onChange })],
  ],
});
