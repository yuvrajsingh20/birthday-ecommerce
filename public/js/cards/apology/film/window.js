/**
 * The place everything happens at: one window with a wooden sill, the plant on it, the weather behind the glass, the
 * light in the room, and later two birds. It lies under all the scenes (the stage's `chrome`), so that it is one place
 * and not a new picture each time: the camera moves (film.css, "where the camera stands"), and what has recovered
 * stays recovered.
 *
 *   createWindow() returns
 *     join(f)                       for createStage: { el, show(id) }. show() brings the window to the state in which
 *                                   that scene begins, from wherever a tap in the last scene has left it
 *     to(values, ms, { easing, delay })   moves some of the numbers below there. A promise for its end
 *     set(values)                   the same, at once
 *     birds                         birds.js: how close they are is up to the scene
 *     soil()                        where the water lands, on the stage
 *     sheet                         where the envelope has let go of the letter: { x, y, w, h } on the stage
 *
 * The numbers, 0 to 1:
 *   lift leaf sprout open fresh wet    the plant (plant.js)
 *   can tilt pour drop                 the watering can (can.js)
 *   birds                              the birds have come (birds.js)
 *   rain clear warm sun                rain on the glass, the clear view, the light in the room, the sun in the window
 */
import { h, fromHTML, clamp, lerp } from '../../../core/dom.js';
import { createPlant } from './plant.js';
import { createBirds } from './birds.js';
import { createCan } from './can.js';
import { BEADS, FRAME, OUTSIDE, SILL } from './view.js';

const IDLE = { can: 0, tilt: 0, pour: 0, drop: 0 };
const RAIN = { ...IDLE, lift: 0, leaf: 0, sprout: 0, open: 0, fresh: 0, wet: 0, birds: 0, rain: 1, clear: 0, warm: 0, sun: 0 };
/** What each tap leaves behind (recover.js): the first drop, water, light, a new leaf. */
export const AFTER = [{ ...RAIN, lift: 0.07, leaf: 0.05, fresh: 0.08, wet: 0.35 }];
AFTER.push({ ...AFTER[0], lift: 0.5, leaf: 0.55, fresh: 0.5, wet: 1 });
AFTER.push({ ...AFTER[1], lift: 0.57, leaf: 0.62, fresh: 0.68, rain: 0, clear: 0.85, warm: 0.8 });
AFTER.push({ ...AFTER[2], lift: 1, leaf: 1, sprout: 1, fresh: 1 });

/** How a scene begins. */
const BEGINS = {
  hello: RAIN,
  'say-1': AFTER[0],
  'say-2': AFTER[1],
  'say-3': AFTER[2],
  ask: { ...AFTER[3], birds: 1 },
  later: { ...AFTER[3], birds: 1, warm: 0.55 },
  thanks: { ...AFTER[3], birds: 1, open: 1, clear: 1, warm: 1, sun: 1 },
};

const PLANT = ['lift', 'leaf', 'sprout', 'open', 'fresh', 'wet'];
const CAN = Object.keys(IDLE);
const SKY = ['rain', 'clear', 'warm', 'sun'];
/** From one scene to the next it takes this long; after the last tap the flower has time to open. */
const SETTLES = 700;
const OPENS = 1900;
const soft = (p) => p * p * (3 - 2 * p);

/** Rain in the air, and a few drops that run down the glass. */
const streaks = () => Array.from({ length: 16 }, (_, i) => h('i', { style: {
  left: `${(i * 61) % 100}%`, top: `${(i * 97) % 330}px`, height: `${26 + ((i * 7) % 22)}px`, animationDuration: `${900 + ((i * 137) % 420)}ms`, animationDelay: `-${(i * 283) % 1300}ms`,
} }));
const runs = () => [[12, 7.5, 0], [29, 9, 3.1], [44, 8, 5.6], [61, 8.5, 1.7], [78, 7, 4.4], [92, 9.5, 6.3]].map(([left, s, ago]) => h('i', { style: { left: `${left}%`, animationDuration: `${s}s`, animationDelay: `-${ago}s` } }));

export function createWindow() {
  const [plant, can, birds] = [createPlant(), createCan(), createBirds()];
  const [clear, beads, sill, frame] = [OUTSIDE.clear, BEADS, SILL, FRAME].map(fromHTML);
  const sun = clear.querySelector('.ap-sun');
  const rain = h('div', { class: 'ap-rain' }, streaks());
  const drops = h('div', { class: 'ap-runs' }, runs());
  const [cold, warm] = ['is-cold', 'is-warm'].map((cls) => h('i', { class: `ap-veil ${cls}` }));
  const el = h('div', { class: 'ap-set is-still', attrs: { 'aria-hidden': 'true' } }, // still: the camera does not move into its first place
    h('div', { class: 'ap-cam' },
      h('i', { class: 'ap-paper' }),
      h('i', { class: 'ap-dado' }),
      h('div', { class: 'ap-glass' }, fromHTML(OUTSIDE.grey), clear, rain, beads, drops),
      frame,
      h('i', { class: 'ap-sill' }),
      sill,
      h('div', { class: 'ap-pot' }, plant.el, can.el, birds.el)),
    cold, warm);

  let f = null;
  let shown = '';
  let now = { ...RAIN };
  const owner = {}; // which movement a number belongs to: a later one takes it over

  function draw(keys) {
    const has = (list) => list.some((key) => keys.includes(key));
    if (has(PLANT)) plant.draw(now);
    if (has(CAN)) can.draw(now);
    if (keys.includes('birds')) birds.draw(now);
    if (!has(SKY)) return;
    clear.style.opacity = now.clear;
    sun.style.transform = `translateY(${lerp(125, 0, now.sun).toFixed(1)}px)`; // from right behind the hills
    for (const node of [rain, drops]) {
      node.style.opacity = now.rain;
      node.classList.toggle('is-off', now.rain === 0);
    }
    beads.style.opacity = clamp(now.rain + 0.5 * (1 - now.sun), 0, 1);
    sill.style.opacity = now.warm;
    frame.style.setProperty('--lit', now.warm);
    cold.style.opacity = 1 - now.warm;
    warm.style.opacity = now.warm;
  }

  function set(values) {
    for (const key of Object.keys(values)) owner[key] = null;
    now = { ...now, ...values };
    draw(Object.keys(values));
  }

  function to(values, ms, { easing = soft, delay = 0 } = {}) {
    const me = {};
    const keys = Object.keys(values);
    let from = null;
    for (const key of keys) owner[key] = me;
    return f.tween(ms, (p) => {
      if (!from) from = { ...now };
      const mine = keys.filter((key) => owner[key] === me);
      for (const key of mine) now[key] = lerp(from[key], values[key], p);
      if (mine.length) draw(mine);
    }, { easing, delay });
  }

  function show(id) {
    const goal = { ...(BEGINS[id] || AFTER[3]), ...IDLE };
    el.dataset.view = id === 'photos' && f.gift.photos.length === 1 ? 'photo' : id;
    if (shown) el.classList.remove('is-still');
    if (!shown) set(goal);
    else if (id === 'hello') { // once more from the start: it does not wither before our eyes
      el.animate([{ opacity: 1, easing: 'ease-in' }, { opacity: 0, offset: 0.3 }, { opacity: 0, offset: 0.5, easing: 'ease-out' }, { opacity: 1 }], f.reduced ? 1 : 1000);
      f.after(f.reduced ? 0 : 450, () => set(goal));
    } else {
      const left = Object.fromEntries(Object.entries(goal).filter(([key, value]) => Math.abs(now[key] - value) > 0.001));
      if (Object.keys(left).length) to(left, id === 'thanks' ? OPENS : SETTLES);
      // but water is not wound back: the drop has landed, and what is still in the air falls
      set({ drop: 0 });
      if (now.pour > 0) to({ pour: 1 }, 240, { easing: (p) => p * p }).then(() => set({ pour: 0 }));
    }
    if (goal.birds) f.frame((t, dt) => birds.step(dt));
    shown = id;
  }

  return {
    birds,
    to,
    set,
    sheet: null,
    soil: () => f.place(plant.el, { x: 0.58, y: 0.682 }),
    join(stage) {
      f = stage;
      draw(Object.keys(now));
      return { el, show };
    },
  };
}
