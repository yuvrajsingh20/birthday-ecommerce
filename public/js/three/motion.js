/**
 * Motion helpers for 3D scenes.
 *
 * tween(scope, { duration, delay, ease, onUpdate, signal }) -> Promise
 *   Runs on wall-clock time sampled each frame of the stage scope, and a timer finishes it if frames
 *   stop (hidden tab, lost GPU context), so a scene can never hang waiting for an animation.
 *   onUpdate(eased, raw) is called with 1 at the end. Rejects with an AbortError if `signal` aborts.
 *
 * Easing is named for what it feels like on paper and card:
 *   EASE.settle  quick out, tiny overshoot, settles (a card dropping into place)
 *   EASE.hinge   slow start, firm finish (a fold opening against stiff paper)
 *   EASE.lift    gentle out (something light rising)
 */
import { abortError } from '../core/dom.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a || 1));
export const smoothstep = (a, b, v) => { const t = invLerp(a, b, v); return t * t * (3 - 2 * t); };
/** Frame-rate independent exponential smoothing toward `target` (lambda ~ 4 slow … 20 snappy). */
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));

export const EASE = Object.freeze({
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  outBack: (t, s = 1.4) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  /** A card dropping into place: fast, ~4% overshoot, settles. */
  settle: (t) => {
    if (t >= 1) return 1;
    const d = Math.exp(-6.5 * t);
    return 1 - d * Math.cos(t * Math.PI * 1.6) * (1 - t * 0.15);
  },
  /** Stiff paper opening: slow start, firm finish with a whisper of rebound. */
  hinge: (t) => {
    const base = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    return base + Math.sin(t * Math.PI) * 0.03 * t;
  },
  lift: (t) => 1 - Math.pow(1 - t, 2.2),
});

export function tween(scope, { duration = 600, delay = 0, ease = EASE.outCubic, onUpdate, signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) { reject(abortError()); return; }
    const t0 = performance.now() + delay;
    const span = Math.max(1, duration);
    let done = false;
    let off = () => {};
    let timer = 0;
    const call = (e, p) => { try { if (onUpdate) onUpdate(e, p); } catch (err) { console.error('[tween]', err); } };
    const finish = () => {
      if (done) return;
      done = true;
      off();
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      call(1, 1);
      resolve();
    };
    const onAbort = () => {
      if (done) return;
      done = true;
      off();
      clearTimeout(timer);
      reject(abortError());
    };
    off = scope.onFrame(() => {
      const now = performance.now();
      if (now < t0) return;
      const p = (now - t0) / span;
      if (p >= 1) { finish(); return; }
      call(ease(p), p);
    });
    timer = setTimeout(finish, delay + duration + 320);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    scope.start();
  });
}

/**
 * Fixed-step physics: advance `fn(step)` in steps of `step` seconds for the frame's dt (at most `max`
 * steps; leftover time carries over in `state.acc`). Walls, ropes, springs and flutter land the same at
 * 30 and 60 fps.   const st = {};  scope.onFrame((dt) => fixedStep(st, dt, 1 / 120, 4, (h) => sim(h)));
 * Returns how many steps ran.
 */
export function fixedStep(state, dt, step = 1 / 120, max = 4, fn) {
  state.acc = Math.min((state.acc || 0) + dt, step * max);
  let n = 0;
  while (state.acc >= step && n < max) { fn(step); state.acc -= step; n++; }
  return n;
}

/** Run tweens at the same time; resolves when all are done. */
export const together = (...ps) => Promise.all(ps);

/**
 * A critically damped spring follower for values driven by input (drag, tilt):
 *   const s = spring(0, { stiffness: 120 });  each frame: s.target = v; s.step(dt); use s.value
 */
export function spring(value = 0, { stiffness = 140, damping = 2 * Math.sqrt(140) } = {}) {
  return {
    value,
    velocity: 0,
    target: value,
    step(dt) {
      const f = -stiffness * (this.value - this.target) - damping * this.velocity;
      this.velocity += f * dt;
      this.value += this.velocity * dt;
      return this.value;
    },
    snap(v) { this.value = this.target = v; this.velocity = 0; },
  };
}
