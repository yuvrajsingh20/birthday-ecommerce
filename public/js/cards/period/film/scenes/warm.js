/**
 * 6. "Hold me". The bottle has gone cold, and so has the ink of the note under it. Held, it warms up from the feet, the glass
 * beside it rises, and then the note thaws and writes itself.
 */
import { h, fromHTML } from '../../../../core/dom.js';
import { bottle } from '../bottle.js';
import { FROST, ICONS, TAPE, THERMOMETER } from '../art.js';
import { fit, pop, wayOn } from '../ui.js';

const HOLD_MS = 2600;

export default {
  id: 'warm',
  create(f) {
    const { from, note } = f.gift;
    const title = h('h2', { class: 'pc-title', text: 'Hold me' });
    const hint = h('p', { class: 'pc-sub', text: 'I\'ve gone cold. Press, and don\'t let go.', attrs: { role: 'status' } });
    const inner = h('div', { class: 'pc-warm__inner' }, fromHTML(bottle('cold', { palette: 'gold', face: 'smiling', rim: false })));
    const colour = h('div', { class: 'pc-warm__colour' }, inner);
    const body = h('button', { class: 'pc-warm__bottle', type: 'button', attrs: { 'aria-label': 'Press and hold the bottle to warm it up' } }, h('div', {}, fromHTML(bottle('cold'))), colour);
    const glass = fromHTML(THERMOMETER);
    const level = glass.querySelector('.pc-glass__level');
    const words = h('p', { class: 'pc-note__words' });
    const signed = h('p', { class: 'pc-note__from' }, h('span', { text: from }));
    const written = h('div', { class: 'pc-note__written', attrs: { hidden: true } }, words, signed);
    const frozen = h('div', { class: 'pc-note__frozen' }, h('p', { text: `${from} left you a note, but the ink is frozen.` }), [1, 2, 3, 4].map(() => fromHTML(FROST)));
    const paper = h('div', { class: 'pc-note' }, frozen, written, fromHTML(TAPE));
    const go = wayOn(f, { later: 'My hands are full', label: 'I have a small request' });
    let warm = false;
    let read = false; // the note stands there, signed

    const fitNote = () => fit(words, [24, 22, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11], words.clientHeight);

    /** How far it is warm: the colour rises from the feet, the shiver stops. */
    function heat(p, held) {
      colour.style.transform = `translateY(${(1 - p) * 100}%)`;
      inner.style.transform = `translateY(${(p - 1) * 100}%)`;
      level.style.transform = `scaleY(${0.06 + p * 0.94})`;
      const shiver = f.reduced || !held ? 0 : Math.sin(p * 210) * 1.6 * Math.max(0, 1 - p * 1.6);
      body.style.transform = `rotate(${shiver}deg)`;
    }

    async function thaw() {
      warm = true;
      heat(1, false);
      body.replaceChildren(h('div', {}, fromHTML(bottle('warm'))));
      body.classList.add('is-warm');
      body.setAttribute('aria-label', 'The bottle, warm again');
      pop(body.firstChild);
      f.sfx('success');
      f.burst(body, { n: 9, make: () => ICONS.heart, spread: 120, rise: 110, fall: 160 });
      title.textContent = 'Much better';
      hint.textContent = 'Now I\'ll hold you.';
      await f.wait(500);
      paper.classList.add('is-thawed');
      written.hidden = false;
      fit(signed.firstChild, [24, 21, 18, 16, 14, 13, 12], 32);
      const typed = f.type(words, note, { cps: f.preview ? 56 : 36, delay: 560, caret: false });
      fitNote();
      f.sfx('paper');
      await typed;
      signed.classList.add('is-on');
      f.sfx('chime');
      go.ready();
      read = true;
    }

    f.hold(body, {
      ms: HOLD_MS,
      onStart() {
        f.sfx('heartbeat');
        hint.textContent = 'Keep holding';
      },
      onProgress(p) { if (!warm) heat(p, true); },
      onCancel() { hint.textContent = 'Brr. A little longer, please.'; },
      onDone: thaw,
    });
    f.on(body, 'click', () => { if (warm) { pop(body.firstChild); f.sfx('heartbeat'); } });

    return {
      el: h('div', { class: 'pc-page pc-page--warm' }, title, hint, h('div', { class: 'pc-warm__row' }, body, glass), paper, go.el),
      enter() {
        heat(0, false);
        fit(frozen.firstChild, [18, 17, 16, 15, 14], 72);
      },
      resize() { if (!written.hidden) fitNote(); }, // the phone was turned
      async auto(hand) {
        await hand.wait(900);
        await hand.hold(body, HOLD_MS + 120);
        while (warm && !read) await hand.wait(100);
        await hand.wait(2100);
        await hand.tap(go.el);
      },
    };
  },
};
