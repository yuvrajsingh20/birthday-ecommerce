/**
 * Deterministic randomness for the 3D world. Every "random" choice (a colour, a wobble, where a scrap
 * lands) comes from a generator seeded by the gift's content, so the recipient sees exactly what the
 * sender saw in the preview and paid for. Never use Math.random() for anything that stays on screen.
 *
 *   const r = randomFor(gift, 'balloons');   // one stream per purpose, stable across sessions
 *   r.next() in [0,1) · r.range(a, b) · r.int(a, b) · r.pick(list) · r.chance(p) · r.sign() · r.gauss()
 */

/** FNV-1a, 32 bit. */
export function hashString(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for visuals. */
export function generator(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRandom(seed) {
  const next = generator(seed);
  let spare = null;
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    sign: () => (next() < 0.5 ? -1 : 1),
    gauss() {
      if (spare !== null) { const s = spare; spare = null; return s; }
      let u = 0; let v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      const m = Math.sqrt(-2 * Math.log(u));
      spare = m * Math.sin(2 * Math.PI * v);
      return m * Math.cos(2 * Math.PI * v);
    },
  };
}

/**
 * The content both sides share (photo URLs differ between preview and the real link, so they are
 * left out; the number of photos and their captions are in).
 */
export function giftSeed(gift) {
  const g = gift || {};
  return [
    g.recipient, g.sender, g.age, g.cake,
    (g.reasons || []).join('␞'),
    (g.photos || []).map((p) => p.caption || '').join('␞'),
    g.letter,
  ].join('␟');
}

/** A generator for one purpose ("balloons", "confetti"...) of one gift. */
export function randomFor(gift, purpose = '') {
  return makeRandom(hashString(`${giftSeed(gift)}␝${purpose}`));
}
