/**
 * The period card's film: a care packet in eight scenes, printed like a sheet of stickers.
 *   createFilm({ host, gift, mode, start })    kit/stage.js; gift from film/gift.js
 * Over every scene but the first lies a line of seven drops that fill up, and from the third one on a way back.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { createStage } from '../../kit/stage.js';
import { BACK, DROP } from './art.js';
import seal from './scenes/seal.js';
import hello from './scenes/hello.js';
import mood from './scenes/mood.js';
import pictures from './scenes/pictures.js';
import prizes from './scenes/prizes.js';
import warm from './scenes/warm.js';
import chat from './scenes/chat.js';
import bye from './scenes/bye.js';

const SCENES = [seal, hello, mood, pictures, prizes, warm, chat, bye];
const FONTS = ['400 30px "Titan One"', '600 20px "Shantell Sans"', '700 16px "Plus Jakarta Sans"'];

function chrome(f) {
  const drops = SCENES.filter((s) => !s.when || s.when(f.gift)).slice(1).map(() => fromHTML(DROP));
  const line = h('div', { class: 'pc-drops', attrs: { role: 'img' } }, drops);
  const back = h('button', { class: 'pc-back', type: 'button', attrs: { 'aria-label': 'Back' }, on: { click: () => { f.sfx('tap'); f.back(); } } }, fromHTML(BACK));
  return {
    el: h('div', { class: 'pc-top' }, back, line),
    show(id, i) {
      line.hidden = i < 1;
      back.hidden = i < 2;
      line.setAttribute('aria-label', `Part ${i} of ${drops.length}`);
      drops.forEach((drop, n) => {
        drop.classList.toggle('is-full', n < i);
        drop.classList.toggle('is-now', n === i - 1);
      });
    },
  };
}

export function createFilm(options) {
  if (document.fonts) for (const font of FONTS) document.fonts.load(font).catch(() => {}); // before the scene that needs it
  return createStage({ ...options, name: 'pc', scenes: SCENES, chrome });
}
