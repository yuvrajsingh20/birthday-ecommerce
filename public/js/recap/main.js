/**
 * The yearly recap maker (/yearly-recap/make): six short steps, a preview that plays itself in a
 * phone, then payment. A recap that is already paid for shows its link instead, and its photos and
 * song can still be changed (?edit=1 opens that straight away: the thank-you page links to it).
 */
import builderStrings from '../i18n/builder.js';
import filmStrings from '../i18n/film.js';
import recapBuilderStrings from '../i18n/recap-builder.js';
import recapStrings from '../i18n/recap.js';
import { getDraft, updateDraft } from '../core/store.js';
import { youtubeWatchUrl } from '../core/youtube.js';
import { MOMENTS, DEFAULT_LETTER, DEFAULT_WISHES, YEAR } from './copy.js';
import { SLOTS, ROLL, recapGift } from './film/gift.js';
import { createFilm } from './film/index.js';
import { runMaker } from './flow.js';
import { createRecapPhotos } from './photos.js';
import { createWizard } from './wizard.js';
import { createPreview } from './preview.js';
import { createReady, createDeleted } from './ready.js';
import { createEdit } from './edit.js';
import { recapForm } from './form.js';

/**
 * The first visit starts with a caption, a letter and wishes already written, to keep or replace. A
 * draft from the page before this one has a PIN step, a song by name and photos without places: it is
 * brought up to date here, so nothing in it holds up the payment.
 */
function startDraft() {
  const d = getDraft();
  if (d.started) return;
  const songUrl = youtubeWatchUrl(d.songUrl) || youtubeWatchUrl(`https://${d.songUrl}`) || '';
  updateDraft({
    started: true,
    lang: 'en',
    step: 1,
    pin: '',
    pinLength: 4,
    hint: '',
    songUrl,
    ...(songUrl ? {} : { songTitle: '', songArtist: '' }),
    photos: d.photos.map((p, i) => ({ ...p, slot: p.slot || SLOTS[i] || ROLL })),
    moments: MOMENTS.map((m, i) => d.moments[i] || m.options[0]),
    letter: d.letter || DEFAULT_LETTER,
    wishes: DEFAULT_WISHES.map((w, i) => d.wishes[i] || w),
  });
}

runMaker({
  title: 'Create a yearly recap',
  pageType: 'recap_builder',
  strings: [builderStrings, filmStrings, recapBuilderStrings, recapStrings],
  startDraft,
  createPhotos: createRecapPhotos,
  createWizard,
  createPreview({ draft, photos, ...options }) {
    const gift = recapGift({ ...draft, photos }, { preview: true });
    return createPreview({
      ...options,
      sign: '📸',
      ready: `${gift.recipient ? `${gift.recipient}'s` : 'Your'} ${YEAR} recap is ready`,
      film: (places) => createFilm({ ...places, gift, mode: 'preview' }),
    });
  },
  createReady: (options) => createReady({
    ...options,
    what: 'recap',
    edit: 'Add or edit photos and song',
    small: 'You can change the photos and the song from this browser.',
  }),
  createDeleted: (options) => createDeleted({ ...options, what: 'recap' }),
  createEdit: (options) => createEdit({ ...options, title: 'Photos and song', form: recapForm }),
});
