/**
 * The invitation's preview, in place of the shared one (recap/preview.js; recap/flow.js calls both the same way): a
 * room hung with cloth in the chosen colour, a phone that plays the invitation, and beside it the five colours and
 * the two styles. The tabs show the three things a buyer gets.
 *
 *   createPreview({ root, draft, photos, config, onBack, onUnlock })
 *     draft    the raw draft; photos: createCardPhotos().toDraft(); config: the answer of /api/config (price)
 *     returns  { el, play(), pause(), busy(on), error(text), destroy() }
 */
import { h, fromHTML } from '../../core/dom.js';
import { getDraft, updateDraft } from '../../core/store.js';
import { BACK } from '../../recap/ready.js';
import { clean } from './copy.js';
import { canSave } from './files/save.js';
import { toGift } from './film/gift.js';
import { loadFilm } from './wizard/late.js';
import { coloursField, stylesField } from './wizard/look.js';
import { MARKS, THINGS } from './wizard/signs.js';

const KINDS = [
  { as: 'video', name: 'Video', use: 'for the family groups' },
  { as: 'poster', name: 'Poster', use: 'to send or to print' },
  { as: 'link', name: 'Link', use: 'with the map' }, // and the replies, if there is a number for them
];

export function createPreview({ root, draft, photos, config, onBack, onUnlock }) {
  const amount = Number(config && config.price && config.price.amount) || 149;
  let film = null;
  let tools = null; // what loadFilm() brings
  let as = KINDS[0].as;
  let held = false; // the buyer pressed pause
  let covered = false; // the pay sheet is open
  let working = false;
  let dead = false;

  const gift = () => toGift({ ...draft, ...clean(getDraft()), photos });

  /* ---------------------------------------------------------------- the phone */
  const round = (name, mark, onTap) => h('button', { class: `wm-disc is-${name}`, type: 'button', on: { click: onTap } }, fromHTML(MARKS[mark]));
  const again = round('again', 'replay', () => { if (film) film.restart(); hold(false); });
  const pause = round('pause', 'pause', () => hold(!held));
  again.setAttribute('aria-label', 'Play it from the beginning');
  const wait = h('div', { class: 'wm-wait' }, h('p', { text: 'Unfolding your invitation' }));
  const screen = h('div', { class: 'wm-phone__screen', attrs: { id: 'wm-screen', role: 'tabpanel' } }, wait, again, pause);

  function hold(on) {
    held = on;
    if (film && !covered) film[held ? 'pause' : 'play']();
    pause.replaceChildren(fromHTML(MARKS[held ? 'play' : 'pause']));
    pause.setAttribute('aria-label', held ? 'Play' : 'Pause');
  }

  let changes = 0;
  /** The film goes on in its old colours until the new drawings are made. It is a little paler meanwhile. */
  async function change() {
    if (!film) return;
    const mine = (changes += 1);
    screen.classList.add('is-changing');
    await film.change(gift());
    if (mine === changes) screen.classList.remove('is-changing');
  }

  function start() {
    if (film) film.destroy();
    changes += 1;
    screen.classList.remove('is-changing');
    film = tools.createFilm({ host: screen, gift: gift(), mode: 'preview', as });
    wait.remove(); // a film that changes its colours is a little see-through
    for (const disc of [again, pause]) { disc.hidden = as === 'poster'; screen.append(disc); }
    hold(false);
    if (covered) film.pause();
  }

  /* ---------------------------------------------------------------- video, poster, link */
  const tabs = KINDS.map(({ as: kind, name }) => h('button', {
    class: 'wm-tab', type: 'button', attrs: { role: 'tab', id: `wm-tab-${kind}`, 'aria-controls': 'wm-screen' }, text: name, on: { click: () => choose(kind) },
  }));
  const tablist = h('div', { class: 'wm-tabs', attrs: { role: 'tablist', 'aria-label': 'What you get' } }, tabs);
  tablist.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (KINDS.findIndex(({ as: kind }) => kind === as) + step + KINDS.length) % KINDS.length;
    choose(KINDS[next].as);
    tabs[next].focus({ preventScroll: true });
  });

  function choose(kind) {
    const other = kind !== as;
    as = kind;
    tabs.forEach((tab, i) => {
      const on = KINDS[i].as === as;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    screen.setAttribute('aria-labelledby', `wm-tab-${as}`);
    if (other && tools) start();
  }

  /* ---------------------------------------------------------------- the colours and the styles */
  const { colour, style, rsvpPhone } = clean(draft).card;
  let looks = null;
  let frame = 0;
  function pick(patch) {
    updateDraft({ card: { ...getDraft().card, ...patch } });
    el.dataset.colour = getDraft().card.colour;
    if (looks && patch.colour) looks.colour(patch.colour);
    // The film's drawings take a moment to be made. The room and the ring around the choice don't wait for them.
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(change); });
  }
  const colours = coloursField({ value: colour, onPick: (id) => pick({ colour: id }) });
  const left = h('div', { class: 'wm-side is-left' }, colours.el);
  const right = h('div', { class: 'wm-side is-right' });

  async function load() {
    try {
      tools = await loadFilm();
    } catch {
      if (!dead) wait.replaceChildren(h('p', { text: 'The preview didn\'t load. Is the internet there?' }), h('button', { class: 'wm-quiet', type: 'button', text: 'Load it again', on: { click: () => location.reload() } }));
      return;
    }
    if (dead) return;
    looks = stylesField({ styles: tools.STYLES, value: style, colour: getDraft().card.colour, onPick: (id) => pick({ style: id }) });
    right.append(looks.el);
    start();
  }

  /* ---------------------------------------------------------------- the sheet below, and the page */
  const next = h('button', { class: 'rk-btn wm-pay', type: 'button', on: { click: () => { if (!working) onUnlock(); } } }, h('span', { text: `Pay ₹${amount} & get all three` }));
  const problem = h('p', { class: 'wm-problem', attrs: { role: 'alert' } });
  const sheet = h('section', { class: 'wm-sheet', attrs: { 'aria-labelledby': 'wm-sheet-title' } },
    h('h1', { class: 'wm-sheet__title', attrs: { id: 'wm-sheet-title' }, text: 'Your invitation, three ways' }),
    h('ul', { class: 'wm-things' }, KINDS.map(({ as: kind, name, use }) => h('li', { class: 'wm-thing' }, fromHTML(THINGS[kind]), h('span', { class: 'wm-thing__name', text: name }), h('span', { class: 'wm-thing__use', text: kind === 'link' && rsvpPhone ? 'with map and replies' : use })))),
    h('p', { class: 'wm-sheet__later', text: canSave() ? 'You can change the details after payment.' : 'This app can\'t save files. After payment you can save them in Chrome or Safari.' }),
    next, problem,
    h('button', { class: 'wm-quiet', type: 'button', text: 'Not right yet? Go back', on: { click: () => onBack() } }));

  const el = h('main', { class: 'rk wm-pv', attrs: { 'aria-label': 'Preview', tabindex: '-1' }, dataset: { colour } },
    h('div', { class: 'wm-room' },
      h('header', { class: 'wm-top' }, h('button', { class: 'wm-back', type: 'button', attrs: { 'aria-label': 'Back to the steps' }, on: { click: () => onBack() } }, fromHTML(BACK)), tablist),
      h('div', { class: 'wm-stand' }, left, h('div', { class: 'wm-phone' }, screen), right)),
    sheet);
  root.appendChild(el);
  choose(as);
  hold(false);
  el.focus({ preventScroll: true });
  load();

  return {
    el,
    play() { covered = false; if (film && !held) film.play(); },
    pause() { covered = true; if (film) film.pause(); },
    /** Not `disabled`: the button keeps its focus, so closing the pay sheet can give it back. */
    busy(on) {
      working = Boolean(on);
      next.classList.toggle('is-busy', working);
      next.setAttribute('aria-busy', String(working));
      next.setAttribute('aria-disabled', String(working));
      if (!working) next.focus({ preventScroll: true });
    },
    error(text) { problem.textContent = text || ''; },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      if (film) film.destroy();
      el.remove();
    },
  };
}
