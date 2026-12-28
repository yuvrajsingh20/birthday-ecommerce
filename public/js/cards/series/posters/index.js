/**
 * Our painted posters: fourteen scenes in one hand (kit.js), each with an empty sky at the top for a title.
 * They are the cover, the reasons and the films of the hidden sentence whenever there is no photo.
 *
 *   SCENES                 their names
 *   poster(name, w)        the picture as an address for an <img>, 360 high and 240 wide, or up to 1300 (kit.js)
 *   posterAlt(name)        what it shows, in words
 *   posterInk(name)        the colour a title has on it
 *   posterFocus(name)      [top, bottom] of what matters in it, of its 360 units: a cover shows this part
 */
import { INK, sheet } from './kit.js';
import { road, sea, train, umbrella } from './away.js';
import { lift, roof, scooter, tea, window } from './town.js';
import { cooker, cups, kite, phone, wire } from './home.js';

const { black, cream } = INK;
const POSTERS = {
  sea: [sea, black, 'Two deck chairs in front of a low sun', [96, 340]],
  train: [train, cream, 'A night train on a bridge under the moon', [88, 300]],
  tea: [tea, cream, 'A tea stall in the rain, two glasses on its bench', [98, 345]],
  scooter: [scooter, cream, 'A red scooter under strings of lights', [80, 315]],
  roof: [roof, black, 'A roof in the evening with water tanks and washing', [84, 318]],
  cups: [cups, cream, 'Two glasses of tea, their steam in one', [96, 345]],
  lift: [lift, black, 'An old lift with its gate half open', [76, 322]],
  road: [road, black, 'A small bus on a winding hill road', [84, 300]],
  kite: [kite, black, 'A big kite and the two who fly it', [88, 322]],
  umbrella: [umbrella, cream, 'Two people under one umbrella', [84, 345]],
  phone: [phone, black, 'An old telephone, ringing', [112, 315]],
  cooker: [cooker, black, 'A pressure cooker blowing its whistle', [84, 336]],
  window: [window, cream, 'One lit window at night, a cat on the sill', [104, 288]],
  wire: [wire, black, 'Two parakeets close together on a wire', [86, 286]],
};

export const SCENES = Object.freeze(Object.keys(POSTERS));
export const posterInk = (name) => POSTERS[name][1];
export const posterAlt = (name) => POSTERS[name][2];
export const posterFocus = (name) => POSTERS[name][3];

const done = new Map();
/** Painted once: it takes a few milliseconds, and the preview plays again and again. */
export function poster(name, w = 240) {
  const key = `${name} ${w}`;
  if (!done.has(key)) done.set(key, sheet(POSTERS[name][0], w));
  return done.get(key);
}
