/**
 * What a buyer can still change after paying, in one card. "Save changes" puts the new version behind
 * the same link.
 *
 *   createEdit({ root, order, title, form, rollMax, captions, onDone, onToast }) -> { el, destroy() }
 *     order           core/store.js getOrder(): the gift's id and this browser's owner key
 *     form({ recap, photos, onChange })  the fields, which are not the same in every recap (form.js):
 *                     { parts: [[title, field]], state(), missing(), body(), ready() }
 *                       state()    everything but the photos, to see whether it was changed
 *                       missing()  why it can't be saved yet, or ''
 *                       body()     the same for the server; ready(): a promise to wait for before that
 *     rollMax         how many photos the roll takes
 *     captions        true when every photo has a caption of its own
 *     onDone()        saved, or left without saving
 *     onToast(text)
 *   The cards (js/cards/kit/edit.js) hand over more of their own:
 *     what            what the page calls it, instead of 'recap'
 *     read, save      (giftId, ownerKey[, body]) like readRecap and saveRecap (api.js)
 *     createPhotos    ({ onToast }) like createRecapPhotos (photos.js)
 */
import { h } from '../core/dom.js';
import { paths } from '../core/occasion.js';
import { createRecapPhotos } from './photos.js';
import { readRecap, saveRecap } from './api.js';
import { paidPage } from './ready.js';

/** The photos already in the recap; a new one is served from /u/ until it is saved. */
const isSaved = (photo) => photo.url.startsWith('/m/');

/** Another tab or phone changed the recap: the server doesn't know one of these photos any more. */
const isChanged = (err) => err.code === 'changed' || (err.reason === 'unknown' && /^photos\.\d+\.file$/.test(err.field));

function explain(err, what) {
  if (err.code === 'timeout') return 'That took too long. Please try again.';
  if (err.code === 'network') return 'No internet. Check your connection and try again.';
  if (err.code === 'photo_missing') return 'A new photo has expired. Please add it again.';
  if (isChanged(err)) return `This ${what} was changed somewhere else. Load it again, then make your changes.`;
  if (err.status === 410) return `This link has closed, so the ${what} can't be changed any more.`;
  if (err.status === 403 || err.status === 404) return `This ${what} can't be changed from this browser.`;
  if (err.status === 429) return 'Too many tries. Wait a few minutes and try again.';
  return 'Something went wrong. Please try again.';
}

export function createEdit({
  root, order, title, form: makeForm, rollMax, captions = false, onDone, onToast,
  what: called = 'recap', read = readRecap, save: send = saveRecap, createPhotos = createRecapPhotos,
}) {
  const page = paidPage(root, {
    title,
    sub: 'The link and the PIN stay the same.',
    onBack: () => { if (mayLeave()) leave(); },
  });
  const content = h('div');
  const save = h('button', { class: 'rk-btn', type: 'button', text: 'Save changes', on: { click: onSave } });
  const note = h('p', { class: 'rk-wz__note', attrs: { role: 'status' } });
  const again = h('button', { class: 'rk-btn is-line', type: 'button', text: 'Load it again', on: { click: load } });
  const foot = h('div', { class: 'rk-wz__foot' }, save, again, note);
  page.card.append(content, foot);

  let alive = true;
  let recap = null; // the server's last answer
  let photos = null;
  let form = null;
  let before = ''; // what() when the recap was loaded
  let working = '';
  let problem = null; // the last ApiError
  let tried = ''; // what() when it happened

  /* ---------------------------------------------------------------- the recap and its fields */
  function clearFields() {
    if (!form) return;
    for (const [, field] of form.parts) field.destroy();
    form = null;
    // Also ends the uploads that are still running.
    for (const m of photos.all) for (const it of [...m.items]) m.remove(it.localId);
  }

  async function load() {
    clearFields();
    recap = null;
    problem = null;
    content.replaceChildren(h('p', { class: 'rk-af__wait', text: `Loading your ${called}…` }));
    show();
    try {
      recap = await read(order.giftId, order.ownerKey);
    } catch (err) {
      if (!alive) return;
      problem = err;
      content.replaceChildren();
      show();
      return;
    }
    if (!alive) return;
    photos = createPhotos({ onToast, rollMax });
    photos.restore(recap.photos.map(({ file, url, w, h: high, slot, caption }) => ({ id: file, url, w, h: high, slot, caption })));
    form = makeForm({ recap, photos, onChange });
    before = what();
    content.replaceChildren(...form.parts.map(([heading, field]) => h('section', { class: 'rk-af__part' }, h('h2', { class: 'rk-af__h2', text: heading }), field.el)));
    show();
  }

  function onChange() {
    // A failed try is old news once something is changed, unless only loading again helps.
    if (problem && form && !isChanged(problem) && what() !== tried) problem = null;
    show();
  }

  const captionOf = (photo) => (captions ? { caption: photo.caption.trim() } : {});

  /** Everything that can be changed, to see whether it was. */
  const what = () => JSON.stringify([form.state(), photos.toDraft().map((p) => ({ id: p.id, slot: p.slot, ...captionOf(p) }))]);

  const unsaved = () => Boolean(form) && (photos.busy() || photos.failed() || what() !== before);

  /** Why it can't be saved yet, or ''. */
  const missing = () => form.missing() || (photos.failed() ? 'A photo didn\'t upload. Try it again or remove it.' : '');

  /* ---------------------------------------------------------------- saving */
  function show() {
    if (!alive) return;
    const lack = form ? missing() : '';
    save.hidden = !form || Boolean(problem && isChanged(problem));
    save.disabled = Boolean(lack) && !working;
    save.textContent = working || 'Save changes';
    save.classList.toggle('is-busy', Boolean(working));
    save.setAttribute('aria-busy', String(Boolean(working)));
    // Loading again helps when nothing was loaded, or when what was loaded is out of date.
    again.hidden = !problem || (form ? !isChanged(problem) : [403, 404, 410].includes(problem.status));
    note.textContent = lack || (problem ? explain(problem, called) : '');
    foot.hidden = !form && !problem;
  }

  function work(text) {
    working = text;
    content.inert = text === 'Saving…'; // what is typed now would be lost
    show();
  }

  const uploads = () => new Promise((resolve) => {
    if (!photos.busy()) { resolve(); return; }
    const off = photos.subscribe(() => { if (!photos.busy()) { off(); resolve(); } });
  });

  async function onSave() {
    if (working) return;
    problem = null;
    if (photos.busy()) {
      work('Waiting for your photos…');
      await uploads();
      if (!alive) return;
      if (missing()) { work(''); return; }
    }
    work('Saving…');
    try {
      await form.ready();
      if (!alive) return;
      await send(order.giftId, order.ownerKey, body());
    } catch (err) {
      if (alive && err.code === 'photo_missing') await dropExpired();
      if (!alive) return;
      problem = err;
      tried = what();
      work('');
      return;
    }
    if (!alive) return;
    onToast('Saved. The link shows the new version.');
    leave();
  }

  function body() {
    return {
      ...form.body(),
      had: recap.photos.map((p) => p.file), // so a photo added in another tab is never deleted unseen
      photos: photos.toDraft().map((p) => (isSaved(p)
        ? { file: p.id, slot: p.slot, ...captionOf(p) }
        : { uploadId: p.id, ext: p.url.split('.').pop(), w: p.w, h: p.h, slot: p.slot, ...captionOf(p) })),
    };
  }

  /** Uploads are kept for some days only. Takes out the ones that are gone, so that saving works again. */
  function dropExpired() {
    return Promise.all(photos.all.flatMap((m) => m.items.filter((it) => !isSaved(it)).map(async (it) => {
      const res = await fetch(it.url, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
      if (res && (res.status === 404 || res.status === 410)) m.remove(it.localId);
    })));
  }

  /* ---------------------------------------------------------------- keys and drops */
  // Enter goes to the next text field; after the last one it puts a phone's keyboard away.
  content.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || !e.target.matches('input[type="text"]')) return;
    const inputs = [...content.querySelectorAll('input[type="text"]')];
    const next = inputs[inputs.indexOf(e.target) + 1];
    if (next) next.focus();
    else e.target.blur();
  });
  // A photo dropped beside its place would open in this tab instead of the page.
  for (const type of ['dragover', 'drop']) {
    page.el.addEventListener(type, (e) => {
      if (e.defaultPrevented || !e.dataTransfer || !e.dataTransfer.types.includes('Files') || e.target.matches('input[type="file"]')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'none';
    });
  }

  /* ---------------------------------------------------------------- leaving */
  const mayLeave = () => !unsaved() || window.confirm('Leave without saving your changes?');

  // The page has its own history entry, so the phone's Back closes it and asks the same question.
  // The maker's address with ?edit=1 brings it back after a reload, also when a card's thank-you page has opened it.
  const addEntry = () => { try { history.pushState({ recapEdit: true }, '', `${paths().create}?edit=1`); } catch { /* Back leaves the page */ } };
  if (!(history.state && history.state.recapEdit)) {
    if (location.search && location.pathname !== '/thank-you') history.replaceState(history.state, '', location.pathname);
    addEntry();
  }

  function onPop() {
    if (mayLeave()) leave({ popped: true });
    else addEntry();
  }
  function onUnload(e) {
    if (!unsaved()) return;
    e.preventDefault();
    e.returnValue = '';
  }
  window.addEventListener('popstate', onPop);
  window.addEventListener('beforeunload', onUnload);

  function leave({ popped = false } = {}) {
    destroy();
    if (!popped && history.state && history.state.recapEdit) history.back();
    onDone();
  }

  function destroy() {
    if (!alive) return;
    alive = false;
    window.removeEventListener('popstate', onPop);
    window.removeEventListener('beforeunload', onUnload);
    clearFields();
    page.destroy();
  }

  load();
  return { el: page.el, destroy };
}
