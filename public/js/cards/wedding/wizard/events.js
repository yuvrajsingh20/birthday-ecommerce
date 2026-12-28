/**
 * Step 3: the other celebrations. The words at the top add one; below, each has a slip of its own, and one slip at a
 * time is open. What is typed goes into the draft at once; the list is only built again when one is added or removed.
 */
import { h, fromHTML, cleanName } from '../../../core/dom.js';
import { CARD_LIMITS } from '../../../core/cards.js';
import { textField } from '../../kit/fields.js';
import { CELEBRATIONS, LACK, newEvent, dayShort, timeShort } from '../copy.js';
import { dateField, timeField, switchField, remark, enterMoves, put } from './fields.js';
import { SIGNS, MARKS } from './signs.js';

const MAX = CARD_LIMITS.wedding;
const GUESS = 'This day is our guess.';
const WEAR = { mehendi: 'Something green', haldi: 'Something yellow' };

const sign = (kind) => h('span', { class: 'wm-sign' }, fromHTML(SIGNS[kind]));

export function eventsStep({ store, changed }) {
  const events = () => store.get().card.events;
  const save = (list) => { put(store, { events: list }); changed(); };
  let open = -1; // which slip is open
  let slips = [];
  let removed = null; // the last one taken out, and where it was

  /* ---------------------------------------------------------------- the words that add one */
  const adds = CELEBRATIONS.map(({ kind, label }) => {
    const tick = h('span', { class: 'wm-add__tick' }, fromHTML(MARKS.check));
    const words = h('span', { text: label });
    const button = h('button', { class: 'wm-add', type: 'button', on: { click: () => choose(kind) } }, sign(kind), words, tick);
    return { kind, label, button };
  });
  const full = remark();

  function paintAdds() {
    const list = events();
    for (const { kind, label, button } of adds) {
      const used = list.some((event) => event.kind === kind);
      const again = used && kind !== 'other'; // it leads to its slip
      button.classList.toggle('is-used', used);
      button.disabled = list.length >= MAX.events && !again;
      button.setAttribute('aria-label', again ? `${label}, added. Go to it` : `Add ${label}`);
    }
    full.say(list.length >= MAX.events ? 'Six is as many as one invitation can hold.' : '');
  }

  function choose(kind) {
    const list = events();
    const at = kind === 'other' ? -1 : list.findIndex((event) => event.kind === kind);
    if (at >= 0) { goTo(at); return; }
    removed = null;
    save([...list, newEvent(kind, store.get().card)]);
    build();
    goTo(list.length);
  }

  /* ---------------------------------------------------------------- the slips */
  function slip(i) {
    const event = () => events()[i];
    const { kind } = event();
    const title = h('span', { class: 'wm-event__name' });
    const when = h('span', { class: 'wm-event__when' });
    const head = h('button', { class: 'wm-event__head', type: 'button', on: { click: () => (open === i ? fold() : goTo(i)) } },
      sign(kind), h('span', { class: 'wm-event__words' }, title, when), fromHTML(MARKS.chevron));
    const room = h('div', { class: 'wm-event__room' });
    const el = h('li', { class: 'wm-event' }, head, room);
    let name = null;

    function write(patch) {
      save(events().map((one, n) => (n === i ? { ...one, ...patch } : one)));
      paint();
    }
    function paint() {
      const { name: called, date, time } = event();
      title.textContent = called.trim() || 'Give it a name';
      title.classList.toggle('is-blank', !called.trim());
      when.textContent = [dayShort(date) || 'No day yet', timeShort(time)].filter(Boolean).join(', ');
    }

    function fields() {
      const now = event();
      const guess = remark(now.guess && now.date ? GUESS : '');
      name = textField({
        label: 'What is it called?', hint: 'Welcome dinner', value: now.name, max: MAX.event, required: true, attrs: { autocapitalize: 'words' },
        onText: (text) => write({ name: text }),
      });
      const day = dateField({ label: 'Day', value: now.date, onDate(date) { guess.say(''); write({ date, guess: false }); } });
      const time = timeField({ value: now.time, onTime: (at) => write({ time: at }) });
      const venue = textField({ label: 'Its venue', optional: true, hint: 'Name of the place', value: now.venue, max: MAX.venue, attrs: { autocapitalize: 'words' }, onText: (text) => write({ venue: text }) });
      const dress = textField({ label: 'What to wear', optional: true, hint: WEAR[kind] || 'Dancing shoes', value: now.dress, max: MAX.dress, last: true, onText: (text) => write({ dress: text }) });
      const same = switchField({
        label: 'Same venue as the wedding', small: store.get().card.venue.trim(), on: now.same,
        onSwitch(on) { write({ same: on }); venue.el.hidden = on; if (!on) venue.input.focus(); },
      });
      venue.el.hidden = now.same;
      return h('div', { class: 'wm-event__fields' },
        name.el,
        h('div', { class: 'wm-group' }, h('div', { class: 'wm-pair is-when' }, day.el, time.el), guess.el),
        same.el, venue.el, dress.el,
        h('div', { class: 'wm-event__foot' },
          h('button', { class: 'wm-quiet', type: 'button', text: 'Remove', attrs: { 'aria-label': `Remove ${now.name || 'this celebration'}` }, on: { click: () => remove(i) } }),
          h('button', { class: 'wm-quiet is-strong', type: 'button', text: 'Done', on: { click: () => { fold(); head.focus({ preventScroll: true }); } } })));
    }

    paint();
    return {
      el,
      head,
      open(on) {
        el.classList.toggle('is-open', on);
        head.setAttribute('aria-expanded', String(on));
        const was = room.firstChild;
        room.replaceChildren(...(on ? [fields()] : []));
        const tidy = cleanName(event().name);
        if (was && tidy !== event().name) write({ name: tidy });
      },
      name: () => name,
    };
  }

  const list = h('ol', { class: 'wm-events', on: { keydown: enterMoves } });
  const undo = h('p', { class: 'wm-undo', attrs: { role: 'status' } });

  function build() {
    slips = events().map((_, i) => slip(i));
    list.replaceChildren(...slips.map(({ el }) => el));
    open = -1;
    slips.forEach((one) => one.open(false));
    undo.replaceChildren(...(removed ? [`${removed.event.name.trim() || 'It'} is out. `, h('button', { class: 'wm-quiet', type: 'button', text: 'Put it back', on: { click: putBack } })] : []));
    paintAdds();
  }

  function fold() {
    if (slips[open]) slips[open].open(false);
    open = -1;
  }

  function unfold(i) {
    if (open === i) return;
    fold();
    slips[i].open(true);
    open = i;
  }

  /** The same after a tap: it comes into view and gets the focus. */
  function goTo(i) {
    unfold(i);
    const { el, head, name } = slips[i];
    // One of ours has its name already. A name of their own is the first thing to type.
    const first = events()[i].name.trim() ? head : name().input;
    first.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function remove(i) {
    removed = { event: events()[i], i };
    save(events().filter((_, n) => n !== i));
    build();
    const back = undo.querySelector('button');
    if (back) back.focus({ preventScroll: true });
  }

  function putBack() {
    const now = [...events()];
    now.splice(removed.i, 0, removed.event);
    const { i } = removed;
    removed = null;
    save(now);
    build();
    goTo(i);
  }

  const { date, venue } = store.get().card;
  build();
  const gap = events().findIndex((event) => !event.name.trim() || !event.date);
  if (gap >= 0) unfold(gap);

  return {
    title: 'What else is planned?',
    sub: 'Add what your guests should come to. Each gets its own day, time and place.',
    body: h('div', { class: 'wm-step' },
      h('div', { class: 'wm-adds', attrs: { role: 'group', 'aria-label': 'Add a celebration' } }, adds.map(({ button }) => button)),
      full.el, undo, list),
    lack: () => LACK.events(store.get()),
    skip: () => (events().length ? '' : 'No, just the wedding'),
    stale: () => { const now = store.get().card; return now.date !== date || now.venue !== venue; },
    leave: fold,
  };
}

/** For the head of a page that shows them in a line: 'Mehendi, Sangeet and 2 more'. */
export function eventNames(events) {
  const names = events.map(({ name }) => name.trim()).filter(Boolean);
  if (names.length <= 3) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}
