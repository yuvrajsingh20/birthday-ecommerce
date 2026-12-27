/**
 * The mixtape maker (/mixtape-recap/make): six short steps, a preview that plays itself in a phone, then
 * payment. It works like the yearly recap's (../main.js), with its own steps and film. A mixtape that is
 * already paid for shows its link instead, and its photos and their captions can still be changed
 * (?edit=1 opens that straight away: the thank-you page links to it).
 */
import builderStrings from '../../i18n/builder.js';
import filmStrings from '../../i18n/film.js';
import recapBuilderStrings from '../../i18n/recap-builder.js';
import recapStrings from '../../i18n/recap.js';
import mixtapeStrings from '../../i18n/mixtape.js';
import { getDraft, updateDraft } from '../../core/store.js';
import { runMaker } from '../flow.js';
import { createRecapPhotos } from '../photos.js';
import { createPreview } from '../preview.js';
import { createReady, createDeleted } from '../ready.js';
import { createEdit } from '../edit.js';
import { GROUPS, LIMITS, offer } from './copy.js';
import { createFilm } from './film/index.js';
import { mixtapeGift } from './film/gift.js';
import { mixtapeForm } from './form.js';
import { createWizard } from './wizard.js';

/** The first visit starts with captions, a letter and a list already written, to keep or replace. */
function startDraft() {
  if (getDraft().started) return;
  const [{ id: group }] = GROUPS;
  const { moments, letters, items } = offer({ group, recipient: getDraft().recipient });
  updateDraft({
    started: true,
    lang: 'en',
    step: 1,
    pinLength: 4,
    group,
    moments: moments.map(({ options }) => options[0]),
    letter: letters[0].letters[0],
    wishes: items.slice(0, 3),
  });
}

runMaker({
  title: 'Create a mixtape recap',
  pageType: 'mixtape_builder',
  strings: [builderStrings, filmStrings, recapBuilderStrings, recapStrings, mixtapeStrings],
  startDraft,
  createPhotos: (options) => createRecapPhotos({ ...options, rollMax: LIMITS.roll }),
  createWizard,
  createPreview({ draft, photos, ...options }) {
    const gift = mixtapeGift({ ...draft, photos }, { preview: true });
    return createPreview({
      ...options,
      sign: '📼',
      ready: `${gift.recipient ? `${gift.recipient}'s` : 'Your'} mixtape recap is ready`,
      film: ({ host }) => createFilm({ host, gift, mode: 'preview' }),
    });
  },
  createReady: (options) => createReady({
    ...options,
    what: 'mixtape recap',
    edit: 'Add or edit photos',
    small: 'You can change the photos and their captions from this browser.',
  }),
  createDeleted: (options) => createDeleted({ ...options, what: 'mixtape recap' }),
  createEdit: (options) => createEdit({ ...options, title: 'Photos and captions', form: mixtapeForm, rollMax: LIMITS.roll, captions: true }),
});
