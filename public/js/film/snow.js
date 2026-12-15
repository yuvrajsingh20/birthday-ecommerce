/**
 * Falling snow for Christmas gifts: one canvas behind the scenes (many small flakes) and one in
 * front (a few large, soft ones), so every scene of the film sits inside the same snowfall. The front
 * one is hidden while the clip plays (css/scenes/video.css).
 * Reduced motion: the flakes are drawn once and stay still.
 */
import { prefersReducedMotion } from '../core/dom.js';

export function startSnow(root, stageHost) {
  const reduced = prefersReducedMotion();
  const layers = [
    { front: false, per: 5600, max: 170, r: [0.7, 2.1], v: [16, 44], a: [0.35, 0.85] },
    { front: true, per: 52000, max: 22, r: [2.2, 4.6], v: [42, 82], a: [0.2, 0.5] },
  ].map((o) => {
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;max-width:none;pointer-events:none;transition:opacity 0.6s ease';
    if (o.front) stageHost.after(cv); else stageHost.before(cv);
    return { ...o, cv, c: cv.getContext('2d'), flakes: [] };
  });
  const rnd = (a, b) => a + Math.random() * (b - a);
  let W = 0;
  let H = 0;
  let raf = 0;
  let last = 0;
  let clock = 0;

  // one soft flake, drawn scaled: cheaper than a gradient per flake per frame
  const flake = document.createElement('canvas');
  flake.width = 32;
  flake.height = 32;
  const f = flake.getContext('2d');
  const g = f.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,250,255,0.85)');
  g.addColorStop(1, 'rgba(255,250,255,0)');
  f.fillStyle = g;
  f.fillRect(0, 0, 32, 32);

  function resize() {
    W = root.clientWidth || window.innerWidth;
    H = root.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const L of layers) {
      L.cv.width = Math.round(W * dpr);
      L.cv.height = Math.round(H * dpr);
      L.c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(L.max, Math.max(6, Math.round((W * H) / L.per)));
      L.flakes = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H, r: rnd(...L.r), v: rnd(...L.v), a: rnd(...L.a), sw: rnd(8, 26), sp: rnd(0.4, 1.1), ph: Math.random() * 6.28,
      }));
    }
    if (reduced) draw(0);
  }
  function draw(dt) {
    for (const L of layers) {
      L.c.clearRect(0, 0, W, H);
      for (const k of L.flakes) {
        k.y += k.v * dt;
        if (k.y > H + 8) { k.y = -8; k.x = Math.random() * W; }
        const s = k.r * 2.3;
        L.c.globalAlpha = k.a;
        L.c.drawImage(flake, k.x + Math.sin(clock * k.sp + k.ph) * k.sw - s / 2, k.y - s / 2, s, s);
      }
    }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    draw(dt);
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  if (!reduced) raf = requestAnimationFrame(loop);
  return {
    stop() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const L of layers) L.cv.remove();
    },
  };
}
