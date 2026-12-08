/**
 * Scene "balloons": pop the balloons, one reason each.
 *
 * One glossy balloon per reason (1-5), gathered into a bouquet whose strings meet at a little
 * bow. Each balloon bobs and sways on its own (CSS). Tapping one (or Enter/Space) swells it,
 * pops it (shards in its colour, sparkles, a ring, a pitched "pop", a 12 ms buzz) and 240 ms
 * later a reason card slides up under the bouquet: "REASON NO.n 💖", the reason, a sparkle.
 * Cards stack in the order the balloons were popped, each edged in its balloon's colour, and
 * the remaining balloons regroup into a centred bouquet. After the last pop the bouquet
 * folds away, the outro line appears (~1.6 s after the pop) and "Keep going" ends the scene.
 *
 * Layout: one centred column (heading, bouquet, cards, outro) in a scroller. A ResizeObserver
 * keeps the column optically centred while it grows and shrinks; anything that changes height
 * animates its height, so nothing jumps. On very short screens the column scrolls instead.
 *
 * Reference timings followed: card 240 ms after the pop; outro ~1.6 s and the button ~2.2 s
 * after the last pop; first gesture hint after 3 s without a pop.
 */
import { h, fromHTML, animate, vibrate, clamp, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/balloons.js';

register(strings);

const MAX_BALLOONS = 5;
/** pink, teal, lilac, coral, gold */
const COLORS = ['#f472b6', '#2dd4bf', '#a78bfa', '#fb7a5a', '#f6c65b'];
const SIZES = [1, 0.93, 1.06, 0.96, 1.02];
/** [duration, delay] in seconds, so no two balloons move in step. */
const SWAY = [[4.4, -0.6], [3.7, -2.1], [4.9, -1.2], [4.1, -3.0], [4.6, -1.7]];
const BOB = [[3.1, -0.9], [2.7, -1.6], [3.5, -0.3], [2.9, -2.2], [3.3, -1.1]];

/**
 * Where each string meets its balloon (the knot), for a bouquet of k balloons, in multiples of
 * the balloon width, relative to the bow. Front balloons sit lower; back ones peek between them.
 */
const LAYOUTS = [
  [],
  [[0, -1.3]],
  [[-0.56, -1.2], [0.58, -1.44]],
  [[-1.0, -1.26], [0.02, -1.56], [1.02, -1.3]],
  [[-1.1, -1.36], [-0.37, -2.08], [0.4, -1.3], [1.12, -2.0]],
  [[-1.4, -1.38], [-0.71, -2.12], [0, -1.28], [0.73, -2.18], [1.42, -1.4]],
];
const BOX = 1.2;        // balloon box height / width (viewBox 100 x 120)
const TILT = 0.4;       // how far a balloon leans along its string
const TOP_PAD = 10;     // px kept free above the highest balloon (bobbing)
const BOW_SPACE = 0.3;  // room under the bow, x balloon width (matches .bl-anchor in CSS)
const CTA_H = 56;       // height of the shared continue pill (.film-cta min-height)
const MIN_FIT = 0.6;    // the bouquet never shrinks below this to make room for the cards...
const MIN_BW = 40;      // ...nor below 40 px wide balloons (still easy to tap); then it scrolls
const FIT_SLACK = 8;    // px of air kept when fitting the bouquet above the cards
const DEVANAGARI = /[\u0900-\u097F]/;

const T = {
  enter: 260,    // first balloon starts rising
  stagger: 110,  // between balloons
  enterDur: 1150,
  swell: 90,     // tap -> burst
  card: 240,     // tap -> reason card
  regroup: 280,  // tap -> bouquet re-forms
  outro: 1600,   // last tap -> outro line
  cta: 2200,     // last tap -> continue button
  hint: 3000,    // nothing popped this long after the scene starts -> gesture hint
  rehint: 7000,  // idle before a reminder once some are popped
};

/* ------------------------------------------------------------------ art (our own, no user data) */

const BODY = 'M50 3.5C75.6 3.5 95 24 95 50c0 27.5-19.2 49.5-38.8 58.4-2.3 1-4 1.6-6.2 1.6s-3.9-.6-6.2-1.6C24.2 99.5 5 77.5 5 50 5 24 24.4 3.5 50 3.5z';
const KNOT = 'M45.4 109.2c2.6 1.7 6.6 1.7 9.2 0l2.9 7.8c.4 1.1-.3 1.9-1.4 1.8-4.1-.5-8.1-.5-12.2 0-1.1.1-1.8-.7-1.4-1.8z';
const RIM = 'M86.5 70c-5 15.5-16.5 29-29.5 35.2';

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(hex, to, t) {
  const a = rgb(hex);
  const b = rgb(to);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}
function rgba(hex, alpha) {
  return `rgba(${rgb(hex).join(',')},${alpha})`;
}

function balloonArt(id, base) {
  const lighter = mix(base, '#ffffff', 0.78);
  const light = mix(base, '#ffffff', 0.42);
  const shade = mix(base, '#2a0a26', 0.2);
  const deep = mix(base, '#2a0a26', 0.52);
  const knot = mix(base, '#2a0a26', 0.3);
  return fromHTML(`<svg class="bl-art" viewBox="0 0 100 120" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="${id}-b" cx="0.36" cy="0.3" r="0.84" fx="0.29" fy="0.21">
        <stop offset="0" stop-color="${lighter}"/>
        <stop offset="0.18" stop-color="${light}"/>
        <stop offset="0.52" stop-color="${base}"/>
        <stop offset="0.84" stop-color="${shade}"/>
        <stop offset="1" stop-color="${deep}"/>
      </radialGradient>
      <radialGradient id="${id}-h" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${id}-g" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="${base}" stop-opacity="0.34"/>
        <stop offset="1" stop-color="${base}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="50" cy="56" rx="64" ry="66" fill="url(#${id}-g)"/>
    <path d="${BODY}" fill="url(#${id}-b)"/>
    <path d="${RIM}" fill="none" stroke="${lighter}" stroke-opacity="0.36" stroke-width="3.2" stroke-linecap="round"/>
    <ellipse cx="34" cy="31" rx="13" ry="20" transform="rotate(-28 34 31)" fill="url(#${id}-h)" opacity="0.8"/>
    <ellipse cx="30" cy="23.5" rx="3.4" ry="6.2" transform="rotate(-32 30 23.5)" fill="#ffffff" opacity="0.9"/>
    <ellipse cx="76" cy="46" rx="3.6" ry="11" transform="rotate(14 76 46)" fill="#ffffff" opacity="0.13"/>
    <path d="${KNOT}" fill="${knot}"/>
  </svg>`);
}

function stringArt() {
  return fromHTML(`<svg class="bl-string" viewBox="0 0 14 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M7 100C8 92 6 86 7 78c1.5-10-2.5-16 0-26 2.8-11-3.4-18 0-28C10 15 3 9 7 0"/>
  </svg>`);
}

function bowArt(id) {
  return fromHTML(`<svg class="bl-bow" viewBox="-30 -14 60 40" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-bow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffbcd5"/>
        <stop offset="1" stop-color="#e9608f"/>
      </linearGradient>
    </defs>
    <path d="M-1.2 1.5c-2.6 6.8-6.4 12.4-12.6 19.3M1.2 1.5c3 7.2 6.6 12.6 12.2 19.9" fill="none" stroke="#f58fb6" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M0 0C-5.5-8.6-19.5-12.6-21.6-4.6-23.4 2.6-11 4.6 0 0z" fill="url(#${id}-bow)"/>
    <path d="M0 0C5.5-8.6 19.5-12.6 21.6-4.6 23.4 2.6 11 4.6 0 0z" fill="url(#${id}-bow)"/>
    <path d="M-3.2-1.4C-7.6-6.2-15.4-8.2-17.6-4.6M3.2-1.4C7.6-6.2 15.4-8.2 17.6-4.6" fill="none" stroke="#c8406f" stroke-opacity="0.45" stroke-width="1.2" stroke-linecap="round"/>
    <ellipse cx="0" cy="0" rx="3.7" ry="3.3" fill="#d94c80"/>
    <ellipse cx="-1" cy="-1.1" rx="1.3" ry="0.9" fill="#ffffff" opacity="0.45"/>
  </svg>`);
}

function sparkArt() {
  return fromHTML(`<svg class="bl-spark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 2.5Q13.3 10.7 21.5 12 13.3 13.3 12 21.5 10.7 13.3 2.5 12 10.7 10.7 12 2.5z"/>
    <path d="M19.6 1.4Q20 3.9 22.4 4.3 20 4.7 19.6 7.2 19.2 4.7 16.8 4.3 19.2 3.9 19.6 1.4z" opacity="0.8"/>
  </svg>`);
}

/* ------------------------------------------------------------------ helpers */

/** Resolve with `p`, or reject with an AbortError as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); });
  });
}

/** Vibration needs a prior user gesture; calling it earlier only logs an intervention. */
function buzz(ms) {
  const ua = navigator.userActivation;
  if (!ua || ua.hasBeenActive) vibrate(ms);
}

/** Grow an element from 0 to its natural height, then hand control back to normal layout. */
function grow(el, duration) {
  el.style.overflow = 'hidden';
  const full = el.scrollHeight;
  return animate(el, [{ height: '0px' }, { height: `${full}px` }], {
    duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'none',
  }).then(() => { el.style.overflow = ''; });
}

/* ------------------------------------------------------------------ scene */

export default {
  id: 'balloons',
  backdrop: 'night',
  chrome: 'dark',

  shouldPlay(gift) {
    return gift.reasons.length > 0;
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reasons = ctx.gift.reasons.slice(0, MAX_BALLOONS);
    const total = reasons.length;
    if (!total) return;
    const reduced = prefersReducedMotion();
    const uid = `bl${Math.random().toString(36).slice(2, 8)}`;

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return id;
    };
    const cancel = (id) => { clearTimeout(id); timers.delete(id); };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---- DOM ---- */
    const title = h('h2', { class: 'scene-title bl-title' });
    const sub = h('p', { class: 'scene-sub bl-sub' });
    const anchor = h('div', { class: 'bl-anchor' }, bowArt(uid));
    const field = h('div', { class: 'bl-field is-entering' },
      h('div', { class: 'bl-glow', attrs: { 'aria-hidden': 'true' } }), anchor);
    const stack = h('div', { class: 'bl-stack', attrs: { role: 'list' } });
    const head = h('header', { class: 'bl-head' }, title, sub);
    const col = h('div', { class: 'bl-col' }, head, field, stack);
    const scroller = h('div', { class: 'bl-scroll' }, col);
    stage.appendChild(scroller);
    const scrollStyle = getComputedStyle(scroller);

    const balloons = reasons.map((text, i) => {
      const color = COLORS[i % COLORS.length];
      const art = balloonArt(`${uid}-${i}`, color);
      const bob = h('span', { class: 'bl-bob', style: { animationDuration: `${BOB[i][0]}s`, animationDelay: `${BOB[i][1]}s` } }, art);
      const btn = h('button', { class: 'bl-balloon', type: 'button' }, bob);
      const pos = h('div', { class: 'bl-pos' }, btn);
      const str = stringArt();
      const sway = h('div', { class: 'bl-sway', style: { animationDuration: `${SWAY[i][0]}s`, animationDelay: `${SWAY[i][1]}s` } }, str, pos);
      const unit = h('div', { class: 'bl-unit' }, sway);
      unit.inert = true; // not tappable or focusable until it has floated into view
      anchor.appendChild(unit);
      return { i, text, color, size: SIZES[i], art, btn, pos, str, unit, geo: null, entered: false, popped: false };
    });
    const remaining = balloons.slice();
    const cards = [];          // { chip, n } so chips can be re-translated
    let outroEl = null;
    let popped = 0;
    let done = false;
    let lastVia = 'pointer';
    let resolveAll;
    const allPopped = new Promise((r) => { resolveAll = r; });

    /* ---- strings (re-rendered on language change; the continue pill follows by itself) ---- */
    const render = () => {
      title.textContent = t('balloons.title');
      sub.textContent = t('balloons.sub', { n: total });
      for (const b of balloons) b.btn.setAttribute('aria-label', t('balloons.popAria', { n: b.i + 1 }));
      for (const c of cards) c.chip.textContent = t('balloons.chip', { n: c.n });
      if (outroEl) outroEl.textContent = t('balloons.outro', { n: total });
    };
    render();
    ctx.onLang(render);

    /* ---- geometry ---- */
    let u = 80;   // balloon width in px (from the screen size)
    let fit = 1;  // < 1 when the bouquet shrinks so the growing card stack still fits on screen
    const padT = () => parseFloat(scrollStyle.paddingTop) || 0;
    const padB = () => parseFloat(scrollStyle.paddingBottom) || 0;

    function computeU() {
      // Grow with the stage: tall phones should get a big, tappable bouquet instead of a
      // small cluster floating in empty sky. Heading budget leaves room for title + sub.
      // Bouquet span ≈ 3.9·u at rest; tilt/sway need gutter. /4.0 grows vs the old /4.7
      // without clipping outer balloons into the phone's edges.
      const w = Math.min(col.clientWidth || scroller.clientWidth, 440);
      const avail = scroller.clientHeight - padT() - padB();
      const headBudget = Math.max(72, head.offsetHeight || 88);
      const byH = (avail - headBudget) / 3.75; // field height ≈ 3.75·u (+ margin)
      const byW = w / 4;
      return clamp(Math.min(byW, byH), 56, 112);
    }

    function place(b, kx, ky) {
      const len = Math.hypot(kx, ky);
      const ang = (Math.atan2(kx, -ky) * 180) / Math.PI;
      b.geo = { len, ang };
      b.unit.style.zIndex = String(Math.round(500 + (ky / u) * 100));
      // the balloon scales around its knot, so its string still ends at the knot
      b.pos.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px) rotate(${(ang * TILT).toFixed(2)}deg) scale(${fit.toFixed(3)})`;
      b.str.style.transform = `rotate(${ang.toFixed(2)}deg) scaleY(${((len + 6) / 100).toFixed(4)})`;
    }

    /** Height the bouquet may use so the heading, the bouquet and every card fit without scrolling. */
    function roomForField() {
      let stackH = 0;
      for (const wrap of stack.children) {
        const card = wrap.firstElementChild; // its full height, even while the wrap is still growing
        stackH += card.offsetHeight + (parseFloat(getComputedStyle(card).marginTop) || 0);
      }
      const gap = parseFloat(getComputedStyle(field).marginTop) || 0;
      return scroller.clientHeight - padT() - padB() - head.offsetHeight - gap - stackH - FIT_SLACK;
    }

    /**
     * Arrange the remaining balloons into a bouquet and size the field to fit it. As cards pile up
     * on short screens the bouquet shrinks (down to MIN_FIT) instead of pushing the column into a
     * scroll; only very long reasons on very short screens still need the scroll fallback.
     */
    function layout() {
      const k = remaining.length;
      if (!k) {
        field.classList.add('is-empty');
        field.style.height = '0px';
        return;
      }
      const slots = LAYOUTS[k];
      let up = 0; // bouquet height above the bow at full size
      remaining.forEach((b, j) => { up = Math.max(up, -slots[j][1] * u + BOX * u * b.size); });
      const base = TOP_PAD + u * BOW_SPACE;
      fit = clamp((roomForField() - base) / up, Math.min(1, Math.max(MIN_FIT, MIN_BW / u)), 1);
      const s = u * fit;
      remaining.forEach((b, j) => {
        b.unit.style.setProperty('--bw', `${(u * b.size).toFixed(1)}px`);
        if (b.entered) place(b, slots[j][0] * s, slots[j][1] * s);
        else place(b, 0, -0.25 * s); // waiting at the bow, hidden
      });
      field.style.height = `${Math.ceil(up * fit + base)}px`;
    }

    function setU(next) {
      u = next;
      field.style.setProperty('--u', `${u.toFixed(1)}px`);
      layout();
    }

    /**
     * Keep the column optically centred (a touch above the middle) in the space left. At the
     * end the column carries an empty slot for the continue button: when everything fits, the
     * button sits in that slot right under the outro; when the column has to scroll, the
     * button keeps its usual pinned place and the slot keeps the last lines clear of it.
     */
    let ctaSlot = null;
    function recentre() {
      const top = padT();
      const avail = scroller.clientHeight - top - padB();
      const colH = col.offsetHeight;
      // True center when the bouquet is the only content; bias slightly up once cards stack.
      const bias = stack.children.length ? 0.42 : 0.5;
      const off = Math.max(0, (avail - colH) * bias);
      col.style.transform = `translate3d(0, ${off.toFixed(1)}px, 0)`;
      scroller.classList.toggle('is-scrollable', colH > avail + 0.5);
      if (ctaSlot) {
        const fits = colH <= avail + 0.5;
        stage.classList.toggle('bl-cta-inline', fits);
        stage.classList.toggle('bl-cta-pinned', !fits);
        // the pill sits at the bottom of the slot (the slot's height is gap + pill, set in CSS)
        const y = top + off + ctaSlot.offsetTop + ctaSlot.offsetHeight - CTA_H;
        if (fits) stage.style.setProperty('--bl-cta-y', `${y.toFixed(1)}px`);
      }
    }

    /** On short screens the column scrolls: bring `el` into view above the bottom padding. */
    function reveal(el) {
      if (scroller.scrollHeight <= scroller.clientHeight + 1) return;
      const sr = scroller.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const over = r.bottom - (sr.bottom - padB() + 8);
      if (over > 1) scroller.scrollBy({ top: over, behavior: reduced ? 'auto' : 'smooth' });
    }

    setU(computeU());
    const syncSize = () => {
      const next = computeU();
      if (Math.abs(next - u) > 0.5) setU(next);
      else layout(); // room for the bouquet may have changed even if its size did not
      recentre();
    };
    // Observe the scroller too: mobile browser chrome show/hide changes its height without
    // always firing window.resize, and the bouquet should grow into the freed space.
    const ro = new ResizeObserver(syncSize);
    ro.observe(col);
    ro.observe(scroller);
    ctx.cleanup(() => ro.disconnect());
    ctx.listen(window, 'resize', syncSize);
    if (window.visualViewport) ctx.listen(window.visualViewport, 'resize', syncSize);
    ctx.onLang(() => layout()); // headings and chips change height with the language

    /* ---- entrance: balloons float up from the bow, centre first ---- */
    const order = balloons.slice().sort((a, b) => Math.abs(LAYOUTS[total][a.i][0]) - Math.abs(LAYOUTS[total][b.i][0]));
    order.forEach((b, n) => {
      later(() => {
        if (b.popped) return;
        b.entered = true;
        b.unit.inert = false;
        b.unit.classList.add('is-in');
        layout();
      }, (reduced ? 0 : T.enter + n * T.stagger));
    });
    const enterEnd = reduced ? 0 : T.enter + (total - 1) * T.stagger + T.enterDur;
    later(() => field.classList.remove('is-entering'), enterEnd);

    /* ---- gesture hint ---- */
    let hintOff = null;
    let hintTimer = 0;
    const clearHint = () => {
      cancel(hintTimer);
      if (hintOff) { hintOff(); hintOff = null; }
    };
    const armHint = (ms) => {
      cancel(hintTimer);
      hintTimer = later(() => {
        const b = remaining.find((x) => x.entered);
        if (done || hintOff || !b) return;
        hintOff = ctx.gestureHint(b.btn, 'tap');
      }, ms);
    };
    ctx.cleanup(clearHint);
    armHint(T.hint); // nothing popped 3 s into the scene (the bouquet is up by ~1.9 s)

    /* ---- popping ---- */
    let regroupTimer = 0;

    function burst(b) {
      const r = b.btn.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height * 0.44;
      ctx.fx.shards({ x, y, color: b.color, count: 18 });
      ctx.fx.sparkles({ x, y, count: 12, radius: 70 });
      ctx.fx.confetti({ x, y, count: 12, power: 360, spread: 360, angle: -90, gravity: 620, shapes: ['circle', 'circle', 'rect'], colors: [...COLORS, '#fff4e6'] });
      const sr = stage.getBoundingClientRect();
      const ring = h('span', { class: 'bl-ring', attrs: { 'aria-hidden': 'true' }, style: { left: `${x - sr.left}px`, top: `${y - sr.top}px` } });
      ring.style.setProperty('--c', b.color);
      stage.appendChild(ring);
      later(() => ring.remove(), 700);
      ctx.audio.sfx('pop', { pitch: (0.92 + 0.07 * (popped - 1)) / b.size });
      buzz(12);
    }

    function addCard(b, n, isLast) {
      const chip = h('span', { class: 'bl-chip' });
      const text = h('p', { class: ['bl-text', DEVANAGARI.test(b.text) && 'is-deva'], text: b.text });
      const card = h('article', { class: 'bl-card' }, chip, text, sparkArt());
      card.style.setProperty('--c', b.color);
      card.style.setProperty('--c-hi', mix(b.color, '#ffffff', 0.45));
      card.style.setProperty('--c-line', rgba(b.color, 0.42));
      card.style.setProperty('--c-glow', rgba(b.color, 0.34));
      card.style.setProperty('--c-soft', rgba(b.color, 0.11));
      const wrap = h('div', { class: 'bl-card-wrap', attrs: { role: 'listitem' } }, card);
      cards.push({ chip, n });
      chip.textContent = t('balloons.chip', { n });
      stack.appendChild(wrap);
      grow(wrap, 560).then(() => {
        if (signal.aborted) return;
        card.classList.add('is-lit');
        reveal(wrap);
      });
      animate(card, [
        { opacity: 0, transform: 'translateY(22px) scale(0.96)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 640, easing: 'cubic-bezier(0.2, 0.85, 0.25, 1.1)' });
      ctx.audio.sfx('chime', { notes: 2, spread: 0.07 });
      if (isLast) resolveAll();
    }

    async function pop(b, via) {
      if (b.popped || done) return;
      b.popped = true;
      lastVia = via;
      const n = ++popped;
      remaining.splice(remaining.indexOf(b), 1);
      const isLast = remaining.length === 0;
      clearHint();
      if (!isLast) armHint(T.rehint);

      // Keyboard users keep their place: focus moves on to the next balloon (before this one is
      // hidden from assistive tech, so focus never sits inside an aria-hidden element).
      const hadFocus = document.activeElement === b.btn;
      const next = remaining.find((x) => x.entered);
      if ((hadFocus || via === 'key') && next) next.btn.focus({ preventScroll: true });
      else if (hadFocus) b.btn.blur();
      b.unit.classList.add('is-popping');
      b.btn.tabIndex = -1;
      b.btn.setAttribute('aria-hidden', 'true');

      later(() => addCard(b, n, isLast), T.card);
      cancel(regroupTimer);
      regroupTimer = later(layout, T.regroup);

      if (!reduced) {
        animate(b.art, [{ transform: 'scale(1)' }, { transform: 'scale(1.13, 1.1)' }], { duration: T.swell, easing: 'cubic-bezier(0.33, 0, 0.67, 1)' });
        try { await ctx.sleep(T.swell); } catch { return; }
      }
      burst(b);
      animate(b.art, [
        { transform: reduced ? 'none' : 'scale(1.13, 1.1)', opacity: 1 },
        { transform: 'scale(1.36)', opacity: 0 },
      ], { duration: 80, easing: 'ease-out' });
      if (b.geo) {
        const from = `rotate(${b.geo.ang.toFixed(2)}deg) scaleY(${((b.geo.len + 6) / 100).toFixed(4)})`;
        animate(b.str, [
          { transform: from, opacity: 1 },
          { transform: `rotate(${b.geo.ang.toFixed(2)}deg) scaleY(0.03)`, opacity: 0 },
        ], { duration: 380, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' });
      }
      later(() => b.unit.remove(), 480);
    }

    for (const b of balloons) {
      // Pop on press for mouse/touch (feels instant); click covers keyboard and assistive tech.
      ctx.listen(b.btn, 'pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        pop(b, 'pointer');
      });
      ctx.listen(b.btn, 'click', (e) => pop(b, e.detail === 0 ? 'key' : 'pointer'));
    }
    // Enter / Space anywhere (not on another control) pops the next balloon.
    ctx.listen(document, 'keydown', (e) => {
      if (done || e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      const b = remaining.find((x) => x.entered);
      if (!b) return;
      e.preventDefault();
      pop(b, 'key');
    });

    /* ---- the end ---- */
    await untilAbort(allPopped, signal);
    done = true;
    clearHint();
    await ctx.sleep(T.outro - T.card);

    outroEl = h('p', { class: 'bl-outro', text: t('balloons.outro', { n: total }) });
    ctaSlot = h('div', { class: 'bl-cta-slot', attrs: { 'aria-hidden': 'true' } });
    const outroWrap = h('div', { class: 'bl-outro-wrap' }, outroEl, ctaSlot);
    col.appendChild(outroWrap);
    grow(outroWrap, 520);
    animate(outroEl, [
      { opacity: 0, transform: 'translateY(10px)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 700, delay: 80, fill: 'both' });
    ctx.audio.sfx('success');
    // When the column scrolls, show its very end so the outro clears the pinned button.
    later(() => {
      const end = scroller.scrollHeight - scroller.clientHeight;
      if (end > scroller.scrollTop + 1) scroller.scrollTo({ top: end, behavior: reduced ? 'auto' : 'smooth' });
    }, 640);

    await ctx.sleep(T.cta - T.outro);
    // a function label, so the pill follows a language switch (a plain string stays as it was)
    const pressed = ctx.continueButton({ label: () => t('balloons.next') });
    recentre();
    if (lastVia === 'key') {
      const cta = stage.querySelector('.film-cta');
      if (cta) cta.focus({ preventScroll: true });
    }
    await pressed;
  },
};
