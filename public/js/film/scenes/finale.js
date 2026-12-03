/**
 * Scene "finale": the last screen of the film.
 *
 *   1. "HAPPY BIRTHDAY" drops in line by line (two lines on narrow screens), then "{name}!"
 *      lands in gold handwriting with a burst of sparkles.
 *   2. Our own mascot pops in: a little cake buddy (frosting drips, party hat with a pom-pom,
 *      blushing cheeks, closed happy eyes) waving one arm and holding a heart balloon, coloured
 *      after the cake picked in the builder, over a slowly turning sunburst. It bobs, waves and
 *      the balloon sways (CSS, compositor-only). Tapping it makes it hop and sends up hearts.
 *   3. On entry: side confetti cannons, 5 s of confetti rain and the "confetti" sound.
 *   4. At 2.8 s a panel fades in: "Made with love, just for you — {from} 💛".
 *      Preview with ctx.finaleCta: a big pulsing "Send it to {name} 🎁" pill + link hint; the
 *      click calls ctx.finaleCta.onClick() and the builder takes over. finaleCta.label / .hint
 *      (strings, or functions so they follow language changes) replace ours; hint '' hides
 *      the hint; pulse: false keeps the pill still (e.g. "Open your link" once paid).
 *      Otherwise (recipient): "Watch again" (ctx.replay()) and a "Make one for someone 🎂" link.
 *      Enter/Space or a tap on the background before 2.8 s shows the panel at once.
 *   5. The finale never resolves: it stays until the player aborts it (Back, replay, destroy),
 *      then every timer and listener goes with ctx.signal.
 *
 * All art is drawn here as inline SVG (no image files). User text (names) only ever goes in
 * through textContent.
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate, abortError, charLength } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/finale.js';

register(strings);

const T = {
  lineA: 120,      // "HAPPY" starts to drop
  lineB: 260,      // "BIRTHDAY"
  name: 700,       // "{name}!" lands
  mascot: 1100,    // the cake buddy pops in
  panel: 2800,     // by-line + actions
  panelReduced: 1200,
  pulse: 900,      // panel shown -> CTA starts pulsing
  rain: 5000,
  hopLock: 760,    // one hop at a time
  ctaLock: 900,    // ignore double activation of the CTA
};

const DEVANAGARI = /[\u0900-\u097F]/;
/** The name shrinks to fit one line, but never below this; past it, it wraps. */
const NAME_MIN_PX = 17;

/* ------------------------------------------------------------------ art (our own, no user data) */

/** Mascot palettes, matched to the cake picked in the builder. */
const PALETTES = {
  chocolate: {
    sponge: '#c27a46', spongeLight: '#dc9b62', spongeShade: '#93522b',
    frost: '#5c2c1a', frostLight: '#86492c', frostShade: '#43200f', gloss: 0.34,
    band: '#f6d3a6', cheek: '#ff7f9f', cheekAlpha: 0.66,
    sprinkles: ['#ffd166', '#7ee0f0', '#ff9ec0', '#b8f08a', '#c7a8ff', '#fff3d6'],
  },
  strawberry: {
    sponge: '#ffd29b', spongeLight: '#ffe6c2', spongeShade: '#eda962',
    frost: '#ff86ab', frostLight: '#ffbdd2', frostShade: '#e8638e', gloss: 0.62,
    band: '#ff5d87', cheek: '#ff6b8e', cheekAlpha: 0.5,
    sprinkles: ['#ffffff', '#ffd166', '#7ee0f0', '#c7a8ff', '#b8f08a', '#ffffff'],
  },
  vanilla: {
    sponge: '#ffcd86', spongeLight: '#ffe3b6', spongeShade: '#eca754',
    frost: '#fff3d8', frostLight: '#ffffff', frostShade: '#f1d6a4', gloss: 0.95,
    band: '#ffb0c4', cheek: '#ff7a99', cheekAlpha: 0.52,
    sprinkles: ['#ff8fb1', '#62d3e6', '#ffc23d', '#a98bff', '#7ccf6c', '#ff8fb1'],
  },
};

const INK = '#3d1d14';
const OUTLINE = '#fff7ee';

/* viewBox 0 0 240 260; the body is centred on x = 108, the balloon floats on the right. */
const BODY = 'M48.5 170C48.5 140 76 123 108 123C140 123 167.5 140 167.5 170C168.6 186 168.6 199 166.2 211.5C163.6 225 152.5 233 138.5 233H77.5C63.5 233 52.4 225 49.8 211.5C47.4 199 47.4 186 48.5 170Z';
const ARM_L = 'M58 193Q40 191 31 166';
const ARM_R = 'M157 199Q173 203 182 192';
const HAND_L = [29.5, 160.5, 8.6];
const HAND_R = [184, 189, 8.2];
const FEET = [[84, 236], [132, 236]];
const HEART = 'M0 17C-6 12-24 2-24-9C-24-18-17.5-24-10.5-24C-5.5-24-1.6-21 0-16.5C1.6-21 5.5-24 10.5-24C17.5-24 24-18 24-9C24 2 6 12 0 17Z';
const BALLOON_AT = 'translate(194 66) rotate(8)';
const STRING = 'M191 88C199 111 177 134 186 158C190 169 185 180 184 186';
const HAT_AT = 'translate(113 122) rotate(13)';
const CONE = 'M-19 0L-2.2-49.5Q0-53 2.2-49.5L19 0Q0 5.5-19 0Z';
const MOUTH = 'M98 199Q108 216 118 199Q108 202.5 98 199Z';
/* frosting drips across the front, right to left: [centre x, length, half width] */
const DRIPS = [[160, 15, 5.6], [143, 22, 7], [126, 7.5, 5.6], [109, 13, 6], [91, 6.5, 5.4], [74, 19, 6.8], [57, 12, 5.6]];
/* sprinkles on the dome: [x, y, angle, colour index] */
const SPRINKLES = [[64, 151, -40, 0], [76, 138, 25, 1], [85, 155, 75, 2], [97, 143, -15, 3], [141, 137, -30, 4], [153, 151, 50, 0], [129, 150, 12, 1], [113, 147, -62, 2], [70, 163, 18, 5], [147, 163, -20, 3]];

const r1 = (v) => Math.round(v * 10) / 10;

/** The frosting cap: a dome with a wavy edge and rounded drips. */
function frostingPath() {
  const yb = (x) => 166 + 7 * (1 - ((x - 108) / 61) ** 2);
  const f = 2.6; // fillet where a drip leaves the edge
  let d = 'M47 166C47 136 75 119 108 119C141 119 169 136 169 166';
  let x = 169;
  for (const [cx, len, w] of DRIPS) {
    const xr = cx + w;
    const xl = cx - w;
    const y0 = yb(cx);
    const tip = y0 + Math.max(len, w + 1) - w;
    const mx = (x + xr + f) / 2;
    d += `Q${r1(mx)} ${r1(yb(mx) + 3)} ${r1(xr + f)} ${r1(yb(xr + f))}`;
    d += `Q${r1(xr)} ${r1(yb(xr))} ${r1(xr)} ${r1(yb(xr) + f)}`;
    d += `L${r1(xr)} ${r1(tip)}A${w} ${w} 0 0 1 ${r1(xl)} ${r1(tip)}`;
    d += `L${r1(xl)} ${r1(yb(xl) + f)}Q${r1(xl)} ${r1(yb(xl))} ${r1(xl - f)} ${r1(yb(xl - f))}`;
    x = xl - f;
  }
  const mx = (x + 47) / 2;
  d += `Q${r1(mx)} ${r1(yb(mx) + 3)} 47 166Z`;
  return d;
}
const FROST = frostingPath();

/**
 * The cake buddy as stacked SVG layers sharing one viewBox. Every outline sits behind every
 * fill (one clean sticker silhouette), and the parts that move (waving arm, balloon) live in
 * their own HTML layers so their animation is a compositor-only transform, not an SVG repaint.
 *   outline: body   outline: balloon   outline: arm   fill: balloon   fill: arm   fill: body
 */
function mascotArt(id, p) {
  const svg = (inner) => `<svg viewBox="0 0 240 260" aria-hidden="true" focusable="false">${inner}</svg>`;
  const outline = (inner) => svg(`<g fill="${OUTLINE}" stroke="${OUTLINE}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`);
  const sprinkles = SPRINKLES.map(([x, y, a, c]) => `<rect x="${x - 3.6}" y="${y - 1.35}" width="7.2" height="2.7" rx="1.35" fill="${p.sprinkles[c]}" transform="rotate(${a} ${x} ${y})"/>`).join('');
  const hand = ([cx, cy, r], extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
  const arm = (d, [cx, cy, r]) => `
    <path d="${d}" fill="none" stroke="${INK}" stroke-width="15.4" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${p.spongeShade}" stroke-width="12.4" stroke-linecap="round"/>
    ${hand([cx, cy, r], ` fill="${p.sponge}" stroke="${INK}" stroke-width="2.4"`)}`;

  const bodyOutline = outline(`
    <path d="${ARM_R}" fill="none" stroke-width="25"/>${hand(HAND_R)}
    ${FEET.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="8"/>`).join('')}
    <path d="${BODY}"/>
    <path d="${FROST}"/>
    <g transform="${HAT_AT}"><path d="${CONE}"/><ellipse cx="0" cy="0" rx="21.5" ry="5.6"/><circle cx="0" cy="-53" r="8.2"/></g>`);
  const balloonOutline = outline(`<path d="${HEART}" transform="${BALLOON_AT}"/>`);
  const armOutline = outline(`<path d="${ARM_L}" fill="none" stroke-width="25"/>${hand(HAND_L)}`);

  const balloon = svg(`
    <defs>
      <radialGradient id="${id}-heart" cx="0.34" cy="0.3" r="0.85">
        <stop offset="0" stop-color="#ffb0c4"/>
        <stop offset="0.38" stop-color="#ff5d86"/>
        <stop offset="1" stop-color="#c8204f"/>
      </radialGradient>
    </defs>
    <path d="${STRING}" fill="none" stroke="#fff0e2" stroke-width="1.7" stroke-linecap="round"/>
    <g class="fn-balloon" transform="${BALLOON_AT}">
      <path d="${HEART}" fill="url(#${id}-heart)" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M-3.4 22.2L0 16.6 3.4 22.2Q0 23.6-3.4 22.2Z" fill="#c8204f" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <ellipse cx="-12.5" cy="-12" rx="4.6" ry="7.4" transform="rotate(-36 -12.5 -12)" fill="#ffffff" opacity="0.78"/>
      <circle cx="-5.6" cy="-19.2" r="1.7" fill="#ffffff" opacity="0.85"/>
      <path d="M13 4.5Q17.5 0.5 18.8-5" fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2.2" stroke-linecap="round"/>
    </g>`);
  const wavingArm = svg(`${arm(ARM_L, HAND_L)}<circle cx="26.6" cy="157.4" r="2.3" fill="#ffffff" opacity="0.4"/>`);

  const body = svg(`
    <defs>
      <linearGradient id="${id}-body" x1="0" y1="0" x2="1" y2="0.35">
        <stop offset="0" stop-color="${p.spongeLight}"/>
        <stop offset="0.42" stop-color="${p.sponge}"/>
        <stop offset="1" stop-color="${p.spongeShade}"/>
      </linearGradient>
      <linearGradient id="${id}-frost" x1="0.2" y1="0" x2="0.75" y2="1">
        <stop offset="0" stop-color="${p.frostLight}"/>
        <stop offset="0.45" stop-color="${p.frost}"/>
        <stop offset="1" stop-color="${p.frostShade}"/>
      </linearGradient>
      <linearGradient id="${id}-hat" x1="0" y1="0" x2="1" y2="0.2">
        <stop offset="0" stop-color="#6ff0dd"/>
        <stop offset="0.55" stop-color="#2fc7b6"/>
        <stop offset="1" stop-color="#1b9c90"/>
      </linearGradient>
      <radialGradient id="${id}-pom" cx="0.36" cy="0.32" r="0.8">
        <stop offset="0" stop-color="#ffd9e4"/>
        <stop offset="0.55" stop-color="#ff8fb1"/>
        <stop offset="1" stop-color="#ea5f8b"/>
      </radialGradient>
      <clipPath id="${id}-cone"><path d="${CONE}"/></clipPath>
      <clipPath id="${id}-bodyclip"><path d="${BODY}"/></clipPath>
      <clipPath id="${id}-mouth"><path d="${MOUTH}"/></clipPath>
    </defs>

    ${arm(ARM_R, HAND_R)}
    ${FEET.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="8" fill="${p.spongeShade}" stroke="${INK}" stroke-width="2.4"/>`).join('')}

    <path d="${BODY}" fill="url(#${id}-body)"/>
    <g clip-path="url(#${id}-bodyclip)">
      <path d="M44 213Q108 228 172 213V221Q108 236 44 221Z" fill="${p.band}"/>
      <path d="M44 221Q108 236 172 221" fill="none" stroke="${INK}" stroke-opacity="0.12" stroke-width="2"/>
      <ellipse cx="150" cy="200" rx="18" ry="30" fill="${INK}" opacity="0.08"/>
      <ellipse cx="62" cy="198" rx="4.5" ry="13" fill="#ffffff" opacity="0.16"/>
    </g>
    <path d="${BODY}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>

    <path d="${FROST}" fill="url(#${id}-frost)" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M59 157C60 144 70 133 84 127.5" fill="none" stroke="#ffffff" stroke-opacity="${p.gloss}" stroke-width="4.6" stroke-linecap="round"/>
    <circle cx="91" cy="125.6" r="2.3" fill="#ffffff" opacity="${p.gloss}"/>
    ${sprinkles}

    <g fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round">
      <path d="M80 194.5Q88 184 96 194.5"/>
      <path d="M120 194.5Q128 184 136 194.5"/>
    </g>
    <ellipse cx="72" cy="204" rx="8.6" ry="5.2" fill="${p.cheek}" opacity="${p.cheekAlpha}"/>
    <ellipse cx="144" cy="204" rx="8.6" ry="5.2" fill="${p.cheek}" opacity="${p.cheekAlpha}"/>
    <circle cx="69" cy="202" r="1.5" fill="#ffffff" opacity="0.55"/>
    <circle cx="141" cy="202" r="1.5" fill="#ffffff" opacity="0.55"/>
    <path d="${MOUTH}" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="108" cy="207.4" rx="4.6" ry="3" fill="#ff7d92" clip-path="url(#${id}-mouth)"/>

    <g transform="${HAT_AT}">
      <path d="${CONE}" fill="url(#${id}-hat)"/>
      <g clip-path="url(#${id}-cone)" stroke="#fff3c4" stroke-width="5.4">
        <path d="M-26-6L26-24"/>
        <path d="M-26-24L26-42"/>
        <path d="M-26-42L26-60"/>
      </g>
      <path d="${CONE}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <ellipse cx="0" cy="0" rx="21.5" ry="5.6" fill="#fff6e6" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="-9" cy="0.6" r="1.6" fill="#ff8fb1"/><circle cx="0" cy="1.8" r="1.6" fill="#ffd166"/><circle cx="9" cy="0.6" r="1.6" fill="#7ee0f0"/>
      <circle cx="0" cy="-53" r="8.2" fill="url(#${id}-pom)" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="-2.8" cy="-55.6" r="2.2" fill="#ffffff" opacity="0.7"/>
    </g>`);

  return fromHTML(`<span class="fn-art">
    <span class="fn-layer">${bodyOutline}</span>
    <span class="fn-layer fn-sway">${balloonOutline}</span>
    <span class="fn-layer fn-wave">${armOutline}</span>
    <span class="fn-layer fn-sway">${balloon}</span>
    <span class="fn-layer fn-wave">${wavingArm}</span>
    <span class="fn-layer">${body}</span>
  </span>`);
}

function sparkArt(cls) {
  return fromHTML(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 1.5C12.8 8.4 15.6 11.2 22.5 12 15.6 12.8 12.8 15.6 12 22.5 11.2 15.6 8.4 12.8 1.5 12 8.4 11.2 11.2 8.4 12 1.5Z"/>
  </svg>`);
}

function heartArt(cls) {
  return fromHTML(`<svg class="${cls}" viewBox="-26 -26 52 46" aria-hidden="true" focusable="false"><path d="${HEART}"/></svg>`);
}

function replayArt() {
  return fromHTML(`<svg class="fn-again__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M5.2 13.4A7 7 0 1 0 7.4 6.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M7.9 2.9 7.2 6.9 11.2 7.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`);
}

/* ------------------------------------------------------------------ helpers */

/** A promise that only ever settles by rejecting when the scene is torn down. */
function untilAbort(signal) {
  return new Promise((_, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    signal.addEventListener('abort', () => reject(abortError()), { once: true });
  });
}

/**
 * How the viewer last interacted ('key' | 'pointer' | null), so moving focus to the main button
 * shows a focus ring for keyboard users only (Chrome would also ring it after a tap). Tracked
 * through ctx.listen: during the previous scene (from preload) and during this one, so no
 * listener outlives a scene.
 */
let lastInput = null;
function trackInput(ctx) {
  if (!ctx || typeof ctx.listen !== 'function') return;
  ctx.listen(document, 'keydown', () => { lastInput = 'key'; }, true);
  ctx.listen(document, 'pointerdown', () => { lastInput = 'pointer'; }, true);
}

/** Fill `el` with a translated template, putting `value` (raw user text) in a styled span. */
function fillWithName(el, template, value, cls) {
  const MARK = '\u0000';
  const [before, after = ''] = template.split(MARK);
  const span = h('b', { class: cls, text: value });
  el.replaceChildren(before, span, after);
  return span;
}

/* ------------------------------------------------------------------ scene */

export default {
  id: 'finale',
  backdrop: 'night',
  chrome: 'dark',

  preload(gift, ctx) {
    trackInput(ctx); // ctx is the scene before us; its listeners go when it ends
    // Warm the display faces so the greeting does not swap fonts as it lands.
    try {
      if (!document.fonts || !document.fonts.load) return;
      const faces = [
        ['800 64px "Bricolage Grotesque"', 'HAPPY BIRTHDAY'],
        ['600 64px "Shantell Sans"', 'Aa!'],
        ['800 64px "Baloo 2"', 'जन्मदिन मुबारक हो'],
        ['700 64px Kalam', 'अनन्या!'],
      ];
      for (const [font, text] of faces) document.fonts.load(font, text).catch(() => {});
    } catch { /* best effort */ }
  },

  async play(stage, ctx) {
    const { t, signal, names } = ctx;
    const reduced = prefersReducedMotion();
    const uid = `fn${Math.random().toString(36).slice(2, 8)}`;
    const palette = Object.prototype.hasOwnProperty.call(PALETTES, ctx.gift.cake) ? PALETTES[ctx.gift.cake] : PALETTES.chocolate;
    const cta = ctx.preview && ctx.finaleCta ? ctx.finaleCta : null;
    const toName = names.toFirst || '';
    const fromName = names.fromFirst || '';
    trackInput(ctx);

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return id;
    };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });
    // No clearFx() here: the player clears the FX canvas itself on replay and destroy, and a
    // cleanup (it runs a microtask after the abort) could wipe effects started right after.

    /* ---- DOM ---- */
    const lineA = h('span', { class: 'fn-line fn-line--a' });
    const lineB = h('span', { class: 'fn-line fn-line--b' });
    const title = h('span', { class: 'fn-title' }, lineA, h('span', { class: 'fn-gap', text: ' ' }), lineB);
    const nameEl = h('span', { class: ['fn-name', DEVANAGARI.test(toName) && 'is-deva'] });
    const heading = h('h2', { class: 'fn-heading' }, title, nameEl);
    const sparks = h('div', { class: 'fn-sparks', attrs: { 'aria-hidden': 'true' } },
      [1, 2, 3, 4, 5].map((i) => sparkArt(`fn-spark fn-spark--${i}`)));
    const head = h('div', { class: 'fn-head' }, sparks, heading);

    const art = mascotArt(uid, palette);
    const hop = h('span', { class: 'fn-hop' }, art);
    const floaters = h('span', { class: 'fn-floaters', attrs: { 'aria-hidden': 'true' } },
      [1, 2, 3].map((i) => heartArt(`fn-floater fn-floater--${i}`)));
    const bob = h('span', { class: 'fn-bob' }, hop, floaters);
    const shadow = h('span', { class: 'fn-shadow', attrs: { 'aria-hidden': 'true' } });
    const pop = h('span', { class: 'fn-pop' }, shadow, bob);
    const mascot = h('button', { class: 'fn-mascot', type: 'button' }, pop);
    const mascotSparks = h('span', { class: 'fn-msparks', attrs: { 'aria-hidden': 'true' } },
      [1, 2, 3].map((i) => sparkArt(`fn-mspark fn-mspark--${i}`)));
    const rays = h('span', { class: 'fn-rays', attrs: { 'aria-hidden': 'true' } });
    const stageMascot = h('div', { class: 'fn-stage-mascot' }, rays, mascotSparks, mascot);

    const byEl = h('p', { class: 'fn-by' });
    let primary = null;
    let ctaBtn = null;
    let ctaLabel = null;
    let hintEl = null;
    let againBtn = null;
    let againLabel = null;
    let makeLink = null;
    let actions;
    if (cta) {
      ctaLabel = h('span', { class: 'fn-cta__label' });
      ctaBtn = h('button', { class: 'fn-cta', type: 'button' },
        h('span', { class: 'fn-cta__halo', attrs: { 'aria-hidden': 'true' } }),
        h('span', { class: 'fn-cta__ring', attrs: { 'aria-hidden': 'true' } }),
        h('span', { class: 'fn-cta__face' }, h('span', { class: 'fn-cta__sheen', attrs: { 'aria-hidden': 'true' } }), ctaLabel));
      hintEl = h('p', { class: 'fn-hint', attrs: { id: `${uid}-hint` } });
      ctaBtn.setAttribute('aria-describedby', hintEl.id);
      actions = h('div', { class: 'fn-actions is-preview' }, ctaBtn, hintEl);
      primary = ctaBtn;
    } else {
      againLabel = h('span', { class: 'fn-again__label' });
      againBtn = h('button', { class: 'fn-again', type: 'button' }, replayArt(), againLabel);
      makeLink = h('a', { class: 'fn-make', attrs: { href: '/', target: '_blank', rel: 'noopener' } });
      actions = h('div', { class: 'fn-actions is-recipient' }, againBtn, makeLink);
      primary = againBtn;
    }
    const panel = h('div', { class: 'fn-panel' }, byEl, actions);
    panel.inert = true; // not focusable or clickable until it has faded in

    const col = h('div', { class: 'fn-col' }, head, stageMascot, panel);
    const scroller = h('div', { class: 'fn-scroll' }, col);
    const glow = h('div', { class: 'fn-glow', attrs: { 'aria-hidden': 'true' } });
    stage.append(glow, scroller);

    /* ---- the name: as big as the CSS allows, shrunk until it fits on one line ---- */
    // Measured, not estimated: glyph widths differ a lot between Shantell Sans, Kalam and emoji,
    // and a 30-letter first name must not wrap mid-word ("…jon / es!") while it can still fit.
    const fitName = () => {
      if (signal.aborted || !nameEl.isConnected) return;
      nameEl.style.fontSize = '';
      nameEl.style.whiteSpace = 'nowrap';
      const need = nameEl.scrollWidth;  // one-line width of the text
      const have = nameEl.clientWidth;  // capped at the column (max-width: 100%)
      nameEl.style.whiteSpace = '';
      if (!need || !have || need <= have) return;
      const base = parseFloat(getComputedStyle(nameEl).fontSize) || 0;
      if (base) nameEl.style.fontSize = `${Math.max(NAME_MIN_PX, Math.floor(base * (have / need) * 0.97 * 10) / 10)}px`;
    };
    // Measure again once the name's own face is in (the first pass may use fallback metrics).
    const fitWhenFontReady = () => {
      fitName();
      try {
        if (!document.fonts || !document.fonts.load) return;
        const cs = getComputedStyle(nameEl);
        document.fonts.load(`${cs.fontStyle} ${cs.fontWeight} 64px ${cs.fontFamily}`, nameEl.textContent)
          .then(() => document.fonts.ready)
          .then(fitName, () => {});
      } catch { /* best effort */ }
    };
    ctx.listen(window, 'resize', fitName);

    /* ---- strings (re-rendered on language change) ---- */
    const labelFrom = (v) => (typeof v === 'function' ? v() : v);
    const render = () => {
      lineA.textContent = t('finale.happy');
      lineB.textContent = t('finale.birthday');
      nameEl.textContent = toName ? t('finale.name', { name: toName }) : t('finale.nameAnon');
      fitWhenFontReady();
      mascot.setAttribute('aria-label', t('finale.mascot'));
      if (fromName) {
        const from = fillWithName(byEl, t('finale.by', { from: '\u0000' }), fromName, 'fn-from');
        from.classList.toggle('is-long', charLength(fromName) > 14);
      } else {
        byEl.textContent = t('finale.byAnon');
      }
      if (cta) {
        const custom = labelFrom(cta.label);
        const label = custom || (toName ? t('finale.cta', { name: toName }) : t('finale.ctaAnon'));
        ctaLabel.textContent = label;
        const n = charLength(label);
        ctaBtn.classList.toggle('is-long', n > 24);
        ctaBtn.classList.toggle('is-xlong', n > 34);
        const hint = cta.hint == null ? t('finale.ctaHint') : labelFrom(cta.hint);
        hintEl.textContent = hint || '';
        hintEl.hidden = !hint;
      } else {
        againLabel.textContent = t('finale.replay');
        againBtn.setAttribute('aria-label', t('finale.replayAria'));
        makeLink.textContent = t('finale.makeOwn');
        makeLink.setAttribute('aria-label', t('finale.makeOwnAria'));
      }
    };
    render();
    ctx.onLang(render);

    /* ---- music: keep whatever is playing; start the theme if the film began here ---- */
    if (!ctx.audio.currentMusic()) ctx.audio.playMusic('theme');

    /* ---- entrance ---- */
    ctx.fx.confettiCannons();
    ctx.fx.confettiRain({ duration: T.rain });
    ctx.audio.sfx('confetti');
    vibrate([20, 80, 20, 80, 40]); // dom.js skips it until the page has had a gesture

    const drop = [
      { opacity: 0, transform: 'translateY(-0.9em) scale(1.06)' },
      { opacity: 1, transform: 'translateY(0.07em) scale(1)', offset: 0.62 },
      { opacity: 1, transform: 'translateY(-0.02em)', offset: 0.82 },
      { opacity: 1, transform: 'none' },
    ];
    animate(lineA, drop, { duration: 900, delay: T.lineA, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'both' });
    animate(lineB, drop, { duration: 900, delay: T.lineB, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'both' });
    animate(nameEl, [
      { opacity: 0, transform: 'translateY(0.3em) scale(0.6) rotate(-5deg)' },
      { opacity: 1, transform: 'translateY(-0.04em) scale(1.08) rotate(1.5deg)', offset: 0.6 },
      { opacity: 1, transform: 'none' },
    ], { duration: 820, delay: T.name, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
    animate(sparks, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: T.name + 300, fill: 'both' });
    animate(pop, [
      { opacity: 0, transform: 'translateY(28px) scale(0.45) rotate(-12deg)' },
      { opacity: 1, transform: 'translateY(-6px) scale(1.07) rotate(3deg)', offset: 0.6 },
      { opacity: 1, transform: 'none' },
    ], { duration: 760, delay: T.mascot, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.15)', fill: 'both' });
    animate(mascotSparks, [{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: T.mascot + 500, fill: 'both' });
    animate(rays, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { duration: 1400, delay: T.mascot + 200, fill: 'both' });

    later(() => {
      const r = nameEl.getBoundingClientRect();
      if (r.width) ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 18, radius: Math.min(140, r.width * 0.45) });
    }, reduced ? 0 : T.name + 420);
    later(() => {
      stageMascot.classList.add('is-alive');
      ctx.audio.sfx('sparkle');
    }, reduced ? 0 : T.mascot + 120);

    /* ---- the cake buddy dances when tapped ---- */
    let hopping = false;
    const dance = () => {
      if (hopping) return;
      hopping = true;
      later(() => { hopping = false; }, T.hopLock);
      animate(hop, [
        { transform: 'none' },
        { transform: 'translateY(2px) scale(1.07, 0.92)', offset: 0.14 },
        { transform: 'translateY(-26px) rotate(-7deg) scale(0.95, 1.06)', offset: 0.38 },
        { transform: 'translateY(-14px) rotate(6deg) scale(1)', offset: 0.58 },
        { transform: 'translateY(0) scale(1.05, 0.95)', offset: 0.8 },
        { transform: 'none' },
      ], { duration: 740, easing: 'ease-in-out', fill: 'none' });
      const balloon = art.querySelector('.fn-balloon') || art;
      const r = balloon.getBoundingClientRect();
      ctx.fx.hearts({ x: r.left + r.width / 2, y: r.top + r.height * 0.45, count: 9 });
      ctx.audio.sfx('chime', { notes: 3, spread: 0.06 });
      vibrate(10);
    };
    ctx.listen(mascot, 'click', dance);

    /* ---- the panel: by-line + actions ---- */
    let panelShown = false;
    let skip = null;
    const skipped = new Promise((resolve) => { skip = resolve; });
    const isControl = (el) => el instanceof Element && !!el.closest('button, a, input, textarea, select, [contenteditable="true"]');
    const filmRoot = stage.closest('.film');
    // The builder opens its checkout / share sheet (a modal on <body>) over the running finale:
    // keys typed there belong to the sheet (Space scrolls it), never to the CTA behind it.
    const overlayOpen = () => !!document.querySelector('[aria-modal="true"], dialog[open]');
    const forTheFilm = (el) => el === document.body || el === document.documentElement || (!!filmRoot && filmRoot.contains(el));

    // Enter / Space: before the panel, show it now; after, it is the primary action.
    ctx.listen(document, 'keydown', (e) => {
      if (e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (isControl(e.target) || !forTheFilm(e.target) || overlayOpen()) return;
      e.preventDefault();
      if (!panelShown) skip();
      else if (primary && !primary.disabled) primary.click();
    });
    // A tap on the background (not the cake buddy) also brings the panel in early.
    ctx.listen(stage, 'pointerdown', (e) => {
      if (panelShown || isControl(e.target)) return;
      skip();
    });

    if (cta) {
      let busy = false;
      ctx.listen(ctaBtn, 'click', () => {
        if (busy || !panelShown) return;
        busy = true;
        later(() => { busy = false; }, T.ctaLock);
        try {
          const res = cta.onClick ? cta.onClick() : null;
          if (res && typeof res.catch === 'function') res.catch((err) => console.error('[finale] CTA failed', err));
        } catch (err) {
          console.error('[finale] CTA failed', err);
        }
      });
    } else {
      ctx.listen(againBtn, 'click', () => {
        if (!panelShown || againBtn.disabled) return;
        againBtn.disabled = true;
        ctx.audio.sfx('tap');
        ctx.replay(); // aborts this scene; the film starts again from the top
      });
      ctx.listen(makeLink, 'click', () => ctx.audio.sfx('tap'));
    }

    await Promise.race([ctx.sleep(reduced ? T.panelReduced : T.panel), skipped]);
    if (signal.aborted) throw abortError();

    panelShown = true;
    panel.inert = false;
    panel.classList.add('is-shown');
    animate(panel, [
      { opacity: 0, transform: 'translateY(14px)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 800, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
    ctx.audio.sfx('chime', { notes: 2, spread: 0.08 });
    if (ctaBtn && cta.pulse !== false) later(() => ctaBtn.classList.add('is-pulse'), T.pulse);
    // Keyboard and screen-reader users land on the main action; the ring only shows after keys.
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) {
      primary.focus({ preventScroll: true, focusVisible: lastInput === 'key' });
    }
    // On a short screen the panel may sit below the fold: bring it into view.
    later(() => {
      const over = panel.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
      if (over > 0) scroller.scrollBy({ top: over + 16, behavior: reduced ? 'auto' : 'smooth' });
    }, 120);

    // The end of the film: stay here until the player tears the scene down.
    await untilAbort(signal);
  },
};
