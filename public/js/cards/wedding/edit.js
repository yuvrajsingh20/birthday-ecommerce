/**
 * Everything in an invitation can still be changed after paying: the five steps of the maker, filled in, and its
 * look. Each is a row that says what is in it now. One row is open at a time, and "Save changes" is always in sight.
 *
 *   createEdit({ root, order, onDone, onToast }) -> { el, destroy() }
 *     order       core/store.js getOrder(): the gift's id and this browser's owner key
 *     onDone()    saved, or left without saving
 *
 * The steps write into a copy in memory: a new invitation that is half written in this browser stays as it is.
 * The rules for saving, for errors and for the browser's Back are those of recap/edit.js.
 */
import { h, fromHTML } from '../../core/dom.js';
import { CARDS, phoneText } from '../../core/cards.js';
import { getOrder, setOrder } from '../../core/store.js';
import { paidPage } from '../../recap/ready.js';
import { readCard, saveCard, photosBody } from '../kit/api.js';
import { createCardPhotos } from '../kit/photos.js';
import { LACK, fill, clean, dayShort, timeShort } from './copy.js';
import { COLOURS } from './film/colours.js';
import { namesStep } from './wizard/names.js';
import { placeStep } from './wizard/place.js';
import { eventsStep, eventNames } from './wizard/events.js';
import { replyStep } from './wizard/reply.js';
import { photoStep } from './wizard/photo.js';
import { lookStep } from './wizard/look.js';
import { enterMoves } from './wizard/fields.js';
import { MARKS } from './wizard/signs.js';

const listed = (...parts) => parts.filter(Boolean).join(', ');

/** what: the part of an invitation a row changes. now: the same in words. */
const PARTS = [
  { id: 'names', title: 'Names', step: namesStep, what: ({ sender, recipient, card }) => [sender, recipient, card.line], now: ({ sender, recipient }) => `${sender} & ${recipient}` },
  { id: 'place', title: 'Day and place', step: placeStep, what: ({ card }) => [card.date, card.time, card.venue, card.address, card.map, card.dress], now: ({ card }) => listed(dayShort(card.date), timeShort(card.time), card.venue) },
  { id: 'events', title: 'Other celebrations', step: eventsStep, what: ({ card }) => card.events, now: ({ card }) => eventNames(card.events) || 'Just the wedding' },
  { id: 'reply', title: 'Replies', step: replyStep, what: ({ card }) => [card.rsvpName, card.rsvpPhone], now: ({ card }) => listed(card.rsvpName, phoneText(card.rsvpPhone)) || 'Nobody yet' },
  { id: 'photo', title: 'Photo', step: photoStep, what: (_, photos) => photos.toDraft().map(({ id }) => id), now: (_, photos) => (photos.field('couple').items.length ? 'The two of you' : 'None yet') },
  { id: 'look', title: 'Colour and style', step: lookStep, what: ({ card }) => [card.colour, card.style], now: ({ card }) => `${COLOURS[card.colour].label}, ${card.style === 'palace' ? 'Palace' : 'Jhoola'}` },
];

/** Another tab or phone changed the invitation: the server doesn't know its photo any more. */
const isChanged = (err) => err.code === 'changed' || (err.reason === 'unknown' && /^photos\.\d+\.file$/.test(err.field));

function explain(err) {
  if (err.code === 'timeout') return 'That took too long. Please try again.';
  if (err.code === 'network') return 'No internet. Check your connection and try again.';
  if (err.code === 'photo_missing') return 'The new photo has expired. Please add it again.';
  if (isChanged(err)) return 'This invitation was changed somewhere else. Load it again, then make your changes.';
  if (err.status === 410) return 'This link has closed, so the invitation can\'t be changed any more.';
  if (err.status === 403 || err.status === 404) return 'This invitation can\'t be changed from this browser.';
  if (err.status === 429) return 'Too many tries. Wait a few minutes and try again.';
  return 'Something went wrong. Please try again.';
}

export function createEdit({ root, order, onDone, onToast }) {
  const page = paidPage(root, {
    title: 'Change the details',
    sub: 'The link stays the same. Your guests see the new version as soon as you save.',
    onBack: () => { if (mayLeave()) leave(); },
  });
  page.el.classList.add('wm-edit');
  const content = h('div', { class: 'wm-rows' });
  const save = h('button', { class: 'rk-btn', type: 'button', on: { click: onSave } });
  const note = h('p', { class: 'rk-wz__note', attrs: { role: 'status' } });
  const again = h('button', { class: 'rk-btn is-line', type: 'button', text: 'Load it again', on: { click: load } });
  const foot = h('div', { class: 'rk-wz__foot' }, save, again, note);
  page.card.append(content, foot);

  let alive = true;
  let data = null; // the invitation as it is being changed
  let photos = null;
  let rows = [];
  let had = []; // the photos it had when it was loaded
  let rev = ''; // and what stood in it then: the server refuses to put old words over newer ones
  let before = []; // what() of every row then
  let working = '';
  let problem = null; // the last ApiError
  let tried = ''; // the state it happened with

  const store = { get: () => data, set(patch) { data = { ...data, ...patch }; } };

  /* ---------------------------------------------------------------- the invitation and its rows */
  const states = () => { const now = clean(data); return PARTS.map(({ what }) => JSON.stringify(what(now, photos))); };
  const lacks = ({ id, view }) => (id === 'photo' ? (view ? view.lack() : '') : LACK[id] ? LACK[id](data) : '');

  function row(part) {
    const now = h('span', { class: 'wm-row__now' });
    const room = h('div', { class: 'wm-row__room', attrs: { id: `wm-row-${part.id}` } });
    const head = h('button', { class: 'wm-row__head', type: 'button', attrs: { 'aria-controls': room.id }, on: { click: () => open(one.view ? null : one) } },
      h('span', { class: 'wm-row__words' }, h('span', { class: 'wm-row__title', text: part.title }), now), h('span', { class: 'wm-row__new', text: 'Changed' }), fromHTML(MARKS.chevron));
    const el = h('section', { class: 'wm-row' }, h('h2', {}, head), room);
    const one = {
      ...part, el, head, room, view: null,
      paint(changed) {
        const lack = lacks(one);
        now.textContent = lack || part.now(clean(data), photos);
        el.classList.toggle('is-new', changed);
        el.classList.toggle('is-bad', Boolean(lack));
      },
    };
    return one;
  }

  function shut(one) {
    if (!one.view) return;
    if (one.view.leave) one.view.leave();
    if (one.view.destroy) one.view.destroy();
    one.view = null;
    one.room.replaceChildren();
    one.el.classList.remove('is-open');
    one.head.setAttribute('aria-expanded', 'false');
  }

  function open(one) {
    for (const other of rows) shut(other);
    if (one) {
      one.view = one.step({ store, photos, changed: show });
      one.room.append(one.view.body);
      one.el.classList.add('is-open');
      one.head.setAttribute('aria-expanded', 'true');
      one.el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    show();
  }

  function clearFields() {
    for (const one of rows) shut(one);
    rows = [];
    // Also ends an upload that is still running.
    if (photos) for (const manager of photos.all) for (const it of [...manager.items]) manager.remove(it.localId);
    photos = null;
    data = null;
  }

  async function load() {
    clearFields();
    problem = null;
    content.replaceChildren(h('p', { class: 'rk-af__wait', text: 'Loading your invitation' }));
    show();
    let saved;
    try {
      saved = await readCard(order.giftId, order.ownerKey);
    } catch (err) {
      if (!alive) return;
      problem = err;
      content.replaceChildren();
      show();
      return;
    }
    if (!alive) return;
    data = { recipient: saved.recipient, sender: saved.sender, ...fill(saved) };
    had = saved.photos.map(({ file }) => file);
    rev = saved.rev;
    photos = createCardPhotos({ id: 'wedding', onToast });
    photos.restore(saved.photos.map(({ file, url, w, h: high, slot, caption }) => ({ id: file, url, w, h: high, slot, caption })));
    photos.subscribe(show);
    before = states();
    rows = PARTS.map(row);
    for (const { head } of rows) head.setAttribute('aria-expanded', 'false');
    content.replaceChildren(...rows.map(({ el }) => el));
    show();
  }

  /* ---------------------------------------------------------------- saving */
  const isNew = () => { const now = states(); return rows.map((_, i) => now[i] !== before[i]); };
  const unsaved = () => Boolean(data) && (photos.busy() || photos.failed() || isNew().some(Boolean));

  function show() {
    if (!alive) return;
    let lack = '';
    let some = false;
    if (data && rows.length) {
      const changed = isNew();
      rows.forEach((one, i) => one.paint(changed[i]));
      lack = rows.map(lacks).find(Boolean) || (photos.failed() ? 'The photo didn\'t upload. Try it again or remove it.' : '');
      some = changed.some(Boolean) || photos.busy();
      // A failed try is old news once something is changed, unless only loading again helps.
      if (problem && !isChanged(problem) && JSON.stringify(states()) !== tried) problem = null;
    }
    const uploading = photos && photos.busy();
    if (uploading && lack === 'Your photo is on its way up.') lack = '';
    save.hidden = !data || Boolean(problem && isChanged(problem));
    save.disabled = !working && (Boolean(lack) || !some);
    const label = working || 'Save changes';
    if (save.textContent !== label) save.textContent = label; // written again under the finger, Safari would lose the tap
    save.classList.toggle('is-busy', Boolean(working));
    save.setAttribute('aria-busy', String(Boolean(working)));
    // Loading again helps when nothing was loaded, or when what was loaded is out of date.
    again.hidden = !problem || (data ? !isChanged(problem) : [403, 404, 410].includes(problem.status));
    const words = lack || (problem ? explain(problem) : data && !some ? `Nothing is changed yet.${rows.some(({ view }) => view) ? '' : ' Tap a line to open it.'}` : '');
    if (note.textContent !== words) note.textContent = words;
    note.classList.toggle('is-calm', !lack && !problem);
    foot.hidden = !data && !problem;
  }

  function work(text) {
    working = text;
    content.inert = text === 'Saving'; // what is typed now would be lost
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
      work('Waiting for your photo');
      await uploads();
      if (!alive) return;
      if (photos.failed()) { work(''); return; }
    }
    work('Saving');
    try {
      const { recipient, sender, card } = clean(data);
      await saveCard(order.giftId, order.ownerKey, { recipient, sender, card, photos: photosBody(photos.toDraft()), had, rev });
      const stored = getOrder();
      if (stored && stored.giftId === order.giftId) setOrder({ ...stored, recipient });
    } catch (err) {
      if (alive && err.code === 'photo_missing') await dropExpired();
      if (!alive) return;
      problem = err;
      tried = JSON.stringify(states());
      work('');
      return;
    }
    if (!alive) return;
    onToast('Saved. The link shows the new version.');
    leave();
  }

  /** An upload is kept for some days only. Takes out one that is gone, so that saving works again. */
  function dropExpired() {
    return Promise.all(photos.all.flatMap((manager) => manager.items.filter(({ url }) => !url.startsWith('/m/')).map(async ({ url, localId }) => {
      const res = await fetch(url, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
      if (res && (res.status === 404 || res.status === 410)) manager.remove(localId);
    })));
  }

  /* ---------------------------------------------------------------- keys and drops */
  content.addEventListener('keydown', enterMoves);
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

  // The page has its own history entry, so the phone's Back closes it and asks the same question. Its address is
  // the maker's, also after the thank-you page: that is where a reload finds it again (recap/flow.js).
  const addEntry = () => { try { history.pushState({ recapEdit: true }, '', `${CARDS.wedding.create}?edit=1`); } catch { /* Back leaves the page */ } };
  if (!(history.state && history.state.recapEdit)) {
    if (new URLSearchParams(location.search).get('edit')) history.replaceState(history.state, '', location.pathname);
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
