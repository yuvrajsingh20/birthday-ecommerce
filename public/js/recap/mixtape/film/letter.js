/**
 * The letter on Side B: a glass card that stands still while the page moves on, and its words light up one
 * after the other. How many depends on how far it is scrolled; the preview also lights them by itself. A lit
 * word stays lit. With the first one the hearts and sparkles pop up around the card and a light begins to run
 * along its edge, with the last one the signature appears.
 */
import { h, fromHTML, clamp } from '../../../core/dom.js';
import { YEAR } from '../copy.js';

/** The card stands still for this many pixels. Between these two shares of them the words light up. */
const RUN = 480;
const FIRST = 0.05;
const LAST = 0.7;

/** The preview: how far into the run it stops, the pace of the words (four pictures at 60 a second), and how
 *  long it stays: at least HOLD, and for a long letter REST after its last word. All in ms. */
const STOP = 40;
const PACE = 66;
const HOLD = 3000;
const REST = 600;

/** Handwriting sizes, largest first: [font size, line height]. */
const SIZES = [[26, 34], [25, 33], [24, 32], [23, 31], [22, 30], [21, 28], [20, 27], [19, 25], [18, 24], [17, 23], [16, 21], [15, 20], [14, 19], [13, 17], [12, 16]];
/** The writer's own line breaks are kept down to this size. Before the type gets smaller they become spaces. */
const BREAKS_FROM = 17;
/** The names stay on one line if one of these sizes allows it. In the last one they wrap. */
const TO_SIZES = [32, 29, 26];
const FROM_SIZES = [32, 29, 26, 23];

const PINK = ['#ffd6ea', '#ff6eb7', '#c21e71'];
const VIOLET = ['#eee2ff', '#b28aff', '#7240e2'];
const BLUE = ['#d8f0ff', '#7ac1ff', '#3769e0'];

let drawn = 0; // every drawing gets gradients of its own
/** A glossy heart. colours: its light, its middle and its edge. */
function heart(colours) {
  const id = `mx-letter-${drawn += 1}`;
  const stops = colours.map((colour, i) => `<stop offset="${[0, 0.42, 1][i]}" stop-color="${colour}"/>`).join('');
  return fromHTML(`<svg viewBox="0 0 100 90">
    <defs>
      <radialGradient id="${id}" cx=".31" cy=".31" r=".7">${stops}</radialGradient>
      <radialGradient id="${id}-gloss"><stop offset=".45" stop-color="#fff" stop-opacity=".92"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}-fold" x2="0" y2="1"><stop stop-color="#50102e" stop-opacity=".28"/><stop offset=".8" stop-color="#50102e" stop-opacity=".2"/><stop offset="1" stop-color="#50102e" stop-opacity="0"/></linearGradient>
    </defs>
    <path fill="url(#${id})" d="M50 13.3C45 5 36 0 26.5 0 11.5 0 0 12 0 28.5 0 52 22 70 50 90 78 70 100 52 100 28.5 100 12 88.5 0 73.5 0 64 0 55 5 50 13.3z"/>
    <path fill="url(#${id}-fold)" d="M48.9 14.5h2.2L50.6 50h-1.6z"/>
    <ellipse cx="26" cy="21.5" rx="17.5" ry="10.2" fill="url(#${id}-gloss)" transform="rotate(-32 26 21.5)"/>
    <ellipse cx="73.5" cy="14.8" rx="10" ry="6" fill="url(#${id}-gloss)" opacity=".5" transform="rotate(18 73.5 14.8)"/>
    <circle cx="20.5" cy="16.4" r="2.7" fill="#fff"/>
  </svg>`);
}
const STAR = '<svg viewBox="0 0 20 20"><path fill="#fff" d="M10 0C10.7 5.9 14.1 9.3 20 10 14.1 10.7 10.7 14.1 10 20 9.3 14.1 5.9 10.7 0 10 5.9 9.3 9.3 5.9 10 0z"/></svg>';

/** The card's outline, n times: letter.css makes the light that runs along it from strokes of several widths,
 *  which costs a phone less than a blur that moves. */
const outline = (n) => '<rect width="100%" height="100%" rx="14" pathLength="100"/>'.repeat(n);
const LIGHT = `<svg class="mx-letter-light" aria-hidden="true"><g>${outline(4)}</g><g>${outline(5)}</g></svg>`;
function edge() {
  const id = `mx-letter-${drawn += 1}`;
  return fromHTML(`<svg class="mx-letter-edge" aria-hidden="true">
    <linearGradient id="${id}" x2="1" y2="1"><stop stop-color="#ff5fb4"/><stop offset=".5" stop-color="#c9a7ff"/><stop offset="1" stop-color="#6ec3ff"/></linearGradient>
    <g stroke="url(#${id})">${outline(1)}</g>
  </svg>`);
}

export default {
  id: 'letter',
  create(f) {
    const { sender, recipient, letter } = f.gift;
    if (!letter) return null;
    let alive = true;
    let lit = 0;

    const words = [];
    const written = letter.split(/(\s+)/).map((part, i) => {
      if (i % 2) return '\n'.repeat(Math.min(part.split('\n').length - 1, 2)) || ' ';
      const word = h('span', { text: part });
      words.push(word);
      return word;
    });
    const text = h('p', { class: 'mx-letter-words', attrs: { 'aria-hidden': 'true', dir: 'auto' } }, written);
    const lines = h('div', { class: 'mx-letter-lines' },
      h('p', { class: 'mx-letter-read', text: letter }), // in one piece for screen readers
      text);
    const to = recipient ? h('p', { class: 'mx-letter-to', text: `Dear ${recipient},` }) : null;
    const name = sender ? h('b', { text: sender }) : null;
    const deco = (kind, svg) => h('i', { class: `mx-letter-${kind}` }, svg);

    const el = h('section', { class: 'mx-part mx-pinned mx-letter', attrs: { style: `--run:${RUN}px` } },
      h('div', { class: 'mx-pin' },
        h('article', { class: 'mx-letter-card', attrs: { 'aria-label': sender ? `A letter from ${sender}` : 'A letter for you' } },
          h('i', { class: 'mx-letter-halo' }),
          edge(),
          h('span', { class: 'mx-letter-date', text: `31 Dec ’${YEAR % 100}` }),
          to,
          lines,
          h('p', { class: 'mx-letter-from' }, h('span', { text: sender ? 'with love,' : 'with love' }), name),
          fromHTML(LIGHT),
          h('div', { class: 'mx-letter-deco', attrs: { 'aria-hidden': 'true' } },
            deco('heart is-big', heart(PINK)),
            deco('heart is-violet', heart(VIOLET)),
            deco('heart is-blue', heart(BLUE)),
            deco('heart is-small', heart(PINK)),
            [1, 2, 3].map(() => deco('star', fromHTML(STAR))))),
        h('p', { class: 'mx-sub mx-letter-next', text: 'Keep scrolling ↓' })));

    /** The largest type that keeps the whole letter on the card, whatever was written. */
    function write() {
      for (const [breaks, least] of [['pre-line', BREAKS_FROM], ['normal', 0]]) {
        text.style.whiteSpace = breaks;
        for (const [size, line] of SIZES.filter(([px]) => px >= least)) {
          lines.style.setProperty('--size', `${size}px`);
          lines.style.setProperty('--line', `${line}px`);
          if (text.offsetHeight <= lines.clientHeight) return;
        }
      }
    }
    function fit() {
      if (!alive || !el.isConnected) return;
      for (const [line, sizes] of [[to, TO_SIZES], [name, FROM_SIZES]]) {
        if (line) sizes.some((size) => { line.style.fontSize = `${size}px`; return line.offsetHeight < size * 1.9; });
      }
      write();
      el.style.setProperty('--free', `${lines.clientHeight - text.offsetHeight}px`); // for the violet heart
    }
    // The sizes are only right once the handwriting has arrived.
    if (document.fonts && document.fonts.load) {
      Promise.all(['600', '700'].map((weight) => document.fonts.load(`${weight} 26px Caveat, Mukta`, `${recipient}${letter}${sender}`))).then(fit, () => {});
    }

    function light(count) {
      if (count <= lit) return;
      for (const word of words.slice(lit, count)) word.classList.add('is-lit');
      lit = count;
      el.classList.add('is-on');
      if (lit === words.length) el.classList.add('is-done');
    }
    if (f.reduced) light(words.length);

    return {
      el,
      sky: 'dusk',
      scroll({ y, H, top }) {
        const p = (y - top) / RUN;
        light(Math.ceil(words.length * clamp((p - FIRST) / (LAST - FIRST), 0, 1)));
        // The light and the ornaments rest while nobody can see them.
        el.classList.toggle('is-away', y < top - H || y > top + H + RUN);
      },
      stops: [{
        at: ({ top }) => top + STOP,
        async run(auto) {
          let left = Math.max(HOLD, words.length * PACE + REST);
          for (; lit < words.length; left -= PACE) {
            light(lit + 1);
            await auto.wait(PACE);
          }
          await auto.wait(left);
        },
      }],
      resize: fit,
      destroy() { alive = false; },
    };
  },
};
