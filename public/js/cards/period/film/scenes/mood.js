/**
 * 3. "How are you today?" Four mood stickers drift about in a dashed box (drift.js), one can be caught: it sticks, the
 * others fade, the bottle takes on that mood, and an answer comes from the sender. Another one can be caught later.
 */
import { h, fromHTML } from '../../../../core/dom.js';
import { bottle, bottleFace } from '../bottle.js';
import { ICONS } from '../art.js';
import { createDrift } from '../drift.js';
import { initial, nod, pop, wayOn } from '../ui.js';

/** What a mood's sticker is printed on, and what flies up when it is caught. */
const PRINT = {
  crying: ['#a9daf8', 'tear'],
  hungry: ['#ffe07a', 'biscuit'],
  furious: ['#ffa890', 'puff'],
  regal: ['#d3c1f7', 'crown'],
  asleep: ['#bcd0fa', 'zed'],
  smiling: ['#a8e3cb', 'heart'],
  wobbly: ['#ffc0cf', 'heart'],
};
const TILT = [-3, 2.5, 2, -2.5];
const SPEED = [[25, 18], [-22, 23], [21, -24], [-26, -17]]; // px a second
const GAP = 5;

export default {
  id: 'mood',
  create(f) {
    const { from, texts } = f.gift;
    const stickers = texts.moods.map(([state, label], i) => h('button', { class: 'pc-feel', type: 'button', attrs: { 'aria-pressed': 'false' }, on: { click: () => choose(i) } },
      h('span', { class: 'pc-feel__print', style: { background: PRINT[state][0] } }, fromHTML(bottleFace(state)), h('span', { text: label }))));
    const box = h('div', { class: 'pc-moods', attrs: { role: 'group', 'aria-label': 'Moods' } }, stickers);
    const friend = h('div', { class: 'pc-answer__bottle' }, fromHTML(bottle('cheerful')));
    const words = h('p', { text: f.reduced ? 'Tap the one that fits.' : 'They won\'t keep still. Catch the one that fits.' });
    const badge = h('b', { class: 'pc-who', text: initial(from), attrs: { hidden: true, 'aria-label': `From ${from}`, role: 'img' } });
    const bubble = h('div', { class: 'pc-bubble', attrs: { 'aria-live': 'polite' } }, badge, words);
    const go = wayOn(f, { later: 'I\'d rather not say', label: 'Show me the pictures' });
    let drift = null;
    let caught = -1;

    function paint() {
      drift.items.forEach(({ x, y }, i) => { stickers[i].style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${TILT[i]}deg)`; });
    }
    /** Two rows of two to begin with. Their size on the page counts with the tilt. */
    function arrange() {
      const [w, high] = [box.clientWidth, box.clientHeight];
      const items = stickers.map((sticker, i) => {
        const tilt = Math.abs(TILT[i] * Math.PI) / 180;
        const [sw, sh] = [sticker.offsetWidth, sticker.offsetHeight];
        const size = { w: sw * Math.cos(tilt) + sh * Math.sin(tilt), h: sh * Math.cos(tilt) + sw * Math.sin(tilt) };
        const [left, top] = [i % 2 === 0, i < 2];
        return {
          ...size,
          x: left ? size.w / 2 + GAP : w - size.w / 2 - GAP,
          y: top ? size.h / 2 + GAP + 6 : high - size.h / 2 - GAP - 6,
          vx: SPEED[i][0],
          vy: SPEED[i][1],
          held: i === caught,
        };
      });
      drift = createDrift({ w, h: high, gap: GAP, items });
      paint();
    }

    function choose(i) {
      if (i === caught) { nod(stickers[i].firstChild); f.sfx('tap'); return; }
      const [state, , answer] = texts.moods[i];
      if (caught >= 0) drift.items[caught].held = false;
      caught = i;
      drift.items[i].held = true;
      box.classList.add('is-caught');
      stickers.forEach((sticker, n) => {
        sticker.classList.toggle('is-caught', n === i);
        sticker.setAttribute('aria-pressed', String(n === i));
      });
      f.sfx('pop');
      nod(stickers[i].firstChild);
      f.burst(stickers[i], { n: 9, make: () => ICONS[PRINT[state][1]], spread: 110, rise: 80, fall: 200 });
      friend.replaceChildren(fromHTML(bottle(state)));
      pop(friend.firstChild);
      badge.hidden = false;
      pop(bubble);
      f.type(words, answer, { cps: 42, caret: false });
      f.after(700, () => { f.sfx('chime'); go.ready(); });
    }

    return {
      el: h('div', { class: 'pc-page pc-page--mood' }, h('h2', { class: 'pc-title', text: 'How are you today?' }), box, h('div', { class: 'pc-answer' }, friend, bubble), go.el),
      enter() {
        arrange();
        if (document.fonts) document.fonts.ready.then(() => { if (box.isConnected) arrange(); });
        if (!f.reduced) f.frame((t, dt) => { drift.step(dt); paint(); });
      },
      resize: arrange,
      async auto(hand) {
        await hand.wait(1500);
        await hand.tap(stickers[2]);
        await hand.wait(1000 + texts.moods[2][2].length * 42);
        await hand.tap(go.el);
      },
    };
  },
};
