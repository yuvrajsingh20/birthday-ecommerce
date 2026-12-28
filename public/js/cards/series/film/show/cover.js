/**
 * The cover of the show: the photo or a painted poster from the top edge down, the title over its lower part, and
 * who is in it. Under it a note on paper, held by a strip of tape.
 */
import { h, clamp, fromHTML } from '../../../../core/dom.js';
import { poster, posterFocus } from '../../posters/index.js';
import { STAGE_W } from '../../../kit/stage.js';
import { fitText, picture, says, tape } from '../bits.js';

export function cover(f) {
  const { gift } = f;
  const { title, tagline, relation, to, from, reasons, cover: { photo, scene } } = gift;
  const img = picture(gift.cover, `The cover of ${title}`);
  const name = says('h2', 'sr-cover__title', title);
  const fact = (text) => h('span', { text });
  const words = h('div', { class: 'sr-cover__words' },
    h('p', { class: 'sr-cover__kicker', text: 'Showing tonight' }),
    name,
    tagline && says('p', 'sr-cover__tagline', tagline),
    h('p', { class: 'sr-cover__facts' }, fact(String(new Date().getFullYear())), fact(reasons.length === 1 ? '1 episode' : `${reasons.length} episodes`), fact('1 viewer')),
    says('p', 'sr-cover__cast', `Starring ${to} and ${from}`),
    relation && says('p', 'sr-cover__cast', `${to} in the role of “${relation}”`),
    h('p', { class: 'sr-cover__more' }, gift.note ? 'There’s a note for you below' : 'Scroll down', fromHTML('<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v13M4.5 10.5L10 16l5.5-5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>')));
  const el = h('section', { class: 'sr-cover' }, h('div', { class: 'sr-cover__pic' }, img), h('i', { class: 'sr-cover__shade' }), words);

  return {
    el,
    fit({ h: height, side }) {
      el.classList.toggle('is-wide', side > 60);
      fitText(name, { from: 124, to: 40, height: height < 740 ? 176 : 224 });
      const top = words.offsetTop;
      let foot = top + 190; // where the picture ends, in full darkness
      let lead = 120; // how far above the words it begins to go dark
      if (photo) {
        // It ends soon after the words begin: the faces, in the middle of most photos, stand clear above them.
        foot = top + 60;
        lead = Math.min(lead, top * 0.3);
        // In a wide window it keeps its shape: two thirds of its height are seen, or less of a narrow one.
        el.style.setProperty('--wide', `${Math.max(470, foot * 1.5 * (photo.h ? photo.w / photo.h : 1))}px`);
      } else {
        // What matters in a poster stands over the words, and its sides reach the window's.
        const [from, to] = posterFocus(scene);
        const w = side > 60 ? 1300 : 620;
        const scale = clamp((top + 26) / (to - from + 10), (STAGE_W + 2 * side) / w, 1.9);
        img.src = poster(scene, w);
        img.style.height = `${360 * scale}px`;
        img.style.top = `${(10 - from) * scale}px`;
        foot = Math.min(foot, (370 - from) * scale);
      }
      el.style.setProperty('--words', `${top}px`);
      el.style.setProperty('--foot', `${foot}px`);
      el.style.setProperty('--lead', `${lead}px`);
    },
    auto: (hand) => hand.wait(2900),
  };
}

export function note(f) {
  const { note: text, from } = f.gift;
  const name = says('p', 'sr-paper__name', from);
  const paper = h('div', { class: 'sr-paper' }, tape(), says('p', 'sr-paper__text', text), name);
  const el = h('section', { class: 'sr-note' }, paper);
  return {
    el,
    fit() { fitText(name, { from: 27, to: 14, height: 80 }); },
    // The line of facts comes to the top edge: nothing of the cover is cut through, and it points down to the note.
    stop: () => { const words = el.previousElementSibling.lastElementChild; return words.offsetTop + words.querySelector('.sr-cover__facts').offsetTop - 14; },
    auto: (hand) => hand.wait(1100 + text.length * 24),
  };
}
