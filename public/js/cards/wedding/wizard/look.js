/**
 * The look of an invitation: five colours as pieces of silk, two styles as small pictures. The preview has them
 * beside its phone, the page that changes an invitation later in a section of its own. Real radio buttons, both.
 *
 *   coloursField({ value, onPick(id) })             { el }
 *   stylesField({ styles, value, colour, onPick(id) })
 *     styles     late.js STYLES. It comes with all the drawings, so the page loads it when it needs it
 *     returns { el, colour(id) }: the pictures in another colour
 *   lookStep({ store, changed })                    both, as a step
 */
import { h, fromHTML } from '../../../core/dom.js';
import { WEDDING_COLOURS, WEDDING_STYLES } from '../../../core/cards.js';
import { COLOURS } from '../film/colours.js';
import { loadFilm } from './late.js';

let groups = 0;

/** A piece of silk with a woven gold border, folded once: light runs over it from the upper left. */
const silk = ({ main, deep, bright, gold, goldDeep, goldPale }) => `<svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <path d="M0 0h40v40H0z" fill="${main}"/><path d="M0 0h25L0 25z" fill="${bright}"/><path d="M0 7L7 0h5L0 12z" fill="#fff" opacity=".28"/><path d="M40 8v14L22 40H8z" fill="${deep}" opacity=".55"/>
  <path d="M40 17v13L30 40H17z" fill="${gold}"/><path d="M40 17v2.6L19.6 40H17z" fill="${goldPale}"/><path d="M40 27.4V30L30 40h-2.6z" fill="${goldDeep}"/>
  <path d="M35 24.5l1.7 1.7-1.7 1.7-1.7-1.7zM29.6 29.9l1.7 1.7-1.7 1.7-1.7-1.7zM24.2 35.3l1.7 1.7-1.7 1.7-1.7-1.7z" fill="${goldPale}"/></svg>`;

function choices({ label, ids, value, onPick, face, name }) {
  const group = `wm-look-${groups += 1}`;
  const words = h('span', { class: 'wm-look__now', text: name(value) });
  const el = h('div', { class: 'wm-look', attrs: { role: 'radiogroup', 'aria-label': label } },
    h('span', { class: 'wm-look__head', attrs: { 'aria-hidden': 'true' } }, h('span', { text: label }), words),
    h('div', { class: 'wm-look__row' }, ids.map((id) => {
      const input = h('input', { class: 'wm-look__input', type: 'radio', name: group, attrs: { value: id, 'aria-label': name(id) } });
      input.checked = id === value;
      input.addEventListener('change', () => { if (input.checked) { words.textContent = name(id); onPick(id); } });
      return h('label', { class: 'wm-look__one' }, input, face(id));
    })));
  return el;
}

export function coloursField({ value, onPick }) {
  const el = choices({
    label: 'Colour', ids: WEDDING_COLOURS, value, onPick,
    name: (id) => COLOURS[id].label,
    face: (id) => h('span', { class: 'wm-silk' }, fromHTML(silk(COLOURS[id]))),
  });
  el.classList.add('is-colours');
  return { el };
}

/** As a picture of its own: the ids inside one drawing can't meet those of another. */
const picture = (markup) => `data:image/svg+xml,${encodeURIComponent(/xmlns=/.test(markup) ? markup : markup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}`;

export function stylesField({ styles, value, colour, onPick }) {
  const pictures = WEDDING_STYLES.map((id) => h('img', { attrs: { alt: '', width: 72, height: 96 } }));
  const paint = (id) => { WEDDING_STYLES.forEach((style, i) => { pictures[i].src = picture(styles[style].thumb(COLOURS[id])); }); };
  const el = choices({
    label: 'Style', ids: WEDDING_STYLES, value, onPick,
    name: (id) => styles[id].label,
    face: (id) => h('span', { class: 'wm-thumb' }, h('span', { class: 'wm-thumb__face' }, pictures[WEDDING_STYLES.indexOf(id)]), h('span', { class: 'wm-thumb__name', text: styles[id].label, attrs: { 'aria-hidden': 'true' } })),
  });
  el.classList.add('is-styles');
  paint(colour);
  return { el, colour: paint };
}

/** Both as a step of the edit page. ../wizard.js says what a step is. */
export function lookStep({ store, changed }) {
  const { colour, style } = store.get().card;
  const set = (patch) => { store.set({ card: { ...store.get().card, ...patch } }); changed(); };
  const room = h('div', { class: 'wm-looks__styles' });
  let looks = null;
  const colours = coloursField({ value: colour, onPick(id) { set({ colour: id }); if (looks) looks.colour(id); } });
  loadFilm().then(({ STYLES }) => {
    looks = stylesField({ styles: STYLES, value: style, colour: store.get().card.colour, onPick: (id) => set({ style: id }) });
    room.replaceChildren(looks.el);
  }, () => room.replaceChildren(h('p', { class: 'wm-plain', text: 'The two styles didn\'t load. Close this line and open it again.' })));
  return { body: h('div', { class: 'wm-step wm-looks' }, colours.el, room), lack: () => '' };
}
