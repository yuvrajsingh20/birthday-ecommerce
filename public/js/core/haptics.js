/**
 * Haptics with names, silent when the sound is muted (a muted phone is a phone in a quiet place).
 *   haptic('tick' | 'land' | 'knock' | 'pop' | 'wrong' | 'open')
 */
import { vibrate } from './dom.js';
import { isMuted } from './audio.js';

const KINDS = Object.freeze({ tick: 6, land: 12, knock: 10, pop: [10, 30, 14], wrong: [30, 40, 30], open: 14 });

export function haptic(kind) {
  if (isMuted()) return;
  const p = KINDS[kind];
  if (p) vibrate(p);
}
