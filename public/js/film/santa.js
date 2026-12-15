/**
 * Santa's visit, in the Christmas film's cake scene (scenes/cake.js):
 *
 *   1. The cake slides down out of the frame, as if the camera tilts up to the sky.
 *   2. Santa flies in along a curve, hovers, and tosses one gift per reason out of his sack. Each gift
 *      lands in its own place in a grid.
 *   3. A tap pops the lid off, and the reason takes the gift's place on a sheet of paper. It stays there.
 *   4. When all are open Santa flies off, the notes move into his room, and a button leads back to the cake.
 *
 * Nothing shares space: arrange() divides the room under the heading into a lane for the sleigh and a grid
 * of equal places, for any screen and any number of gifts. What moves, moves with transform and opacity.
 *
 * Gifts open with a tap, or Enter / Space. Reduced motion: the same steps, as fades.
 * The sender's words only ever go in through textContent.
 */
import { h, fromHTML, animate, clamp, lerp, vibrate } from '../core/dom.js';
import { VIEW, SACK, WRAPS, sleigh, giftBody, giftLid } from '../art/santa.js';

const RATIO = VIEW.w / VIEW.h;
const LANE = { min: 58, max: 196 };          // height of the sleigh's lane, px
const NOTE = { ratio: 1.32, max: 164 };      // a note's best width / height, and its greatest height
const WIDEST = 1120;                         // the grid never gets wider than this
const CTA = { tall: 56, short: 48, gap: 18 };
const DEVANAGARI = /[ऀ-ॿ]/;

const T = {
  tilt: 900,      // the cake leaves, or comes back
  approach: 320,  // the sleigh starts while the cake is still leaving
  toss: 170,      // between two gifts
  fall: 780,      // one gift, sack to place
  lid: 560,
  note: 600,
  leave: 1050,
  hint: 900,
  rehint: 6000,
};
const IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';

const easeOut = (t) => 1 - (1 - t) ** 3;
const smooth = (t) => t * t * (3 - 2 * t);
const px = (v) => `${v.toFixed(1)}px`;
/** Keyframes sampled from a path: at(t) for t = 0..1. Played with linear easing they follow it exactly. */
const along = (steps, at) => Array.from({ length: steps + 1 }, (_, i) => at(i / steps));

/* ------------------------------------------------------------------ layout */
/** n equal places in w x h. Takes the number of rows that gives the largest notes; the last row is centred. */
function grid(w, hh, n, gap) {
  let best = null;
  for (let want = 1; want <= n; want++) {
    const cols = Math.ceil(n / want);
    const rows = Math.ceil(n / cols);
    const cw = (w - gap * (cols - 1)) / cols;
    const ch = (hh - gap * (rows - 1)) / rows;
    const size = Math.min(cw / NOTE.ratio, ch, NOTE.max);
    if (!best || size > best.size + 1) best = { rows, cols, cw, ch, size };
  }
  const cell = { w: Math.min(best.cw, best.size * 1.5), h: Math.min(best.ch, best.size * 1.06) };
  return { ...best, cell, height: best.rows * cell.h + (best.rows - 1) * gap };
}

/**
 * Divide w x h (the room under the heading) into the sleigh's lane and one place per gift, in reading
 * order. Coordinates are relative to that room. `height` is what is used, centred in what there is.
 */
export function arrange(w, hh, n) {
  const gap = clamp(Math.min(w, hh) * 0.034, 8, 22);
  const laneMax = Math.min(w / RATIO, LANE.max);
  if (!n) {
    const height = Math.min(laneMax, hh);
    return { lane: { x: (w - height * RATIO) / 2, y: (hh - height) / 2, w: height * RATIO, h: height }, cells: [], gap, height };
  }
  const wide = Math.min(w, WIDEST);
  let laneH = clamp(hh * 0.28, Math.min(LANE.min, laneMax), laneMax);
  const g = grid(wide, hh - laneH - gap, n, gap);
  laneH = Math.min(laneMax, hh - gap - g.height);   // room to spare goes to the sleigh first
  const height = laneH + gap + g.height;
  const top = Math.max(0, (hh - height) / 2);
  const cells = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / g.cols);
    const inRow = Math.min(g.cols, n - row * g.cols);
    const rowW = inRow * g.cell.w + (inRow - 1) * gap;
    return {
      x: (w - rowW) / 2 + (i % g.cols) * (g.cell.w + gap),
      y: top + laneH + gap + row * (g.cell.h + gap),
      w: g.cell.w,
      h: g.cell.h,
    };
  });
  return { lane: { x: (w - laneH * RATIO) / 2, y: top, w: laneH * RATIO, h: laneH }, cells, gap, height };
}

/* ------------------------------------------------------------------ the visit */
/**
 * Builds everything, out of sight, and returns the function that plays it. (Building takes a moment on a
 * slow phone: do it while nothing moves.)
 *
 * ctx, stage: the scene's own. head, cake: the heading and the cake's box. say(titleKey, promptKey): the
 * heading's words. hint(el, kind, delay) / clearHint(): the scene's gesture hint. guard(promise): rejects
 * when the scene ends. byKeyboard(): true while the viewer uses the keyboard.
 */
export function santaVisit({ ctx, stage, id, reduced, reasons, head, cake, say, hint, clearHint, guard, byKeyboard }) {
  const bob = h('div', { class: 'ck-santa__bob' }, fromHTML(sleigh(`${id}-sn`)));
  const sled = h('div', { class: 'ck-santa__sled', attrs: { 'aria-hidden': 'true' } }, bob);
  const list = h('ul', { class: 'ck-santa__gifts', attrs: { role: 'list' } });
  const layer = h('div', { class: 'ck-santa' }, sled, list);
  const items = reasons.slice(0, WRAPS.length).map((text, i) => {
    const lid = h('span', { class: 'ck-gift__part is-lid' }, fromHTML(giftLid(`${id}-g${i}`, i)));
    const body = h('span', { class: 'ck-gift__part' }, fromHTML(giftBody(`${id}-g${i}`, i)));
    const art = h('span', { class: 'ck-gift', attrs: { 'aria-hidden': 'true' }, style: { animationDelay: `${(i * 0.55).toFixed(2)}s` } }, body, lid);
    const btn = h('button', { class: 'ck-santa__gift', type: 'button' }, h('span', { class: 'ck-gift__puff', attrs: { 'aria-hidden': 'true' } }), art);
    btn.inert = true; // until it has landed
    const cell = h('li', { class: 'ck-santa__cell' }, btn);
    list.append(cell);
    return { i, text, cell, btn, art, body, lid, landed: false, open: false };
  });
  const nameGifts = () => { for (const it of items) it.btn.setAttribute('aria-label', ctx.t('cake.santaGiftAria', { n: it.i + 1 })); };
  nameGifts();
  ctx.onLang(nameGifts);

  /* ---------- places */
  let plan = null;
  let here = false;     // the visit has begun: the heading moves up to make room
  let gone = false;     // Santa has left: the notes and the button share the whole room
  let seen = '';
  const headRest = () => head.parentElement.offsetTop + head.offsetTop;

  function makeNote(text, i) {
    const p = h('p', { class: ['ck-note__text', DEVANAGARI.test(text) && 'is-deva'], text });
    const note = h('div', { class: 'ck-note' }, h('div', { class: 'ck-note__sheet' }, p));
    for (const [name, value] of Object.entries(WRAPS[i].note)) note.style.setProperty(name, value);
    note.style.setProperty('--frame', px(clamp(plan.cells[0].w * 0.042, 6, 9)));
    return note;
  }
  /**
   * One type size for all the notes. Every reason has to fit its sheet; among the sizes near the largest,
   * take the one that needs the fewest lines, so a word isn't left on a line of its own to gain a pixel.
   */
  function fitNotes() {
    if (!items.length || !layer.isConnected) return;
    const { w, h: hh } = plan.cells[0];
    const probe = h('div', { class: 'ck-santa__probe', attrs: { 'aria-hidden': 'true' }, style: { width: px(w), height: px(hh) } }, items.map((it) => makeNote(it.text, it.i)));
    layer.append(probe);
    const texts = Array.from(probe.querySelectorAll('.ck-note__text'));
    /** Lines needed at this size, all notes together; Infinity when one doesn't fit. */
    const lines = (fs) => {
      probe.style.setProperty('--fs', px(fs));
      let n = 0;
      for (const p of texts) {
        const sheet = getComputedStyle(p.parentElement);
        const room = p.parentElement.clientHeight - parseFloat(sheet.paddingTop) - parseFloat(sheet.paddingBottom);
        if (p.offsetHeight > room || p.scrollWidth > p.clientWidth + 1) return Infinity;
        n += Math.round(p.offsetHeight / parseFloat(getComputedStyle(p).lineHeight));
      }
      return n;
    };
    const most = clamp(hh * 0.138, 12, 21);
    const pick = (least) => {
      let best = null;
      for (let fs = most; fs >= least; fs -= 0.5) {
        if (best && fs < Math.max(13, best.first * 0.84)) break;
        const n = lines(fs);
        if (n < (best ? best.n : Infinity)) best = { fs, n, first: best ? best.first : fs };
      }
      return best;
    };
    probe.classList.add('is-whole');                 // first without breaking any word...
    let best = pick(11);
    if (!best) { probe.classList.remove('is-whole'); best = pick(8); }   // ...then inside a very long one
    probe.remove();
    list.style.setProperty('--fs', px(best ? best.fs : 8));
  }

  /** Put everything in its place for the screen as it is now. Returns how far the list moved. */
  function place() {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const key = [W, H, head.offsetHeight, headRest(), here, gone].join();
    if (key === seen) return 0;
    seen = key;
    const pad = getComputedStyle(stage);
    const top = parseFloat(pad.paddingTop);
    const bottom = H - parseFloat(pad.paddingBottom);
    const side = W < 480 ? 14 : 20;
    const air = H < 480 ? 4 : 10;
    const w = W - side * 2;
    const headH = head.offsetHeight;
    const room = bottom - top - headH - air;
    plan = arrange(w, room, items.length);
    // the heading and all that is under it, centred together
    const used = Math.min(plan.height, room);
    const headTop = top + (room - used) / 2;
    const lift = (room - used) / 2;                   // arrange() centres in the room; so does the heading
    if (here) head.style.transform = `translateY(${px(headTop - headRest())})`;
    const y0 = headTop + headH + air - lift;
    const { lane, cells } = plan;
    Object.assign(sled.style, { left: px(side + lane.x), top: px(y0 + lane.y), width: px(lane.w), height: px(lane.h) });
    plan.sack = { x: side + lane.x + (SACK.x / VIEW.w) * lane.w, y: y0 + lane.y + (SACK.y / VIEW.h) * lane.h };
    let shift = 0;
    if (cells.length) {
      const first = cells[0].y;
      const last = cells[cells.length - 1];
      const gridH = last.y + last.h - first;
      if (gone) {
        const cta = H < 480 ? CTA.short : CTA.tall;
        const under = headTop + headH + air;
        const free = bottom - under;
        const gap = Math.min(CTA.gap + 10, Math.max(8, free - gridH - cta));
        const y = under + clamp((free - gridH - gap - cta) / 2, 0, 56);   // not adrift from the heading on a big screen
        shift = y - (y0 + first);
        stage.style.setProperty('--ck-cta-y', px(y + gridH + gap));
      }
      cells.forEach((c, i) => {
        const x = side + c.x;
        const y = y0 + c.y + shift;
        Object.assign(items[i].cell.style, { left: px(x), top: px(y), width: px(c.w), height: px(c.h) });
        const box = Math.min(c.h * 0.98, c.w * 0.78);
        items[i].cell.style.setProperty('--box', px(box));
        items[i].at = { x: x + c.w / 2, y: y + c.h / 2, box };
      });
      fitNotes();
    }
    return shift;
  }

  stage.append(layer);
  place();
  const ro = new ResizeObserver(() => place());
  ro.observe(stage);
  ro.observe(head);
  if (document.fonts) ctx.listen(document.fonts, 'loadingdone', fitNotes);
  const away = () => {
    ro.disconnect();
    layer.remove();
    head.style.transform = '';
    stage.style.removeProperty('--ck-cta-y');
  };
  ctx.cleanup(away);

  /* ---------- 1. the camera tilts up */
  const headMove = () => head.style.transform || 'none';
  const below = () => stage.clientHeight - (head.parentElement.offsetTop + cake.offsetTop) + 24;
  /** Out of the frame nothing of the cake is drawn, and its flames stop costing anything. */
  const putAway = (hide) => { cake.style.visibility = hide ? 'hidden' : ''; cake.firstElementChild.style.contentVisibility = hide ? 'hidden' : ''; };
  function cakeLeaves() {
    if (reduced) return animate(cake, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, essential: true }).then(() => putAway(true));
    head.animate([{ transform: 'none' }, { transform: headMove() }], { duration: T.tilt, easing: IN_OUT });
    return animate(cake, [{ transform: 'none' }, { transform: `translateY(${px(below())})` }], { duration: T.tilt, easing: IN_OUT }).then(() => putAway(true));
  }
  async function cakeReturns() {
    putAway(false);
    if (reduced) { await animate(cake, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, essential: true }); cake.style.opacity = ''; return; }
    head.animate([{ transform: headMove() }, { transform: 'none' }], { duration: T.tilt, easing: IN_OUT });
    await animate(cake, [{ transform: `translateY(${px(below())})` }, { transform: 'none' }], { duration: T.tilt, easing: IN_OUT });
    cake.style.transform = '';
  }

  /* ---------- 2. Santa flies in and tosses the gifts */
  /** Legs gallop in flight and tread slowly while he hovers. */
  const gait = (rate) => { for (const a of bob.getAnimations({ subtree: true })) if (String(a.animationName).startsWith('cake-sn-')) a.updatePlaybackRate(rate); };
  /** Where the sleigh is at t (0..1) on its way in, relative to its place: up from the lower left, levelling out. */
  function inbound(t) {
    const p = easeOut(t);
    const from = sled.offsetLeft + sled.offsetWidth + 40;
    const climb = Math.min(sled.offsetHeight * 0.9, 120);
    const slope = (-climb * 6 * p * (1 - p)) / from;
    return { x: -from * (1 - p), y: climb * (1 - smooth(p)), rot: (Math.atan(slope) * 180 * 0.6) / Math.PI, s: lerp(0.8, 1, p) };
  }
  const pose = ({ x, y, rot, s }) => `translate(${px(x)}, ${px(y)}) rotate(${rot.toFixed(2)}deg) scale(${s.toFixed(3)})`;

  /** One gift: it hops out of the sack small, grows as it falls to its place, and squashes as it lands. */
  async function toss(item, from) {
    const { at, btn, art } = item;
    const dx = from.x - at.x;
    const dy = from.y - at.y;
    const side = dx < 0 ? -1 : 1;
    const hop = clamp(sled.offsetHeight * 0.3, 18, 46);
    btn.classList.add('is-in');
    await animate(btn, along(26, (t) => ({
      transform: `translate(${px(dx * (1 - t))}, ${px(dy * (1 - t * t) - hop * 4 * t * (1 - t))}) rotate(${(side * 46 * (1 - smooth(t))).toFixed(1)}deg) scale(${lerp(0.22, 1, smooth(t)).toFixed(3)})`,
      opacity: Math.min(1, t * 14),
    })), { duration: T.fall, easing: 'linear', fill: 'none' });
    if (ctx.signal.aborted) return;
    item.landed = true;
    btn.inert = false;
    ctx.audio.sfx('tap'); // quick ones climb a scale
    animate(btn.firstElementChild, [{ opacity: 0.9, transform: 'scale(0.6, 0.5)' }, { opacity: 0, transform: 'scale(1.25, 1)' }], { duration: 520, fill: 'none' });
    animate(art, [
      { transform: 'scale(1.1, 0.86)' },
      { transform: 'scale(0.97, 1.05)', offset: 0.42 },
      { transform: 'scale(1.015, 0.985)', offset: 0.72 },
      { transform: 'none' },
    ], { duration: 420, easing: 'ease-out', fill: 'none' }).then(() => { if (!item.open) btn.classList.add('is-ready'); });
  }

  async function arrive() {
    ctx.audio.sfx('jingle', { pitch: 0.9 });
    if (reduced) {
      sled.classList.add('is-in');
      await animate(sled, [{ opacity: 0 }, { opacity: 1 }], { duration: 350, essential: true });
      for (const item of items) {
        item.btn.classList.add('is-in', 'is-ready');
        item.btn.inert = false;
        item.landed = true;
        await animate(item.btn, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, essential: true });
      }
      return;
    }
    const ms = 1500 + Math.min(700, (sled.offsetLeft + sled.offsetWidth) * 0.5);
    sled.classList.add('is-in');
    sled.animate(along(36, (t) => ({ transform: pose(inbound(t)) })), { duration: ms, easing: 'linear' });
    ctx.audio.sfx('whoosh', { duration: 0.8 });
    const start = performance.now();
    await ctx.sleep(ms * 0.5);
    ctx.audio.sfx('jingle');
    gait(0.8);
    const tosses = [];
    for (const item of [...items].reverse()) { // the far ones first, so none falls across one that has landed
      const p = inbound(Math.min(1, (performance.now() - start) / ms));
      tosses.push(toss(item, { x: plan.sack.x + p.x, y: plan.sack.y + p.y }));
      await ctx.sleep(T.toss);
    }
    await Promise.all(tosses);
    const left = ms - (performance.now() - start);
    if (left > 0 && !items.length) await ctx.sleep(left);
    gait(0.5);
  }

  function leave() {
    ctx.audio.sfx('jingle');
    if (reduced) return animate(sled, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, essential: true }).then(() => sled.remove());
    gait(1.2);
    ctx.audio.sfx('whoosh', { duration: 0.8 });
    const dist = stage.clientWidth - sled.offsetLeft + 40;
    // a small step back, then off to the right, climbing no higher than the gap under the heading
    return animate(sled, along(30, (t) => ({ transform: pose({ x: dist * t ** 2.3 - 16 * Math.sin(Math.PI * Math.min(1, t / 0.4)), y: -6 * t, rot: -5 * smooth(Math.min(1, t * 1.6)), s: 1 }), opacity: Math.min(1, (1 - t) * 10) })), { duration: T.leave, easing: 'linear' })
      .then(() => sled.remove());
  }

  /* ---------- 3. opening */
  let opened = 0;
  let settled = 0;      // opened, and its note has come to rest
  let allOpen;
  const everyOne = new Promise((resolve) => { allOpen = resolve; });
  function openGift(item, via) {
    if (item.open || !item.landed) return;
    item.open = true;
    opened++;
    clearHint();
    const { btn, art, lid, body, at } = item;
    const next = items.find((x) => !x.open);
    const hadFocus = document.activeElement === btn;
    if (next && (hadFocus || via === 'key')) next.btn.focus({ preventScroll: true });
    if (next) hint(next.btn, 'tap', T.rehint);
    btn.inert = true;
    btn.classList.remove('is-ready');
    btn.classList.add('is-open');

    const wrap = WRAPS[item.i];
    ctx.audio.sfx('pop', { pitch: 0.92 + opened * 0.07 });
    ctx.audio.sfx('paper');
    vibrate(12);
    const r = btn.getBoundingClientRect();
    ctx.fx.confetti({ x: r.left + r.width / 2, y: r.top + r.height * 0.42, count: 20, power: 330, spread: 110, angle: -90, gravity: 820, shapes: ['rect', 'rect', 'circle'], colors: wrap.confetti });

    const note = makeNote(item.text, item.i);
    item.cell.append(note);
    const done = () => { btn.remove(); if (++settled === items.length) allOpen(); };
    if (reduced) {
      animate(btn, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, essential: true });
      animate(note, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, essential: true }).then(done);
      return;
    }
    const side = item.i % 2 ? 1 : -1;
    animate(art, [{ transform: 'none' }, { transform: 'scale(1.07, 0.9)', offset: 0.3 }, { transform: 'scale(0.96, 1.04)', offset: 0.65 }, { transform: 'none' }], { duration: 300, easing: 'ease-out', fill: 'none' });
    // the lid jumps like a cork and is gone before it would fall
    animate(lid, along(18, (t) => ({
      transform: `translate(${(side * 26 * t).toFixed(1)}%, ${(-46 * easeOut(t)).toFixed(1)}%) rotate(${(side * 34 * t).toFixed(1)}deg)`,
      opacity: t < 0.3 ? 1 : 1 - smooth((t - 0.3) / 0.7),
    })), { duration: T.lid, delay: 60, easing: 'linear' });
    // the note comes up from behind the box's front, then opens to its full size as the box drops away
    const k = (at.box * 0.74) / item.cell.offsetWidth;
    animate(note, [
      { opacity: 0, transform: `translateY(16%) scale(${k.toFixed(3)})`, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      { opacity: 1, transform: `translateY(4%) scale(${(k * 1.02).toFixed(3)})`, offset: 0.12, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      { opacity: 1, transform: `translateY(-20%) scale(${(k * 1.14).toFixed(3)})`, offset: 0.4, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
      { opacity: 1, transform: 'translateY(0) scale(1.03)', offset: 0.82, easing: 'ease-in-out' },
      { opacity: 1, transform: 'none' },
    ], { duration: T.note, delay: 70, fill: 'backwards' }).then(done);
    animate(body, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(12%) scale(0.84)' }], { duration: 190, delay: 170, easing: 'ease-in' });
  }
  let lastTap = 0;
  ctx.listen(stage, 'pointerdown', () => { lastTap = performance.now(); }, true);
  for (const item of items) {
    // On press for mouse and touch (feels instant); click covers the keyboard and assistive tech.
    ctx.listen(item.btn, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      openGift(item, 'pointer');
    });
    ctx.listen(item.btn, 'click', (e) => openGift(item, e.detail === 0 ? 'key' : 'pointer'));
    ctx.listen(item.btn, 'keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }); // a held key opens one gift, not all
  }
  // Enter / Space anywhere (not on another control) opens the next gift.
  const offKeys = ctx.listen(document, 'keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
    if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) return;
    const next = items.find((x) => x.landed && !x.open);
    if (!next) return;
    e.preventDefault();
    openGift(next, 'key');
  });

  /* ================================================================ run */
  return async function play() {
    here = true;
    place();
    say('cake.santaTitle', items.length ? 'cake.santa' : 'cake.santaEmpty');
    const cleared = cakeLeaves();
    await ctx.sleep(reduced ? 300 : T.approach);
    await arrive();
    await cleared;

    if (items.length) {
      say('cake.santaTitle', 'cake.santaGifts');
      const first = items.find((x) => !x.open);   // a quick viewer has opened one already
      if (first) {
        if (byKeyboard()) first.btn.focus({ preventScroll: true });
        hint(first.btn, 'tap', T.hint);
      }
      await guard(everyOne);
      offKeys();
      clearHint();
      say('cake.santaDoneTitle', 'cake.santaDone');
      await ctx.sleep(reduced ? 0 : 260);
      leave();
      await ctx.sleep(reduced ? 300 : T.leave * 0.84); // the notes wait until he is clear of them
      gone = true;
      const moved = place();
      if (moved) list.animate([{ transform: `translateY(${px(-moved)})` }, { transform: 'none' }], { duration: reduced ? 1 : 700, easing: IN_OUT });
      await ctx.sleep(reduced ? 0 : 400);
      // It comes up where the last gift was: not under a finger that is still tapping.
      while (performance.now() - lastTap < 700) await ctx.sleep(100);
      const pressed = ctx.continueButton({ label: () => ctx.t('cake.santaNext') });
      if (byKeyboard()) { const cta = stage.querySelector('.film-cta'); if (cta) cta.focus({ preventScroll: true }); }
      await pressed;
      say('cake.title', 'cake.cut');
      items.forEach((it, i) => animate(it.cell, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: reduced ? 'none' : 'translateY(-26px)' }], { duration: 300, delay: i * 40, easing: 'ease-in', essential: true }));
      await ctx.sleep(reduced ? 300 : 220);
    } else {
      await ctx.sleep(reduced ? 900 : 1100);
      await leave();
      say('cake.title', 'cake.cut');
    }
    await cakeReturns();
    away();
  };
}
