/**
 * Scene "letter": one envelope, one letter.
 *
 *   1. "One last thing, {name}" / "{from} wrote you a letter." fade in while a cream envelope
 *      floats up from below and keeps drifting (a slow bob with a slight tilt). Its red-pink wax
 *      seal carries the sender's initial. After 1.2 s: "Tap to open" and a tap ring on the seal.
 *   2. Tap the envelope (or Enter / Space): the seal cracks (wax chips, sparkles, a paper rustle),
 *      the flap swings open in 3D and shows its patterned liner, the letter slides out with the
 *      recipient's name peeking, the envelope sinks away and the letter grows into the centre.
 *   3. Warm ruled paper (the ruling is measured from the text's own baseline and line height):
 *      "Dear {name}," then the sender's words, revealed one visual line at a time every 480 ms,
 *      faster for long letters so the whole reveal stays under ~7 s. Words are grouped into lines
 *      by their offsetTop after layout, and regrouped if the paper is resized mid-reveal. Music
 *      is ducked while the letter is read. A tap (or Enter / Space) shows the rest at once.
 *   4. The sign-off, a tiny wax-seal sticker, then "Continue" right under the letter.
 *
 * The letter, names and initials are user text: they are only ever inserted with textContent.
 * All art is drawn here as inline SVG (no image files).
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate, abortError, clamp } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/letter.js';

register(strings);

const DEVANAGARI = /[\u0900-\u097F]/;

const T = {
  hint: 1200,        // scene start -> "Tap to open" + gesture ring
  // after the tap
  flap: 150,         // -> flap starts to swing open
  flapDur: 640,
  card: 540,         // -> the letter starts to slide out of the envelope
  cardDur: 980,
  drop: 1260,        // -> the envelope starts to sink away (the letter stays)
  dropDur: 640,
  peekOut: 1280,     // -> the little preview on the card fades (it becomes the real letter)
  swap: 1460,        // -> the letter unfolds into the centre, covering the sinking envelope
  grow: 860,
  rules: 380,        // swap -> the ruling fades in on the unfolding paper
  // once the letter has landed
  greet: 140,        // -> "Dear {name},"
  firstLine: 720,    // -> first line of the letter
  line: 480,         // between lines (slower never; faster for long letters)
  maxReveal: 7000,   // the whole body reveal stays under this
  minLine: 150,
  fastLine: 70,      // after a tap to show the rest
  sign: 460,         // last line -> "With all my love,"
  signStagger: 300,  // -> "— {from}"
  sticker: 380,      // -> wax-seal sticker
  cta: 560,          // -> continue button
};
const CTA_GAP = 20;  // letter -> continue button (the slot under the letter is 20 + 56 px)

/* ------------------------------------------------------------------ art (our own, no user data) */

/** A heart centred on 0,0, 24 x 22 units. */
const HEART = 'M0 10.4C-2.4 8.4-12 1.6-12-4.4c0-4.4 3.2-7.2 6.8-7.2 2.4 0 4.4 1.2 5.2 3.2.8-2 2.8-3.2 5.2-3.2 3.6 0 6.8 2.8 6.8 7.2C12 1.6 2.4 8.4 0 10.4z';
/** Top flap, closed (viewBox 300 x 120, hinge on the top edge, rounded tip at the bottom). */
const FLAP = 'M8 0H292Q299 0 295 4L162 112Q150 121 138 112L5 4Q1 0 8 0Z';
/** The same flap seen from inside once it is open (tip at the top, hinge at the bottom). */
const FLAP_IN = 'M8 120H292Q299 120 295 116L162 8Q150-1 138 8L5 116Q1 120 8 120Z';
/** The liner, inset from the flap's edges so a band of paper shows around it. */
const LINER_IN = 'M22 120H278L159 21Q150 13.5 141 21Z';
/** Pocket flaps on the front (viewBox 300 x 190). */
const SIDE_L = 'M0 0L141 100Q148 106 141 112L0 190Z';
const SIDE_R = 'M300 0L159 100Q152 106 159 112L300 190Z';
const BOTTOM = 'M0 190L135 95Q150 85 165 95L300 190Z';
const BOTTOM_EDGE = 'M0 190L135 95Q150 85 165 95L300 190';

/** Christmas colours for the same envelope: paper, liner and wax, swapped one for one. */
const RED_PAPER = {
  '#faf0e1': '#e4475f', '#eedabd': '#c02a45', '#f3e3cb': '#cf344e', '#e3caa6': '#a81e39', '#fdf6ea': '#ee5a70', '#eed9bb': '#c52c47',
  '#fcf5e9': '#ea4c64', '#efdcc1': '#bb2541', '#f3e2c8': '#a81e39', '#f2e0c4': '#b52540', '#a7774a': '#5c0a1d', '#a17044': '#5c0a1d',
  '#f6d3da': '#fff5ee', '#e195a9': '#2f9e62',
  '#f6909f': '#fff0b8', '#df4767': '#f4c352', '#ba2547': '#d0922a', '#84112d': '#8d5a12', '#d33b5b': '#ecb445', '#a71e3d': '#bd8120', '#ffa3b6': '#fff3c9',
};
const recolour = (svg) => { let m = svg.outerHTML; for (const [a, b] of Object.entries(RED_PAPER)) m = m.split(a).join(b); return fromHTML(m); };

/** A wavy wax blob of radius r (deterministic, so every seal is the same shape). */
function blobPath(r) {
  const n = 96;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.036 * Math.sin(a * 9 + 0.7) + 0.022 * Math.sin(a * 4 + 2.1) + 0.012 * Math.sin(a * 17);
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * r * k).toFixed(2)} ${(Math.sin(a) * r * k).toFixed(2)}`;
  }
  return `${d}Z`;
}
const BLOB = blobPath(47);

function sealArt(id) {
  return fromHTML(`<svg class="lt-seal__art" viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="${id}-wax" gradientUnits="userSpaceOnUse" cx="-16" cy="-18" r="76">
        <stop offset="0" stop-color="#f6909f"/>
        <stop offset="0.3" stop-color="#df4767"/>
        <stop offset="0.7" stop-color="#ba2547"/>
        <stop offset="1" stop-color="#84112d"/>
      </radialGradient>
      <radialGradient id="${id}-well" gradientUnits="userSpaceOnUse" cx="5" cy="7" r="40">
        <stop offset="0" stop-color="#d33b5b"/>
        <stop offset="1" stop-color="#a71e3d"/>
      </radialGradient>
    </defs>
    <path d="${BLOB}" fill="url(#${id}-wax)"/>
    <circle r="32" fill="url(#${id}-well)"/>
    <path d="M-28.1 16.2A32.4 32.4 0 0 1 16.2-28.1" fill="none" stroke="#5c0a1d" stroke-opacity="0.5" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M28.1-16.2A32.4 32.4 0 0 1-16.2 28.1" fill="none" stroke="#ffa3b6" stroke-opacity="0.55" stroke-width="1.8" stroke-linecap="round"/>
    <circle r="26.5" fill="none" stroke="#ffd3dc" stroke-opacity="0.38" stroke-width="1.3" stroke-dasharray="0.1 3.6" stroke-linecap="round"/>
    <ellipse cx="-24" cy="-29" rx="10" ry="4.6" transform="rotate(-38 -24 -29)" fill="#ffffff" opacity="0.3"/>
  </svg>`);
}

/** A debossed heart for the middle of a seal (used when there is no initial, and on the sticker). */
function heartArt(cls) {
  return fromHTML(`<svg class="${cls}" viewBox="-16 -16 32 32" aria-hidden="true" focusable="false">
    <path d="${HEART}" transform="translate(0 1.2)" fill="#ffa9bb" opacity="0.5"/>
    <path d="${HEART}" fill="#8a1532"/>
  </svg>`);
}

function sparkArt() {
  return fromHTML(`<svg class="lt-hint__spark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 2.5Q13.2 10.8 21.5 12 13.2 13.2 12 21.5 10.8 13.2 2.5 12 10.8 10.8 12 2.5z"/>
  </svg>`);
}

function envelopeArt(id) {
  const back = fromHTML(`<svg class="lt-svg" viewBox="0 0 300 190" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="${id}-liner" width="20" height="20" patternUnits="userSpaceOnUse">
        <rect width="20" height="20" fill="#f6d3da"/>
        <path d="${HEART}" transform="translate(5 5) scale(0.21)" fill="#e195a9" opacity="0.75"/>
        <path d="${HEART}" transform="translate(15 15) scale(0.21)" fill="#e195a9" opacity="0.75"/>
        <circle cx="15" cy="5" r="0.9" fill="#fffafa" opacity="0.9"/>
        <circle cx="5" cy="15" r="0.9" fill="#fffafa" opacity="0.9"/>
      </pattern>
      <linearGradient id="${id}-deep" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4a1424" stop-opacity="0.5"/>
        <stop offset="0.55" stop-color="#4a1424" stop-opacity="0.16"/>
        <stop offset="1" stop-color="#4a1424" stop-opacity="0.06"/>
      </linearGradient>
    </defs>
    <rect width="300" height="190" rx="10" fill="#f3e2c8"/>
    <rect x="9" y="7" width="282" height="176" rx="5" fill="url(#${id}-liner)"/>
    <rect width="300" height="190" rx="10" fill="url(#${id}-deep)"/>
  </svg>`);

  const front = fromHTML(`<svg class="lt-svg" viewBox="0 0 300 190" aria-hidden="true" focusable="false">
    <defs>
      <clipPath id="${id}-clip"><rect width="300" height="190" rx="10"/></clipPath>
      <linearGradient id="${id}-l" x1="0" y1="0" x2="1" y2="0.6">
        <stop offset="0" stop-color="#faf0e1"/><stop offset="1" stop-color="#eedabd"/>
      </linearGradient>
      <linearGradient id="${id}-r" x1="1" y1="0" x2="0" y2="0.6">
        <stop offset="0" stop-color="#f3e3cb"/><stop offset="1" stop-color="#e3caa6"/>
      </linearGradient>
      <linearGradient id="${id}-b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fdf6ea"/><stop offset="1" stop-color="#eed9bb"/>
      </linearGradient>
    </defs>
    <g clip-path="url(#${id}-clip)">
      <path d="${SIDE_L}" fill="url(#${id}-l)"/>
      <path d="${SIDE_R}" fill="url(#${id}-r)"/>
      <path d="${BOTTOM_EDGE}" fill="none" stroke="#6b3a17" stroke-opacity="0.06" stroke-width="10" stroke-linejoin="round"/>
      <path d="${BOTTOM_EDGE}" fill="none" stroke="#6b3a17" stroke-opacity="0.08" stroke-width="4" stroke-linejoin="round"/>
      <path d="${BOTTOM}" fill="url(#${id}-b)"/>
      <path d="M2 189L135 95Q150 85 165 95L298 189" fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="1.1"/>
      <path d="M0 0L141 100M300 0L159 100" stroke="#a7774a" stroke-opacity="0.3" stroke-width="1"/>
      <rect x="0.6" y="0.6" width="298.8" height="188.8" rx="9.5" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1.2"/>
    </g>
  </svg>`);

  const flapOut = fromHTML(`<svg class="lt-svg" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-f" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fcf5e9"/><stop offset="1" stop-color="#efdcc1"/>
      </linearGradient>
    </defs>
    <path d="${FLAP}" fill="url(#${id}-f)"/>
    <path d="${FLAP}" fill="none" stroke="#a17044" stroke-opacity="0.3" stroke-width="1"/>
    <path d="M10 1.6H290" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.2"/>
  </svg>`);

  const flapIn = fromHTML(`<svg class="lt-svg" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-fi" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#4a1424" stop-opacity="0.34"/>
        <stop offset="0.75" stop-color="#4a1424" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="${FLAP_IN}" fill="#f2e0c4"/>
    <path d="${LINER_IN}" fill="url(#${id}-liner)"/>
    <path d="${FLAP_IN}" fill="url(#${id}-fi)"/>
  </svg>`);

  return { back, front, flapOut, flapIn };
}

/** Christmas wax seal: champagne gold, with room for the embossed tree. */
function christmasSeal(id) {
  return fromHTML(`<svg class="lt-seal__art" viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="${id}-gold" gradientUnits="userSpaceOnUse" cx="-16" cy="-18" r="76">
        <stop offset="0" stop-color="#fff0b0"/>
        <stop offset="0.35" stop-color="#E8B85B"/>
        <stop offset="0.75" stop-color="#c8923a"/>
        <stop offset="1" stop-color="#8e611c"/>
      </radialGradient>
    </defs>
    <path d="${BLOB}" fill="url(#${id}-gold)"/>
    <circle r="34" fill="none" stroke="#8e611c" stroke-opacity="0.55" stroke-width="2.5"/>
    <circle r="29" fill="none" stroke="#fff1b8" stroke-opacity="0.55" stroke-width="1.4"/>
    <ellipse cx="-22" cy="-27" rx="10" ry="4.5" transform="rotate(-38 -22 -27)" fill="#fff" opacity="0.4"/>
  </svg>`);
}

/** Candy-cane border, fold lines, snowflakes and little trees on the Christmas envelope. */
function christmasEnvelopeDecor(id) {
  const flakes = (x, y) => `<g transform="translate(${x} ${y})" fill="none" stroke="#c9a98a" stroke-width="1.3" stroke-linecap="round" opacity="0.45">
    <path d="M0-13V13M-11.3-6.5L11.3 6.5M-11.3 6.5L11.3-6.5"/>
    <path d="M0-8l-3-3M0-8l3-3M0 8l-3 3M0 8l3 3"/>
  </g>`;
  const trees = Array.from({ length: 9 }, (_, i) => {
    const x = 28 + i * 30;
    const s = 12 + (i % 3) * 4;
    return `<path d="M${x} ${176 - s}l${s * 0.42} ${s}h-${s * 0.84}z" fill="#c9a184" opacity="0.38"/>`;
  }).join('');
  return `<svg class="lt-svg lt-x-decor" viewBox="0 0 300 190" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="${id}-cane" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="14" height="14" fill="#FFF0D9"/>
        <rect width="7" height="14" fill="#B51F32"/>
      </pattern>
      <clipPath id="${id}-edge"><path d="M10 0H290A10 10 0 0 1 300 10V180A10 10 0 0 1 290 190H10A10 10 0 0 1 0 180V10A10 10 0 0 1 10 0Z M10 8A2 2 0 0 0 8 10V180A2 2 0 0 0 10 182H290A2 2 0 0 0 292 180V10A2 2 0 0 0 290 8Z" fill-rule="evenodd"/></clipPath>
    </defs>
    <rect width="300" height="190" fill="url(#${id}-cane)" clip-path="url(#${id}-edge)"/>
    <path d="M8 4L150 112L292 4" fill="none" stroke="#d9bda0" stroke-width="1.3" opacity="0.8"/>
    <path d="M4 186L122 104M296 186L178 104" fill="none" stroke="#d9bda0" stroke-width="1.1" opacity="0.65"/>
    ${flakes(52, 128)}
    ${flakes(248, 128)}
    ${trees}
  </svg>`;
}

/** Branches, snowy hills, pines, a lit tree and a cottage around the Christmas envelope. */
function christmasScenery(id) {
  const branch = (flip) => `<g ${flip ? 'transform="translate(400 0) scale(-1 1)"' : ''}>
    <path d="M-4 4C40 16 88 30 142 62" fill="none" stroke="#3b2418" stroke-width="5" stroke-linecap="round"/>
    <path d="M42 18C52 38 48 54 36 70" fill="none" stroke="#3b2418" stroke-width="3" stroke-linecap="round"/>
    ${Array.from({ length: 14 }, (_, i) => {
      const x = 4 + i * 10;
      const y = 8 + i * 3.8;
      return `<ellipse cx="${x}" cy="${y - 7}" rx="13" ry="4.6" transform="rotate(${-48 + (i % 3) * 9} ${x} ${y - 7})" fill="#174B35"/>
        <ellipse cx="${x + 3}" cy="${y + 7}" rx="12" ry="4.4" transform="rotate(${42 - (i % 2) * 12} ${x + 3} ${y + 7})" fill="#1f6242"/>
        <ellipse cx="${x + 1}" cy="${y}" rx="11" ry="3.6" transform="rotate(-8 ${x + 1} ${y})" fill="#2c7a50" opacity=".9"/>`;
    }).join('')}
    ${Array.from({ length: 6 }, (_, i) => {
      const x = 44 + i * 3;
      const y = 30 + i * 7;
      return `<ellipse cx="${x - 7}" cy="${y}" rx="10" ry="3.8" transform="rotate(-70 ${x - 7} ${y})" fill="#174B35"/>
        <ellipse cx="${x + 7}" cy="${y}" rx="10" ry="3.8" transform="rotate(70 ${x + 7} ${y})" fill="#1f6242"/>`;
    }).join('')}
    <circle cx="50" cy="30" r="5.2" fill="#B51F32"/><circle cx="60" cy="27" r="5.2" fill="#B51F32"/><circle cx="55" cy="38" r="5.2" fill="#c4263a"/>
    <circle cx="48" cy="28" r="1.5" fill="#ff8a94"/><circle cx="58" cy="25" r="1.5" fill="#ff8a94"/>
    <circle cx="104" cy="48" r="4.4" fill="#B51F32"/><circle cx="112" cy="45" r="4.4" fill="#c4263a"/><circle cx="108" cy="54" r="4.4" fill="#B51F32"/>
    <circle cx="28" cy="18" r="6" fill="#ffd36a" opacity=".25"/><circle cx="28" cy="18" r="2.8" fill="#ffe29a"/>
    <circle cx="78" cy="34" r="6" fill="#ffd36a" opacity=".25"/><circle cx="78" cy="34" r="2.8" fill="#ffe29a"/>
    <circle cx="126" cy="56" r="6" fill="#ffd36a" opacity=".25"/><circle cx="126" cy="56" r="2.8" fill="#ffe29a"/>
  </g>`;
  const snow = Array.from({ length: 22 }, (_, i) => {
    const x = (7 + i * 37) % 97;
    const y = (6 + i * 23) % 92;
    const s = 1.2 + (i % 3) * 0.7;
    return `<span class="lt-x-flake" style="--x:${x}%;--y:${y}%;--s:${s}px;--d:${(8 + (i % 4) * 1.6).toFixed(1)}s;--delay:${(-(i * 0.43)).toFixed(2)}s"></span>`;
  }).join('');
  return `<div class="lt-x-scenery" aria-hidden="true">
    <div class="lt-x-snow">${snow}</div>
    <svg class="lt-x-branches" viewBox="0 0 400 110" preserveAspectRatio="xMidYMin meet" focusable="false">
      ${branch(false)}${branch(true)}
    </svg>
    <svg class="lt-x-bottom" viewBox="0 0 400 150" preserveAspectRatio="none" focusable="false">
      <defs>
        <linearGradient id="${id}-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d9d4"/><stop offset="1" stop-color="#d9aeb0"/></linearGradient>
      </defs>
      <path d="M18 112L28 82H22L34 58H28L38 38L48 58H42L54 82H48L58 112Z" fill="#2a0712"/>
      <path d="M52 114L64 78H57L72 48H65L78 24L91 48H84L99 78H92L104 114Z" fill="#230610"/>
      <path d="M112 114L122 86H116L130 60L144 86H138L148 114Z" fill="#2a0712"/>
      <path d="M300 112L310 84H304L318 60H312L324 40L336 60H330L344 84H338L348 112Z" fill="#230610"/>
      <path d="M0 112C70 92 140 104 210 108S340 94 400 104V150H0Z" fill="url(#${id}-snow)"/>
      <g transform="translate(236 58)">
        <path d="M22 58L4 58L14 40H8L18 24H13L22 6L31 24H26L36 40H30L40 58Z" fill="#174B35"/>
        <circle cx="22" cy="20" r="1.8" fill="#ffd36a"/><circle cx="16" cy="34" r="1.8" fill="#ffd36a"/><circle cx="28" cy="36" r="1.8" fill="#ff8fa0"/>
        <circle cx="14" cy="50" r="1.8" fill="#ffd36a"/><circle cx="30" cy="50" r="1.8" fill="#7cc8ff"/><circle cx="22" cy="44" r="1.8" fill="#ffd36a"/>
        <circle cx="22" cy="36" r="7" fill="#ffd36a" opacity=".18"/>
      </g>
      <g transform="translate(286 50)">
        <path d="M8 30L36 8L64 30V66H8Z" fill="#7a3b2a"/>
        <path d="M8 30L36 8L64 30V36H8Z" fill="#63301f"/>
        <path d="M4 32L36 6L68 32L64 36L36 13L8 36Z" fill="#fff4ec"/>
        <path d="M12 30L36 12L60 30" fill="none" stroke="#e7cfc8" stroke-width="2"/>
        <rect x="30" y="44" width="13" height="22" fill="#3b1a12"/>
        <rect x="14" y="38" width="11" height="11" fill="#ffcf6a"/>
        <rect x="48" y="38" width="11" height="11" fill="#ffcf6a"/>
        <rect x="52" y="8" width="7" height="14" fill="#5a2a1e"/>
        <path d="M55 6C58 -2 50 -4 54 -12C60 -8 56 -2 60 2" fill="none" stroke="#e8d6d0" stroke-width="3" stroke-linecap="round" opacity=".7"/>
      </g>
    </svg>
  </div>`;
}

/* ------------------------------------------------------------------ helpers */

/** Resolve with `p`, or reject with an AbortError as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(p).then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
    );
  });
}

/** Vibration needs a prior user gesture; calling it earlier only logs an intervention. */
function buzz(pattern) {
  const ua = navigator.userActivation;
  if (!ua || ua.hasBeenActive) vibrate(pattern);
}

/**
 * The first syllable (akshara) of a Devanagari word: a consonant cluster with its vowel sign,
 * or an independent vowel. Hindi abbreviates names this way (राम कुमार -> रा. कु.), and a bare
 * र in a bold face would read like the rupee sign.
 */
const DEVA_AKSHARA = /^(?:[\u0915-\u0939\u0958-\u095F\u0978-\u097F]\u093C?(?:\u094D[\u0915-\u0939\u0958-\u095F\u0978-\u097F]\u093C?)*[\u093A\u093B\u093E-\u094C\u094E\u094F\u0955-\u0957\u0962\u0963]*|[\u0904-\u0914\u0960\u0961\u0972-\u0977][\u093A\u093B\u093E-\u094C\u094E\u094F\u0955-\u0957\u0962\u0963]*)[\u0900-\u0903]?/;

/** The first letter of a name, for the wax seal ("owen" -> "O", "राहुल" -> "रा"). */
function initialOf(name) {
  const s = String(name || '').trim();
  if (!s) return '';
  if (DEVANAGARI.test(s[0])) {
    const m = s.match(DEVA_AKSHARA);
    if (m) return m[0];
  }
  let first = Array.from(s)[0];
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const it = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)[Symbol.iterator]().next();
    if (!it.done) first = it.value.segment;
  }
  return first.toLocaleUpperCase();
}

/** Tidy the letter's whitespace without touching its words. */
function tidyLetter(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Ask the browser for the handwriting faces (and the Devanagari one if needed) ahead of time. */
function warmFonts(letter) {
  const fonts = document.fonts;
  if (!fonts || !fonts.load) return Promise.resolve();
  const sample = String(letter || '').slice(0, 160) || 'Dear';
  const jobs = [
    fonts.load('400 18px "Shantell Sans"', sample),
    fonts.load('600 18px "Shantell Sans"', 'Dear,'),
    fonts.load('italic 400 18px "Shantell Sans"', 'With all my love'),
  ];
  if (DEVANAGARI.test(sample) || document.documentElement.lang === 'hi') {
    jobs.push(fonts.load('400 18px Kalam', `${sample} प्रिय`), fonts.load('700 18px Kalam', 'प्रिय'));
  }
  return Promise.all(jobs.map((p) => Promise.resolve(p).catch(() => null)));
}

/**
 * Shrink a line of text (title, greeting, signature) until a long name fits instead of being
 * broken mid-word. With oneLine, first try to keep the whole thing on one line (down to ~72%),
 * otherwise just make the longest word fit (down to minRatio). CSS wraps anything still too long.
 */
function fitText(el, { oneLine = false, minRatio = 0.62 } = {}) {
  if (!el.isConnected) return;
  el.style.fontSize = '';
  const base = parseFloat(getComputedStyle(el).fontSize) || 16;
  const over = () => el.scrollWidth > el.clientWidth + 1;
  const shrink = (floor) => {
    let size = base;
    el.style.fontSize = '';
    while (over() && size > floor) {
      size = Math.max(floor, size - 0.5);
      el.style.fontSize = `${size}px`;
    }
    return !over();
  };
  el.classList.add('lt-fitting');
  let done = false;
  if (oneLine) {
    el.classList.add('lt-oneline');
    done = shrink(base * 0.72);
    el.classList.remove('lt-oneline');
  }
  if (!done) shrink(Math.max(11, base * minRatio));
  el.classList.remove('lt-fitting');
}

/* ------------------------------------------------------------------ scene */

export default {
  id: 'letter',
  backdrop: 'night',
  chrome: 'dark',

  preload(gift) {
    warmFonts(gift.letter);
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reduced = prefersReducedMotion();
    const uid = `lt${Math.random().toString(36).slice(2, 8)}`;
    const toName = ctx.names.toFirst;
    const fromName = ctx.names.fromFirst;
    const fontsReady = warmFonts(ctx.gift.letter);

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return id;
    };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });
    const checkAbort = () => { if (signal.aborted) throw abortError(); };
    const anim = (el, frames, opts) => untilAbort(animate(el, frames, opts), signal);

    /* ---- the envelope ---- */
    const title = h('h2', { class: 'scene-title lt-title' });
    const sub = h('p', { class: 'scene-sub lt-sub' });
    const head = h('header', { class: 'lt-head' }, title, sub);

    const red = ctx.gift.occasion === 'christmas';
    if (red) stage.classList.add('is-christmas');
    // The Christmas envelope is warm ivory, like the approved design, so it keeps the ivory paper.
    const tint = (svg) => svg;
    const art = Object.fromEntries(Object.entries(envelopeArt(uid)).map(([k, svg]) => [k, tint(svg)]));
    const peek = h('span', { class: 'lt-peek' });
    const card = h('span', { class: 'lt-env__card' },
      h('span', { class: 'lt-peek__in' }, peek,
        [1, 2, 3, 4].map(() => h('i', { class: 'lt-peek__line' })),
        h('i', { class: 'lt-peek__line lt-peek__line--sign' })));
    const back = h('span', { class: 'lt-env__back' }, art.back);
    const flap = h('span', { class: 'lt-env__flap' },
      h('span', { class: 'lt-flap__face' }, art.flapOut),
      h('span', { class: 'lt-flap__face lt-flap__face--in' }, art.flapIn));
    const front = h('span', { class: 'lt-env__front' }, art.front);
    const initial = initialOf(fromName);
    const sealMark = red
      ? fromHTML(`<svg class="lt-seal__tree" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
          <path d="M20 4l7 10h-4l6 9h-5l7 10H9l7-10h-5l6-9h-4z" fill="#8a5a16"/>
          <rect x="18" y="32" width="4" height="5" fill="#8a5a16"/>
        </svg>`)
      : initial ? h('span', { class: ['lt-seal__mark', DEVANAGARI.test(initial) && 'is-deva'], text: initial }) : heartArt('lt-seal__heart');
    const seal = h('span', { class: 'lt-seal' }, red ? christmasSeal(`${uid}-s`) : tint(sealArt(`${uid}-s`)), sealMark);
    const ribbon = red ? h('span', { class: 'lt-x-ribbon', attrs: { 'aria-hidden': 'true' } }) : null;
    const holly = red ? fromHTML(`<svg class="lt-x-holly" viewBox="0 0 120 60" aria-hidden="true" focusable="false">
      <path d="M58 34C40 12 18 12 6 24C18 26 20 34 14 42C30 44 44 42 58 34Z" fill="#174B35"/>
      <path d="M62 34C80 12 102 12 114 24C102 26 100 34 106 42C90 44 76 42 62 34Z" fill="#1f6242"/>
      <path d="M58 34C44 26 28 24 12 26M62 34C76 26 92 24 108 26" fill="none" stroke="#2f7d52" stroke-width="1.5"/>
      <circle cx="52" cy="30" r="7" fill="#B51F32"/><circle cx="68" cy="30" r="7" fill="#c4263a"/><circle cx="60" cy="20" r="7" fill="#d3323f"/>
      <circle cx="50" cy="28" r="2" fill="#ff8a94"/><circle cx="66" cy="28" r="2" fill="#ff8a94"/><circle cx="58" cy="18" r="2" fill="#ff8a94"/>
    </svg>`) : null;
    const envDecor = red ? fromHTML(christmasEnvelopeDecor(uid)) : null;
    const env = h('button', { class: 'lt-env', type: 'button' }, back, flap, card, front, envDecor, ribbon, seal, holly);
    const glow = h('span', { class: 'lt-glow', attrs: { 'aria-hidden': 'true' } });
    const floater = h('div', { class: 'lt-float' }, env);
    const envWrap = h('div', { class: 'lt-envwrap' }, glow, floater);
    const hintText = h('span');
    const hint = h('p', { class: 'lt-hint', attrs: { 'aria-hidden': 'true' } }, sparkArt(), hintText);
    const divider = red ? fromHTML(`<svg class="lt-x-divider" viewBox="0 0 240 24" aria-hidden="true" focusable="false">
      <path d="M4 12H98M142 12H236" stroke="#E8B85B" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M98 12l6-4 6 4-6 4zM130 12l6-4 6 4-6 4z" fill="#E8B85B"/>
      <path d="M120 2l6 8h-3l5 7h-4l5 6h-18l5-6h-4l5-7h-3z" fill="#E8B85B"/>
    </svg>`) : null;
    if (divider) head.append(divider);
    const scenery = red ? fromHTML(christmasScenery(uid)) : null;
    const intro = h('div', { class: 'lt-intro' }, head, envWrap, hint);
    if (scenery) intro.prepend(scenery);

    /* ---- the letter (laid out hidden; shown once the envelope is open) ---- */
    const greet = h('p', { class: 'lt-greet' });
    const probe = h('span', { class: 'lt-probe', attrs: { 'aria-hidden': 'true' } });
    const body = h('div', { class: 'lt-body', attrs: { dir: 'auto' } });
    const signoff = h('p', { class: 'lt-signoff' });
    const signature = h('p', { class: 'lt-signature' });
    const sticker = h('span', { class: 'lt-sticker', attrs: { 'aria-hidden': 'true' } }, tint(sealArt(`${uid}-k`)), heartArt('lt-sticker__heart'));
    const content = h('div', { class: 'lt-content' }, greet, body, h('div', { class: 'lt-sign' }, signoff, signature), sticker);
    const scroller = h('div', { class: 'lt-scroll', dataset: { fade: 'none' } }, content);
    const tape = h('span', { class: 'lt-tape', attrs: { 'aria-hidden': 'true' } });
    const paper = h('article', { class: 'lt-paper' }, tape, scroller);
    const slot = h('div', { class: 'lt-slot', attrs: { 'aria-hidden': 'true' } });
    const letterView = h('div', { class: 'lt-letter' }, paper, slot);

    stage.append(intro, letterView);

    /* ---- state ---- */
    let phase = 'closed';      // closed -> opening -> reading -> done
    let words = [];
    let groups = [];
    let dirty = true;
    let lhPx = 30;
    let usingFallback = false;
    let skip = false;
    let wake = null;
    let userScrolled = false;
    let ducked = false;
    let ctaShown = false;
    let keyboardMode = false;

    /* ---- strings (re-rendered on language change) ---- */
    const greeting = () => (toName ? t('letter.greeting', { name: toName }) : t('letter.greetingAnon'));
    const letterText = () => {
      const own = tidyLetter(ctx.gift.letter);
      if (own) return { text: own, fallback: false };
      return { text: toName ? t('letter.fallback', { name: toName }) : t('letter.fallbackAnon'), fallback: true };
    };
    const updateDeva = () => {
      const deva = DEVANAGARI.test(body.textContent);
      if (paper.classList.contains('is-deva') !== deva) {
        paper.classList.toggle('is-deva', deva);
        dirty = true;
      }
    };
    const render = () => {
      title.textContent = toName ? t('letter.title', { name: toName }) : t('letter.titleAnon');
      sub.textContent = red ? t('letter.sub') : fromName ? t('letter.sub', { from: fromName }) : t('letter.subAnon');
      hintText.textContent = t('letter.hint');
      env.setAttribute('aria-label', t('letter.openAria'));
      peek.textContent = greeting();
      greet.textContent = greeting();
      signoff.textContent = t('letter.signoff');
      signature.textContent = fromName ? t('letter.signature', { from: fromName }) : t('letter.signatureAnon');
      paper.setAttribute('aria-label', fromName ? t('letter.aria', { from: fromName }) : t('letter.ariaAnon'));
      const cta = stage.querySelector('.film-cta');
      if (cta) cta.textContent = t('film.continue');
      updateDeva();
      fitAll();
    };
    const fitAll = () => {
      fitText(title);
      fitText(sub);
      fitText(greet, { oneLine: true });
      fitText(signature, { oneLine: true });
    };
    render();
    ctx.onLang(() => {
      render();
      if (usingFallback && words.length) rebuildFallback();
      layoutChanged();
    });

    /* ---- the letter body: one span per word, spaces and line breaks kept as text ---- */
    function buildBody(text) {
      body.replaceChildren(probe);
      words = [];
      for (const part of text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          body.appendChild(document.createTextNode(part));
        } else {
          const w = document.createElement('span');
          w.className = 'lt-w';
          w.textContent = part;
          body.appendChild(w);
          words.push(w);
        }
      }
      dirty = true;
      updateDeva();
    }

    /** Group the word spans into visual lines by their offsetTop (transforms don't affect it). */
    function measure() {
      lhPx = parseFloat(getComputedStyle(body).lineHeight) || lhPx;
      groups = [];
      let cur = null;
      let top = 0;
      for (const w of words) {
        const y = w.offsetTop;
        if (!cur || Math.abs(y - top) > lhPx * 0.5) {
          cur = [];
          groups.push(cur);
          top = y;
        }
        cur.push(w);
      }
      dirty = false;
    }

    /** Put the ruling just under the first line's baseline, every line-height after that. */
    function measureRules() {
      const fs = parseFloat(getComputedStyle(body).fontSize) || 18;
      const y = body.offsetTop + probe.offsetTop + Math.round(fs * 0.17);
      content.style.setProperty('--rule-y', `${y}px`);
    }

    function rebuildFallback() {
      if (dirty) measure();
      const shown = groups.filter((g) => g.every((w) => w.classList.contains('is-on'))).length;
      buildBody(letterText().text);
      measure();
      groups.slice(0, shown).forEach((g) => g.forEach((w) => w.classList.add('is-on', 'is-instant')));
    }

    /* ---- scrolling inside the letter (long letters, short screens) ---- */
    function updateFade() {
      const max = scroller.scrollHeight - scroller.clientHeight;
      // A long letter scrolls: keyboard users can then tab to it and use the arrow keys.
      scroller.tabIndex = max > 2 ? 0 : -1;
      if (max <= 2) { scroller.dataset.fade = 'none'; return; }
      const top = scroller.scrollTop > 2;
      const bottom = scroller.scrollTop < max - 2;
      scroller.dataset.fade = top && bottom ? 'both' : top ? 'top' : bottom ? 'bottom' : 'none';
    }
    ctx.listen(scroller, 'scroll', updateFade, { passive: true });
    const manual = () => { if (phase === 'reading' || phase === 'done') userScrolled = true; };
    ctx.listen(scroller, 'wheel', manual, { passive: true });
    ctx.listen(scroller, 'touchmove', manual, { passive: true });

    function scrollToY(y) {
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 1) return;
      const target = clamp(y, 0, max);
      if (target > scroller.scrollTop + 1) scroller.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
    }
    /** Keep the newest line (plus one line of air) in view, unless the reader scrolled away. */
    function follow(line) {
      if (userScrolled) return;
      scrollToY(body.offsetTop + line[0].offsetTop + lhPx * 2 - scroller.clientHeight);
    }
    function followEnd() {
      if (!userScrolled) scrollToY(scroller.scrollHeight);
    }

    /* ---- continue button, tucked right under the letter ---- */
    function placeCta() {
      const sr = stage.getBoundingClientRect();
      const r = slot.getBoundingClientRect();
      stage.style.setProperty('--lt-cta-y', `${(r.top - sr.top + CTA_GAP).toFixed(1)}px`);
    }

    function layoutChanged() {
      dirty = true;
      if (phase === 'closed') return;
      measureRules();
      updateFade();
      if (ctaShown) placeCta();
    }
    const ro = new ResizeObserver(layoutChanged);
    ro.observe(body);
    ro.observe(paper);
    ro.observe(letterView);
    ctx.cleanup(() => ro.disconnect());
    let refitTimer = 0;
    const refit = () => {
      clearTimeout(refitTimer);
      refitTimer = later(fitAll, 120);
    };
    ctx.listen(window, 'resize', refit);
    if (document.fonts) {
      ctx.listen(document.fonts, 'loadingdone', () => { refit(); layoutChanged(); });
    }

    /* ---- input ---- */
    let resolveOpen;
    const opened = new Promise((r) => { resolveOpen = r; });
    const open = () => {
      if (phase !== 'closed') return;
      phase = 'opening';
      resolveOpen();
    };
    ctx.listen(env, 'click', open);

    function skipReveal() {
      if (phase !== 'reading' || skip) return;
      skip = true;
      if (wake) wake();
    }
    ctx.listen(letterView, 'click', skipReveal);

    ctx.listen(document, 'keydown', (e) => {
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) keyboardMode = true;
    }, true);
    ctx.listen(document, 'pointerdown', () => { keyboardMode = false; }, true);
    // Enter / Space anywhere (not on another control) opens the envelope, then shows the rest.
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      if (phase === 'closed') { e.preventDefault(); open(); } else if (phase === 'reading') { e.preventDefault(); skipReveal(); }
    });

    /* ---- hint ---- */
    let hintOff = null;
    const clearHint = () => { if (hintOff) { hintOff(); hintOff = null; } };
    ctx.cleanup(clearHint);
    later(() => {
      if (phase !== 'closed') return;
      hint.classList.add('is-in');
      hintOff = ctx.gestureHint(seal, 'tap');
    }, T.hint);

    ctx.cleanup(() => { if (ducked) ctx.audio.unduck(); });

    /* ================================================================ 1. wait for the tap */
    await untilAbort(opened, signal);
    clearHint();
    hint.classList.remove('is-in');
    intro.inert = true;
    const { text, fallback } = letterText();
    usingFallback = fallback;
    buildBody(text);
    ctx.audio.sfx('paper');
    buzz([12, 40, 18]);

    // Fonts should be in long before this; never wait on them for more than a moment.
    const settleFonts = () => Promise.race([fontsReady, new Promise((r) => { later(r, 900); })]);

    /* ================================================================ 2. open it */
    if (reduced) {
      // No movement: the envelope cross-fades into the letter.
      animate(head, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, essential: true });
      animate(envWrap, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, essential: true });
      later(() => { intro.hidden = true; }, 460);
      await untilAbort(settleFonts(), signal);
      measure();
      measureRules();
      letterView.classList.add('is-on');
      paper.classList.add('is-ruled');
      await anim(paper, [{ opacity: 0 }, { opacity: 1 }], { duration: 560, delay: 80, easing: 'ease-out', essential: true });
    } else {
      // The envelope steadies (its bob and sway ease back to rest), the seal cracks.
      const cs = getComputedStyle(floater);
      const bob = cs.translate && cs.translate !== 'none' ? cs.translate : '0px 0px';
      const sway = cs.rotate && cs.rotate !== 'none' ? cs.rotate : '0deg';
      floater.classList.add('is-still');
      animate(floater, [{ translate: bob, rotate: sway }, { translate: '0px 0px', rotate: '0deg' }], { duration: 380, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' });
      animate(env, [{ transform: 'scale(1)' }, { transform: 'scale(0.965)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 360, easing: 'ease-out' });
      animate(head, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 420, easing: 'ease-in' });
      {
        const r = seal.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (red) {
          seal.classList.add('is-glowing');
          if (ribbon) animate(ribbon, [{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 200 });
          if (holly) animate(holly, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: 150 });
          animate(seal, [
            { transform: 'scale(1)', opacity: 1, filter: 'drop-shadow(0 0 0 rgba(255, 220, 130, 0))' },
            { transform: 'scale(1.16)', opacity: 1, filter: 'drop-shadow(0 0 18px rgba(255, 220, 130, 0.95))', offset: 0.4 },
            { transform: 'scale(1.3)', opacity: 0, filter: 'drop-shadow(0 0 26px rgba(255, 220, 130, 0.4))' },
          ], { duration: 700, easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)' });
          later(() => {
            ctx.fx.sparkles({ x, y, count: 22, radius: 80, colors: ['#fff1b8', '#E8B85B', '#f6d27a', '#ffffff'] });
            ctx.fx.shards({ x, y, color: '#E8B85B', count: 8 });
          }, 320);
        } else {
        animate(seal, [
          { transform: 'scale(1) rotate(0deg)', opacity: 1 },
          { transform: 'scale(1.18) rotate(-8deg)', opacity: 1, offset: 0.28 },
          { transform: 'scale(0.3) rotate(28deg)', opacity: 0 },
        ], { duration: 440, easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)' });
        ctx.fx.shards({ x, y, color: '#c6304f', count: 8 });
        ctx.fx.shards({ x, y, color: '#ea6c88', count: 6 });
        ctx.fx.sparkles({ x, y, count: 10, radius: 60, colors: ['#ffe3a3', '#ffd0dc', '#ffffff'] });
        }
      }
      await ctx.sleep(T.flap);

      // The flap swings open towards the viewer; past edge-on it tucks behind the letter.
      animate(flap, [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(180deg)' }], { duration: T.flapDur, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
      later(() => flap.classList.add('is-under'), T.flapDur / 2);
      await ctx.sleep(T.card - T.flap);

      // The letter slides all the way out, the recipient's name on top.
      ctx.audio.sfx('swoosh');
      animate(card, [{ transform: 'translateY(0)' }, { transform: 'translateY(-104%)' }], { duration: T.cardDur, easing: 'cubic-bezier(0.25, 0.75, 0.3, 1)' });
      later(() => {
        const r = card.getBoundingClientRect();
        if (red) ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.top - 8, count: 10, radius: 50, colors: ['#fff1b8', '#E8B85B', '#ffffff'] });
        else ctx.fx.hearts({ x: r.left + r.width / 2, y: r.top - 8, count: 7 });
      }, 320);
      later(() => animate(card.firstChild, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-in' }), T.peekOut - T.card);
      await ctx.sleep(T.drop - T.card);

      // The envelope sinks away from the letter. It stays opaque until the unfolding letter
      // covers it, so its layers never look see-through.
      for (const el of [back, flap, front, glow]) {
        animate(el, [
          { translate: '0 0', opacity: 1 },
          { translate: '0 30px', opacity: 1, offset: 0.45 },
          { translate: '0 90px', opacity: 0 },
        ], { duration: T.dropDur, easing: 'cubic-bezier(0.45, 0, 0.75, 0.6)' });
      }
      later(() => { intro.hidden = true; }, T.dropDur + 40);
      await untilAbort(Promise.all([settleFonts(), ctx.sleep(T.swap - T.drop)]), signal);

      // The letter unfolds into the centre (FLIP from the card that came out of the envelope).
      measure();
      measureRules();
      const from = card.getBoundingClientRect();
      letterView.classList.add('is-on');
      const to = paper.getBoundingClientRect();
      card.style.visibility = 'hidden';
      later(() => paper.classList.add('is-ruled'), T.rules);
      const sx = from.width / Math.max(1, to.width);
      const sy = from.height / Math.max(1, to.height);
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      await anim(paper, [
        { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` },
        { transform: 'none' },
      ], { duration: T.grow, easing: 'cubic-bezier(0.2, 0.85, 0.25, 1)' });
    }
    checkAbort();

    /* ================================================================ 3. read it */
    paper.classList.add('is-ruled', 'is-landed');
    letterView.classList.add('is-landed');
    measureRules();
    updateFade();
    ctx.audio.sfx('chime', { notes: 3, spread: 0.09 });
    await ctx.sleep(T.greet);
    greet.classList.add('is-on');
    ctx.audio.duck(0.6);
    ducked = true;
    phase = 'reading';
    await ctx.sleep(T.firstLine - T.greet);

    const pause = (ms) => new Promise((resolve, reject) => {
      if (signal.aborted) { reject(abortError()); return; }
      const id = setTimeout(done, ms);
      function done() { clearTimeout(id); signal.removeEventListener('abort', onAbort); wake = null; resolve(); }
      function onAbort() { clearTimeout(id); wake = null; reject(abortError()); }
      signal.addEventListener('abort', onAbort, { once: true });
      wake = done;
    });

    if (dirty) measure();
    const interval = Math.round(clamp(T.maxReveal / Math.max(1, groups.length), T.minLine, T.line));
    for (;;) {
      if (dirty) measure();
      const line = groups.find((g) => g.some((w) => !w.classList.contains('is-on')));
      if (!line) break;
      const gap = skip ? T.fastLine : interval;
      const step = reduced ? 0 : Math.min(42, (gap * 0.55) / Math.max(1, line.length));
      line.forEach((w, i) => {
        w.style.setProperty('--d', `${Math.round(i * step)}ms`);
        w.classList.add('is-on');
      });
      follow(line);
      await pause(gap);
    }

    /* ================================================================ 4. sign-off, sticker, continue */
    await ctx.sleep(skip ? 220 : T.sign);
    signoff.classList.add('is-on');
    followEnd();
    await ctx.sleep(T.signStagger);
    signature.classList.add('is-on');
    followEnd();
    await ctx.sleep(T.sticker);
    sticker.classList.add('is-on');
    {
      // Its centre doesn't move while it pops in (it scales about its middle).
      const r = sticker.getBoundingClientRect();
      const sr = scroller.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (!reduced && y >= sr.top && y <= sr.bottom) ctx.fx.sparkles({ x, y, count: 8, radius: 44 });
    }
    ctx.audio.sfx('sparkle');
    phase = 'done';
    ctx.audio.unduck();
    ducked = false;
    await ctx.sleep(T.cta);

    placeCta();
    stage.classList.add('lt-cta-inline');
    ctaShown = true;
    const pressed = ctx.continueButton({});
    if (keyboardMode) {
      later(() => {
        const b = stage.querySelector('.film-cta');
        if (b && !b.disabled) b.focus({ preventScroll: true });
      }, 320);
    }
    await pressed;
  },
};
