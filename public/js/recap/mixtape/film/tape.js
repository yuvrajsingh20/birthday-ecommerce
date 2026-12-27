/**
 * The cassette: its front, used twice, in the opening and in the part where it turns over (flip.js).
 *
 *   createTape({ side, label, pictures, filled })
 *     side      'A' or 'B', the small letter on the label
 *     label     what is written on the label: "Our 2026", "How we ended"
 *     pictures  photos { url } for the film between the reels: the first four run by, fewer are repeated
 *     filled    true: a white letter in a dark square. Without it, an A in a thin outline
 *   returns { el, fast(on) }. el is as wide as its parent (330:206); fast(true) winds the tape on
 *
 * It is drawn on a grid of 480×300. Everything that moves (tape.css) has its own small layer and is only
 * turned or pushed, never painted again, and nothing here has a will-change: it stays sharp when the
 * opening scales it up.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { photoImg } from '../../film/photo.js';
import { HEART_PRINTS } from '../../film/samples.js';

/** The little window between the reels, as shares of the tape's width and height. */
export const WINDOW = { x: 186 / 480, y: 88 / 300, w: 108 / 480, h: 52 / 300 };

/** How much faster everything runs while the tape is wound on. */
const RUSH = { 'mx-tape-reel': 2.6 / 0.35, 'mx-tape-film': 9 / 2.4 };
/** Pictures in one round of the film. */
const FRAMES = 4;

const INK = '#0e0d1c';
/** The middles of the two reels; the small round holes at the foot are right under them. */
const REELS = [[146, 114], [334, 114]];

/* ---------------------------------------------------------------- the drawing. @ in an id: one per copy */
const both = (list, draw) => list.map((item) => draw(...item)).join('');

const screw = (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="url(#@metal)" stroke="#fff"/><path d="M${x - 4.6} ${y}h9.2M${x} ${y - 4.6}v9.2" stroke="#312e69" stroke-width="1.7" stroke-linecap="round"/>`;

const bigScrew = (x, y) => `<circle cx="${x}" cy="${y}" r="20" fill="url(#@metal)" stroke="#fff" stroke-width="1.3"/>
  <circle cx="${x}" cy="${y}" r="12.5" fill="url(#@metal)"/><circle cx="${x}" cy="${y}" r="12.5" fill="#fff" fill-opacity=".3" stroke="#5b55a3" stroke-opacity=".75" stroke-width="1.1"/>
  <circle cx="${x}" cy="${y}" r="5" fill="#fff"/>`;

/** A reel without its teeth, which turn: the light on the metal must stay where it is. */
const reel = (x, y) => `<circle cx="${x}" cy="${y}" r="34" fill="url(#@metal)" stroke="#fff" stroke-opacity=".88" stroke-width="1.5"/>
  <circle cx="${x}" cy="${y}" r="25.5" fill="none" stroke="#7670bd" stroke-opacity=".45"/><circle cx="${x}" cy="${y}" r="20" fill="#0c0a1c"/>`;

const clip = (x) => `<rect x="${x}" y="185" width="13" height="45" rx="3" fill="#fff" fill-opacity=".28" stroke="#fff" stroke-opacity=".42"/>`;
const hole = (x) => `<rect x="${x}" y="254.5" width="12" height="15" rx="1.2"/>`;

const ART = `<svg class="mx-tape-art" viewBox="0 0 480 300" focusable="false">
  <defs>
    <linearGradient id="@rim" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#8b89b2" stop-opacity=".5"/><stop offset=".7" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#dfe5f7" stop-opacity=".55"/></linearGradient>
    <radialGradient id="@metal" cx=".28" cy=".18" r=".95"><stop stop-color="#f4f7fe"/><stop offset=".26" stop-color="#e3e8f7"/><stop offset=".62" stop-color="#adb3d1"/><stop offset=".95" stop-color="#70769b"/></radialGradient>
    <linearGradient id="@well" x2="0" y2="1"><stop stop-color="#171736"/><stop offset=".5" stop-color="#35356b"/><stop offset="1" stop-color="#191939"/></linearGradient>
    <linearGradient id="@paper"><stop stop-color="#eaf4ff"/><stop offset=".52" stop-color="#fff"/><stop offset="1" stop-color="#f2e6ff"/></linearGradient>
    <clipPath id="@pane"><rect x="36" y="76" width="408" height="76" rx="12"/></clipPath>
  </defs>
  <rect x="2" y="2" width="476" height="296" rx="14.4" fill="none" stroke="url(#@rim)" stroke-width="4"/>
  <g fill="none" stroke="#fff">
    <rect x="12" y="12" width="456" height="276" rx="9" stroke-opacity=".66" stroke-width="1.5"/>
    <path d="M12.7 40H467.3M12.7 262H467.3" stroke-opacity=".24"/>
    <path d="M36 50H444M36 56H444M36 62H444M36 68H444" stroke-opacity=".44" stroke-width="1.2"/>
  </g>

  <rect x="36" y="76" width="408" height="76" rx="12" fill="url(#@well)" stroke="url(#@rim)" stroke-width="2"/>
  <g clip-path="url(#@pane)"><path d="M52 141L111 73L128 87L69 155z" fill="#fff" fill-opacity=".07"/><path d="M44 80H436" stroke="#fff" stroke-opacity=".5" stroke-width="1.3" stroke-linecap="round"/></g>
  ${both(REELS, reel)}

  <rect x="55" y="158" width="370" height="35" rx="4.5" fill="url(#@paper)"/>

  <path d="M116 210H364L384 288H96z" fill="#fff" fill-opacity=".1" stroke="#fff" stroke-opacity=".72" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M128 222H352" stroke="#fff" stroke-opacity=".42" stroke-width="1.2"/>
  <g fill="${INK}" fill-opacity=".74" stroke="#fff" stroke-opacity=".3" stroke-width=".8"><circle cx="146" cy="262" r="5"/><circle cx="334" cy="262" r="5"/>${[170, 200, 268, 298].map(hole).join('')}</g>
  <circle cx="240" cy="230" r="6" fill="url(#@metal)" stroke="#fff" stroke-opacity=".5" stroke-width=".8"/>

  ${clip(5.5)}${clip(461.5)}
  ${both([[64, 252], [416, 252]], bigScrew)}
  ${both([[24, 24], [456, 24], [24, 276], [456, 276]], screw)}
</svg>`;

/** The teeth of a reel, on a grid with the reel's middle at 0,0. */
const TEETH = `<svg class="mx-tape-teeth" viewBox="-21 -21 42 42" focusable="false">
  <g fill="#fff">${[0, 60, 120, 180, 240, 300].map((turn) => `<rect x="-4" y="-20.4" width="8" height="10.2" rx="1.4" transform="rotate(${turn})"/>`).join('')}</g>
  <circle r="8" fill="#0c0a1c" stroke="#fff" stroke-opacity=".36" stroke-width=".8"/>
</svg>`;

/** The frame around the film, and the hairline in the middle of its glass. */
const LENS = `<svg class="mx-tape-lens" viewBox="184 86 112 56" focusable="false">
  <rect x="186" y="88" width="108" height="52" rx="3" fill="none" stroke="#fff" stroke-opacity=".68" stroke-width="1.5"/>
  <path d="M240 88.8V139.2" stroke="#fff" stroke-opacity=".12"/>
</svg>`;

const svg = (tag, attrs, ...inside) => h(tag, { svg: true, attrs }, ...inside);

/** The small letter at the left end of the label. */
function letter(side, filled) {
  if (!filled) return svg('path', { d: 'M67.5 167.5h15v15h-15zM71 179l4-9 4 9', fill: 'none', stroke: INK, 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
  return [
    svg('rect', { x: 65, y: 165, width: 20, height: 20, rx: 4, fill: INK }),
    svg('text', { class: 'mx-tape-side', x: 75, y: 180 }, side),
  ];
}

let copies = 0;

export function createTape({ side, label, pictures, filled = false }) {
  copies += 1;
  const art = fromHTML(ART.replaceAll('@', `mx-tape-${copies}-`));
  art.append(...[letter(side, filled)].flat(), svg('text', { class: 'mx-tape-label', x: 240, y: 183 }, label.toUpperCase()));

  const count = pictures.length < 3 ? FRAMES : Math.min(pictures.length, FRAMES);
  // Two more than a round: when the film starts again, the same pictures are in the window.
  const run = h('div', { class: 'mx-tape-run' }, Array.from({ length: count + 2 }, (_, i) => {
    const n = (i % count) % pictures.length;
    return photoImg(pictures[n].url, { instead: HEART_PRINTS[n % HEART_PRINTS.length].url });
  }));
  run.style.setProperty('--frames', count);

  const el = h('div', { class: 'mx-tape', attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'mx-tape-body' }, h('i', { class: 'mx-tape-hue' }), h('i', { class: 'mx-tape-light' }), h('i', { class: 'mx-tape-sheen' })),
    art,
    REELS.map(() => fromHTML(TEETH)),
    h('div', { class: 'mx-tape-film' }, run),
    fromHTML(LENS));

  return {
    el,
    fast(on) {
      for (const animation of el.getAnimations({ subtree: true })) {
        const rate = RUSH[animation.animationName];
        if (rate) animation.updatePlaybackRate(on ? rate : 1);
      }
    },
  };
}
