/**
 * "In 2027, let's do these.": the list for next year in a small glass box, with a heart to tap at the end
 * of every line. When all of them are lit the hearts meet in the middle and become one, and the box turns
 * over: "Let's do it." From then on a tap turns it back and over again.
 *
 * For the recipient this is also a gate: what comes after it is there once the first heart is lit.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { NEXT_YEAR } from '../copy.js';

/** After the last heart, in ms: the box turns over, and it can be turned by hand. list.css has the steps between. */
const TURN = 1500;
const READY = 3600;
/** The same with reduced motion: the other side simply appears. */
const REDUCED = [500, 900];

/** What the preview does by itself, in ms: the wait before each heart, and how long it stays after the last. */
const TAPS = [570, 930, 700];
const STAY = 4400;
/** It stops with header and box in the middle, but keeps this much room under the box for the lines and the pause button. */
const FOOT = 132;
/** There it stands alone: the letter above it fades, and comes back once somebody scrolls up this far. */
const COME_BACK = 60;

/** By the number of lines. */
const ALL = ['That one', 'Both of them', 'All 3 of them'];

const HEART = '<svg viewBox="0 0 24 22" aria-hidden="true" focusable="false"><path d="M12 20.34L2.73 11.07A5.9 5.9 0 1 1 12 3.93 5.9 5.9 0 1 1 21.27 11.07z"/></svg>';
const heart = () => fromHTML(HEART);

let drawn = 0; // every copy of the big heart needs its own gradients

/** The big glossy one: light from the upper left, a fold in the middle. */
function bigHeart() {
  drawn += 1;
  const id = (name) => `mx-list-${name}${drawn}`;
  return fromHTML(`<svg viewBox="0 0 120 110" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="${id('body')}" gradientUnits="userSpaceOnUse" cx="45" cy="37" r="80">
      <stop offset="0" stop-color="#ffb4db"/><stop offset=".2" stop-color="#ff8ac9"/><stop offset=".44" stop-color="#ff61b5"/><stop offset=".76" stop-color="#e53a93"/><stop offset="1" stop-color="#c81f74"/>
    </radialGradient>
    <radialGradient id="${id('light')}"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#fff" stop-opacity=".84"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id('fold')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3266a" stop-opacity=".7"/><stop offset=".7" stop-color="#a3266a" stop-opacity=".45"/><stop offset="1" stop-color="#a3266a" stop-opacity="0"/></linearGradient>
  </defs>
  <path fill="url(#${id('body')})" d="M60 104.5C38 92 4 64 4 37 4 19 17.5 6 34.5 6 46 6 55 11 60 19 65 11 74 6 85.5 6 102.5 6 116 19 116 37 116 64 82 92 60 104.5z"/>
  <ellipse fill="url(#${id('light')})" cx="35" cy="27.5" rx="21" ry="15.5" transform="rotate(-26 35 27.5)"/>
  <ellipse fill="url(#${id('light')})" cx="85" cy="21" rx="10" ry="5.5" opacity=".6" transform="rotate(16 85 21)"/>
  <path fill="url(#${id('fold')})" d="M59.3 19h1.4L60.4 57h-.8z"/>
</svg>`);
}

export default {
  id: 'list',
  create(f) {
    const { items } = f.gift;
    if (!items.length) return null;
    const promise = `${ALL[items.length - 1]}, in ${NEXT_YEAR}.`;
    let lit = 0;
    let ready = false; // the box may be turned by hand

    /* ---------- the box: the list, and what is on its other side */
    const rows = items.map((text) => h('button', { class: 'mx-list-row', type: 'button', attrs: { 'aria-pressed': 'false' }, on: { click: (e) => light(e.currentTarget) } },
      h('span', { class: 'mx-list-text', text }),
      h('span', { class: 'mx-list-heart', attrs: { 'aria-hidden': 'true' } }, heart())));
    const front = h('div', { class: 'mx-list-front', attrs: { role: 'group', 'aria-label': `Our ${NEXT_YEAR} list. Tap what you’re in for` } }, rows);
    // The button over the box says these words, so nobody hears them twice.
    const back = h('div', { class: 'mx-list-back', attrs: { 'aria-hidden': 'true' } },
      bigHeart(),
      h('b', { text: 'Let’s do it.' }),
      h('p', {}, promise.split(' ').map((word, i) => [i ? ' ' : null, h('span', { text: word, attrs: { style: `--n:${i}` } })])));
    const turn = h('button', { class: 'mx-list-turn', type: 'button', hidden: true, on: { click: () => { if (ready) turnOver(); } } });
    const box = f.lean(f.reveal(h('div', { class: 'mx-list-box' },
      h('div', { class: 'mx-list-flip' }, front, back),
      h('span', { class: 'mx-list-one' }, bigHeart()),
      turn)));

    /* ---------- the lines under it */
    const count = h('span', { text: 'Tap a heart if you’re in' });
    const dots = items.map(heart);
    const meter = h('p', { class: 'mx-list-meter', attrs: { role: 'status' } }, h('i', {}, dots), count);
    const hint = h('p', { class: 'mx-list-hint' }, 'Tap a heart to keep going ', h('i', { text: '↓', attrs: { 'aria-hidden': 'true' } }));

    const isLit = (row) => row.classList.contains('is-lit');

    /** "I'm in" for one line. A second tap takes nothing back. */
    function light(row) {
      if (isLit(row)) return;
      row.classList.add('is-lit');
      row.setAttribute('aria-pressed', 'true');
      row.lastChild.append(
        h('i', { class: 'mx-list-burst' }, Array.from({ length: 6 }, heart)),
        h('em', { class: 'mx-list-plus' }, '+1', heart()),
        h('small', { class: 'mx-list-stamp', text: 'I’m in' }));
      f.sfx('pop');

      dots[lit].classList.add('is-lit');
      lit += 1;
      const left = items.length - lit;
      count.textContent = left ? `You’re in for ${lit} of ${items.length}${left === 1 ? ' · one more!' : ''}` : 'All in · tap to flip';
      if (!f.reduced) meter.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)', color: 'rgba(255, 255, 255, 0.8)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 500, easing: 'ease' });

      if (lit === 1) {
        hint.classList.add('is-gone');
        f.pass();
      }
      if (!left) meet();
    }

    /** All in: the hearts meet in the middle of the box, and it turns over. */
    function meet() {
      const { clientWidth: w, clientHeight: tall } = front;
      for (const row of rows) {
        const own = row.lastChild;
        own.style.setProperty('--x', `${w / 2 - own.offsetLeft - own.offsetWidth / 2}px`);
        own.style.setProperty('--y', `${tall / 2 - row.offsetTop - own.offsetTop - own.offsetHeight / 2}px`);
      }
      turn.hidden = false;
      if (front.contains(document.activeElement)) turn.focus({ preventScroll: true });
      say(true);
      for (const row of rows) row.disabled = true; // from now on the whole box is one button
      box.classList.add('is-met');
      const [over, done] = f.reduced ? REDUCED : [TURN, READY];
      f.after(over, turnOver);
      f.after(done, () => { ready = true; box.classList.add('is-ready'); });
    }

    function turnOver() {
      say(box.classList.toggle('is-over'));
      f.sfx('whoosh');
      if (f.reduced) box.animate({ opacity: [0, 1] }, 400);
    }

    /** What the button over the box is called, by the side that is up. */
    function say(over) {
      turn.setAttribute('aria-label', over ? `Let’s do it. ${promise} Turn back to the list` : 'Turn the list over');
      front.setAttribute('aria-hidden', String(over));
    }

    const el = h('section', { class: 'mx-part mx-list' }, h('div', { class: 'mx-col' },
      f.lean(f.reveal(h('header', { class: 'mx-list-head' },
        h('span', { class: 'mx-kicker', text: `Side B · our ${NEXT_YEAR} list` }),
        h('h2', { class: 'mx-h' }, `In ${NEXT_YEAR},`, h('br'), h('i', { text: 'let’s do these.' }))))),
      box, meter, hint));
    const restAt = ({ H, top }) => top - Math.min((H - meter.offsetTop) / 2, H - meter.offsetTop - FOOT);
    let aloneFrom = Infinity; // where the page was when the list came to rest

    return {
      el,
      sky: 'night',
      gate: true,
      resize() { aloneFrom = Infinity; },
      scroll({ y, H, top }) {
        // While the gate is shut the page may end a little before that place.
        const { scrollHeight, clientHeight } = el.closest('.mx-scroll');
        if (y > Math.min(restAt({ H, top }), scrollHeight - clientHeight) - 2) aloneFrom = Math.min(aloneFrom, y);
        const above = el.previousElementSibling;
        if (above) above.classList.toggle('is-read', y > aloneFrom - COME_BACK);
      },
      stops: [{
        at: restAt,
        /** It taps the hearts that nobody has tapped by hand yet. */
        async run(auto) {
          for (let n = 0; lit < items.length; n += 1) {
            await auto.wait(TAPS[n]);
            const next = rows.find((row) => !isLit(row));
            if (next) light(next);
          }
          await auto.wait(STAY);
        },
      }],
    };
  },
};
