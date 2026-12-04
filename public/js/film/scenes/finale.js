/**
 * Scene "finale": the last screen of the film.
 *
 *   1. "HAPPY BIRTHDAY" drops in line by line (two lines on narrow screens), then "{name}!"
 *      lands in gold handwriting with a burst of sparkles.
 *   2. Our own mascot pops in: party-hat cats (cut-out stills from public/img/cats/), taking
 *      turns every few seconds over a slowly turning sunburst. The cat wobbles and bobs the
 *      whole time (CSS, compositor-only). Tapping it makes it hop and sends up hearts.
 *   3. On entry: side confetti cannons, 5 s of confetti rain and the "confetti" sound.
 *   4. At 2.8 s a panel fades in: "Made with love, just for you — {from}".
 *      Preview with ctx.finaleCta: a big pulsing "Send it to {name}" pill + link hint; the
 *      click calls ctx.finaleCta.onClick() and the builder takes over. finaleCta.label / .hint
 *      (strings, or functions so they follow language changes) replace ours; hint '' hides
 *      the hint; pulse: false keeps the pill still (e.g. "Open your link" once paid).
 *      Otherwise (recipient): "Watch again" (ctx.replay()) and a "Make one for someone" link.
 *      Enter/Space or a tap on the background before 2.8 s shows the panel at once.
 *   5. The finale never resolves: it stays until the player aborts it (Back, replay, destroy),
 *      then every timer and listener goes with ctx.signal.
 *
 * Paid extras (classic rendering, spec §5.1; 2D pieces from ../classic-extras.js):
 *   gold-foil-name  the lid label painted in 2D with their name in flat gold foil, on a kraft tile
 *                   (rotated -2deg), set beside the cat
 *   pet-name        "aka {pet}" in Tiro italic under the name
 *   lid-photo       photo 1 in a rag die-cut window card on the cat's other side
 *   foil-balloons   their first name in silver foil letters and the age in gold numbers, floating
 *                   between the greeting and the cat (on a phone held sideways: above the cat, beside
 *                   the greeting)
 * Without extras the scene is exactly as before (same DOM).
 *
 * The sparkles, hearts and replay icon are inline SVG; the cats are image files in public/img/cats/.
 * User text (names, the pet name) only ever goes in through textContent.
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate, abortError, charLength } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/finale.js';
import { addOn, petName, labelTile, photoWindow, foilRow, paintFoilBalloons, seedOf } from '../classic-extras.js';

register(strings);

const T = {
  lineA: 120,      // "HAPPY" starts to drop
  lineB: 260,      // "BIRTHDAY"
  name: 700,       // "{name}!" lands
  aka: 1180,       // "aka {pet}" under it (pet-name extra)
  foil: 900,       // the foil balloons rise (foil-balloons extra)
  mascot: 1100,    // the cat pops in
  label: 1360,     // the gold-foil label is set down beside it (gold-foil-name extra)
  photo: 1560,     // and the lid photo on the other side (lid-photo extra)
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

/**
 * The party-hat cats: transparent cut-outs with a cream sticker outline (public/img/cats/).
 * They take turns in one spot; finale.css shows one at a time and keeps the cat moving.
 */
const CATS = ['/img/cats/cat-1.webp', '/img/cats/cat-2.webp', '/img/cats/cat-3.webp', '/img/cats/cat-4.webp'];
/* the little hearts that float up on a tap (heartArt) */
const HEART = 'M0 17C-6 12-24 2-24-9C-24-18-17.5-24-10.5-24C-5.5-24-1.6-21 0-16.5C1.6-21 5.5-24 10.5-24C17.5-24 24-18 24-9C24 2 6 12 0 17Z';

/** The mascot: every cat stacked in one box, one slot per cat (CSS turns them over). */
function catArt() {
  const slots = CATS.map((src) => h('span', { class: 'fn-slot' },
    h('img', { class: 'fn-cat', attrs: { src, alt: '', draggable: 'false', decoding: 'async' } })));
  return h('span', { class: 'fn-art' }, slots);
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
    // Fetch the cats now, so the first one does not appear half-drawn.
    for (const src of CATS) { const im = new Image(); im.src = src; }
    // foil-balloons: the art is usually cached from the balloons scene; if not, paint it now (in slices)
    if (addOn(gift, 'foil-balloons') && ctx && ctx.names) {
      paintFoilBalloons({ name: ctx.names.toFirst, age: gift.age, seed: seedOf(gift, 'foil-balloons') }).catch(() => {});
    }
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
    const cta = ctx.preview && ctx.finaleCta ? ctx.finaleCta : null;
    const toName = names.toFirst || '';
    const fromName = names.fromFirst || '';
    trackInput(ctx);

    /* ---- paid extras (classic rendering) ---- */
    const gift = ctx.gift;
    const pet = petName(gift);
    const photo1 = addOn(gift, 'lid-photo') && gift.photos && gift.photos[0] ? gift.photos[0].url : '';
    const label = addOn(gift, 'gold-foil-name') ? labelTile({
      name: names.to || toName,
      nameStyle: 'foil-flat',
      seed: seedOf(gift, 'label'),
      // the label's small printed words follow the language; in Hindi "के लिए" goes after the name
      words: () => ({
        forLine: t('box.for'),
        forPos: ctx.lang() === 'hi' ? 'after' : 'before',
        stamp: gift.age ? t('box.turning', { n: gift.age }) : '',
      }),
    }) : null;
    const photoCard = photo1 ? photoWindow(photo1) : null;
    const foil = addOn(gift, 'foil-balloons') && (toName || gift.age)
      ? foilRow({ name: toName, age: gift.age, seed: seedOf(gift, 'foil-balloons') })
      : null;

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
    const akaEl = pet ? h('span', { class: ['fn-aka', DEVANAGARI.test(pet) && 'is-deva'] }) : null;
    const heading = h('h2', { class: 'fn-heading' }, title, nameEl, akaEl);
    const sparks = h('div', { class: 'fn-sparks', attrs: { 'aria-hidden': 'true' } },
      [1, 2, 3, 4, 5].map((i) => sparkArt(`fn-spark fn-spark--${i}`)));
    const head = h('div', { class: 'fn-head' }, sparks, heading);

    const art = catArt();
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

    // With the label or the lid photo, the cat stands between them, like things laid out on a table;
    // the foil balloons float above that. (Landscape phones put this block beside the greeting.)
    const still = label || photoCard
      ? h('div', { class: ['fn-still', label && 'has-label', photoCard && 'has-photo'] }, label && label.el, stageMascot, photoCard)
      : stageMascot;
    const side = foil || still !== stageMascot ? h('div', { class: 'fn-side' }, foil && foil.el, still) : stageMascot;
    const col = h('div', { class: 'fn-col' }, head, side, panel);
    if (label || photoCard || foil || akaEl) stage.classList.add('fn-has-extras');
    // a painter that ran before its face loaded (ensureFont gave up) paints once more when it is in
    if ((label || foil) && document.fonts) {
      ctx.listen(document.fonts, 'loadingdone', () => {
        if (label) label.refresh();
        if (foil) foil.refresh();
      });
    }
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
      if (akaEl) akaEl.textContent = t('addon.pet-name.aka', { pet });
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
    ctx.onLang(() => {
      render();
      if (label) label.repaint(); // "FOR" / "के लिए" and the age stamp are printed in the language
    });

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

    /* ---- the extras arrive: the foil balloons rise, the label and the photo are set down ---- */
    const rise = [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }];
    if (akaEl) animate(akaEl, rise, { duration: 420, delay: reduced ? 0 : T.aka, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'both' });
    if (foil) {
      const t0 = performance.now();
      foil.el.style.opacity = '0';
      foil.ready.then((ok) => {
        if (!ok || signal.aborted) return;
        animate(foil.el, reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
          { opacity: 0, transform: 'translateY(26px) scale(0.92)' },
          { opacity: 1, transform: 'translateY(-3px)', offset: 0.7 },
          { opacity: 1, transform: 'none' },
        ], { duration: reduced ? 400 : 1100, delay: reduced ? 0 : Math.max(0, T.foil - (performance.now() - t0)), easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' });
      });
    }
    // an off-frame hand sets each piece down: it arrives tilted, settles flat (4% overshoot)
    const setDown = (el, delay, from) => animate(el, reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
      { opacity: 0, transform: from },
      { opacity: 1, transform: 'translate(0, 1px) rotate(0.4deg)', offset: 0.8 },
      { opacity: 1, transform: 'none' },
    ], { duration: reduced ? 400 : 560, delay: reduced ? 0 : delay, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'both' });
    if (label) setDown(label.el, T.label, 'translate(-14px, -22px) rotate(-7deg) scale(1.04)');
    if (photoCard) setDown(photoCard, T.photo, 'translate(14px, -22px) rotate(6deg) scale(1.04)');
    if (label || photoCard) later(() => ctx.audio.sfx('paper'), reduced ? 0 : T.label + 420);

    later(() => {
      const r = nameEl.getBoundingClientRect();
      if (r.width) ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 18, radius: Math.min(140, r.width * 0.45) });
    }, reduced ? 0 : T.name + 420);
    later(() => {
      stageMascot.classList.add('is-alive');
      ctx.audio.sfx('sparkle');
    }, reduced ? 0 : T.mascot + 120);

    /* ---- the cat dances when tapped ---- */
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
      const r = art.getBoundingClientRect();
      ctx.fx.hearts({ x: r.left + r.width / 2, y: r.top + r.height * 0.4, count: 9 });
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
    // A tap on the background (not the cat) also brings the panel in early.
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
