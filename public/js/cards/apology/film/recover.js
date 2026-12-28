/**
 * What the recipient's taps do for the plant, in this order: one drop of water, a can full, the rain stops and the
 * light comes back, a new leaf unrolls and the bud lifts its head.
 *
 *   firstDrop(f, room)          with the first tap
 *   recover(f, room, i, n)      with the tap on message i (0…) of n. When there are fewer than three, the last one does
 *                               the rest too: the plant stands before the letter comes
 * Each is a promise for the end of it. room is createWindow().
 */
import { easeOutCubic } from '../../../core/dom.js';
import { AFTER } from './window.js';

const falling = (p) => p * p;
/** Up, a little too far, and back. */
const settling = (p) => 1 + 2.3 * (p - 1) ** 3 + 1.3 * (p - 1) ** 2;
const only = (state, ...keys) => Object.fromEntries(keys.map((key) => [key, state[key]]));

/** For whoever wants no movement: what has come of it, and time to see it. */
function still(f, room, after) {
  room.set(after);
  return f.wait(900);
}

const DROPLET = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.400" fill="#e9f3ff"/><circle cx="11" cy="11" r="1.200" fill="#fff"/></svg>';
const splash = (f, room, n) => f.burst(room.soil(), { n, make: () => DROPLET, spread: 26, rise: 26, fall: 8, ms: 420, spin: 0 });

export async function firstDrop(f, room) {
  if (f.reduced) { await still(f, room, AFTER[0]); return; }
  f.sfx('swoosh');
  room.to({ can: 1 }, 640, { easing: easeOutCubic });
  await room.to({ tilt: 0.72 }, 420, { delay: 400 });
  await room.to({ drop: 1 }, 340, { easing: falling });
  f.sfx('tap');
  splash(f, room, 5);
  room.to({ wet: AFTER[0].wet }, 700);
  await room.to({ lift: 0.18, leaf: 0.13 }, 190, { easing: easeOutCubic }); // the stem gives a start
  room.to({ can: 0, tilt: 0 }, 640);
  await room.to(only(AFTER[0], 'lift', 'leaf', 'fresh'), 560);
}

async function water(f, room) {
  f.sfx('swoosh');
  room.to({ can: 1 }, 640, { easing: easeOutCubic });
  await room.to({ tilt: 1 }, 460, { delay: 380 });
  f.sfx('sparkle');
  await room.to({ pour: 0.5 }, 240, { easing: falling });
  room.to({ wet: 1 }, 800);
  for (const at of [0, 260, 520, 780]) f.after(at, () => splash(f, room, 4));
  f.after(500, () => f.sfx('sparkle'));
  await room.to(only(AFTER[1], 'lift', 'leaf', 'fresh'), 1150, { delay: 120 });
  room.to({ pour: 1 }, 240, { easing: falling });
  await room.to({ tilt: 0, can: 0 }, 640);
}

async function light(f, room) {
  f.sfx('chime');
  room.to({ rain: 0 }, 700);
  room.to(only(AFTER[2], 'lift', 'leaf', 'fresh'), 1200, { delay: 350 });
  await room.to(only(AFTER[2], 'clear', 'warm'), 1450, { delay: 200 });
}

async function rise(f, room) {
  f.sfx('whoosh');
  room.to({ sprout: 1 }, 1300, { easing: easeOutCubic });
  room.to({ fresh: 1, leaf: 1 }, 1100);
  await room.to({ lift: 1 }, 1250, { easing: settling, delay: 120 });
}

const STEPS = [water, light, rise];
/** How long after a step the next one may begin, when the last message does several. */
const NEXT_AT = [2300, 1000, 0];

export async function recover(f, room, i, n) {
  const last = i === n - 1 ? STEPS.length - 1 : i;
  if (f.reduced) { await still(f, room, AFTER[last + 1]); return; }
  for (let step = i; step < last; step += 1) {
    STEPS[step](f, room);
    await f.wait(NEXT_AT[step]);
  }
  await STEPS[last](f, room);
}
