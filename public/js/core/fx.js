/**
 * Particle effects on one shared full-screen canvas: confetti bursts and rain, sparkles,
 * floating hearts, and balloon-pop shards.
 *
 *   confetti({ x, y, count, spread, power, angle, colors, shapes, gravity })  x/y in CSS px
 *   confettiRain({ duration, density })
 *   sparkles({ x, y, count, colors })
 *   hearts({ x, y, count, colors, shape })
 *   shards({ x, y, color, count })
 *   clearFx()
 */
import { prefersReducedMotion } from './dom.js';

const PALETTE = ['#f25f5c', '#ffb703', '#ff8fab', '#8ecae6', '#90be6d', '#f9c74f', '#c77dff', '#ff7b54'];

let canvas = null;
let ctx = null;
let dpr = 1;
let particles = [];
let running = false;
let last = 0;
let rainUntil = 0;
let rainDensity = 0;

function ensureCanvas() {
  if (canvas && canvas.isConnected) return;
  canvas = document.createElement('canvas');
  canvas.className = 'fx-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  resize();
  window.addEventListener('resize', resize, { passive: true });
}

function resize() {
  if (!canvas) return;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}

function start() {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

function scaleCount(n) {
  if (prefersReducedMotion()) return Math.max(4, Math.round(n * 0.2));
  const small = window.innerWidth < 560;
  return Math.round(n * (small ? 0.65 : 1));
}

function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (now < rainUntil) {
    const n = rainDensity * dt; // expected new pieces this frame (may be fractional)
    const k = Math.min(50, Math.floor(n) + (Math.random() < n % 1 ? 1 : 0));
    for (let i = 0; i < k; i++) {
      particles.push(makeConfetti(Math.random() * window.innerWidth, -12, { power: 0, spread: 0, angle: 90, gravity: 380, rain: true }));
    }
  }

  const H = window.innerHeight;
  const alive = [];
  for (const p of particles) {
    p.life += dt;
    p.vx *= 1 - p.drag * dt;
    p.vy = p.vy * (1 - p.drag * dt) + p.gravity * dt;
    p.x += p.vx * dt + Math.sin(p.life * p.wobbleSpeed) * p.wobble * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    const fade = p.ttl ? Math.max(0, 1 - Math.max(0, p.life - p.ttl * 0.6) / (p.ttl * 0.4)) : 1;
    if (p.y < H + 40 && (!p.ttl || p.life < p.ttl)) alive.push(p);
    draw(p, fade);
  }
  particles = alive;

  if (particles.length || now < rainUntil) requestAnimationFrame(loop);
  else {
    running = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function draw(p, fade) {
  ctx.save();
  ctx.globalAlpha = p.alpha * fade;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = p.color;
  switch (p.shape) {
    case 'circle':
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'heart': {
      const s = p.size / 16;
      ctx.scale(s, s);
      ctx.beginPath();
      ctx.moveTo(0, 5);
      ctx.bezierCurveTo(-9, -2, -6, -11, 0, -6);
      ctx.bezierCurveTo(6, -11, 9, -2, 0, 5);
      ctx.fill();
      break;
    }
    case 'star': {
      const r = p.size * 0.55;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'spark': {
      const r = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.quadraticCurveTo(0, 0, 0, r);
      ctx.quadraticCurveTo(0, 0, -r, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r);
      ctx.fill();
      break;
    }
    case 'shard':
      ctx.beginPath();
      ctx.moveTo(-p.size * 0.5, -p.size * 0.2);
      ctx.lineTo(p.size * 0.5, -p.size * 0.35);
      ctx.lineTo(p.size * 0.1, p.size * 0.45);
      ctx.closePath();
      ctx.fill();
      break;
    default: {
      // paper rectangle that "flips" as it spins
      const flip = Math.abs(Math.cos(p.life * p.flipSpeed));
      ctx.fillRect(-p.size * 0.5, -p.size * 0.3 * flip, p.size, p.size * 0.6 * flip + 0.6);
    }
  }
  ctx.restore();
}

function makeConfetti(x, y, { power = 900, spread = 70, angle = -90, gravity = 900, colors = PALETTE, shapes = ['rect', 'rect', 'circle', 'star'], rain = false } = {}) {
  const a = ((angle + (Math.random() - 0.5) * spread) * Math.PI) / 180;
  const v = rain ? 60 + Math.random() * 80 : power * (0.45 + Math.random() * 0.55);
  return {
    x, y,
    vx: Math.cos(a) * v,
    vy: Math.sin(a) * v,
    gravity: gravity * (0.85 + Math.random() * 0.3),
    drag: rain ? 0.4 : 2.1,
    size: 7 + Math.random() * 7,
    color: colors[Math.floor(Math.random() * colors.length)],
    shape: shapes[Math.floor(Math.random() * shapes.length)],
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 12,
    flipSpeed: 4 + Math.random() * 6,
    wobble: rain ? 40 : 20,
    wobbleSpeed: 2 + Math.random() * 3,
    alpha: 1,
    life: 0,
    ttl: rain ? 0 : 3.2 + Math.random() * 1.2,
  };
}

export function confetti({ x = window.innerWidth / 2, y = window.innerHeight * 0.6, count = 120, ...opts } = {}) {
  ensureCanvas();
  const n = scaleCount(count);
  for (let i = 0; i < n; i++) particles.push(makeConfetti(x, y, opts));
  start();
}

/** Two side cannons, like a celebration. */
export function confettiCannons({ count = 90, colors } = {}) {
  const H = window.innerHeight;
  const W = window.innerWidth;
  confetti({ x: -10, y: H * 0.75, angle: -60, spread: 40, power: 1150, count, colors });
  confetti({ x: W + 10, y: H * 0.75, angle: -120, spread: 40, power: 1150, count, colors });
}

export function confettiRain({ duration = 4000, density = 60 } = {}) {
  ensureCanvas();
  rainUntil = performance.now() + (prefersReducedMotion() ? 600 : duration);
  rainDensity = scaleCount(density);
  start();
}

export function sparkles({ x, y, count = 14, colors = ['#fff6c8', '#ffd166', '#ffffff', '#ffc2d4'], radius = 90 } = {}) {
  ensureCanvas();
  const n = scaleCount(count);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = radius * (1.2 + Math.random() * 1.6);
    particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      gravity: 60,
      drag: 3.2,
      size: 3 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      shape: 'spark',
      rot: 0,
      spin: (Math.random() - 0.5) * 4,
      flipSpeed: 0,
      wobble: 0,
      wobbleSpeed: 0,
      alpha: 1,
      life: 0,
      ttl: 0.8 + Math.random() * 0.6,
    });
  }
  start();
}

/** shape: 'heart' (default), or any other drawn shape ('star', 'circle', 'spark') for the same rising burst. */
export function hearts({ x, y, count = 12, colors = ['#ff6b9a', '#ff8fab', '#ffb3c6', '#e2557f'], shape = 'heart' } = {}) {
  ensureCanvas();
  const n = scaleCount(count);
  for (let i = 0; i < n; i++) {
    const a = (-90 + (Math.random() - 0.5) * 120) * Math.PI / 180;
    const v = 180 + Math.random() * 260;
    particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      gravity: -40,
      drag: 1.6,
      size: 12 + Math.random() * 14,
      color: colors[Math.floor(Math.random() * colors.length)],
      shape,
      rot: (Math.random() - 0.5) * 0.6,
      spin: (Math.random() - 0.5) * 1.2,
      flipSpeed: 0,
      wobble: 30,
      wobbleSpeed: 2 + Math.random() * 2,
      alpha: 0.95,
      life: 0,
      ttl: 1.8 + Math.random() * 1.2,
    });
  }
  start();
}

export function shards({ x, y, color = '#ff6b6b', count = 16 } = {}) {
  ensureCanvas();
  const n = scaleCount(count);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 220 + Math.random() * 420;
    particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 120,
      gravity: 900,
      drag: 2.4,
      size: 6 + Math.random() * 10,
      color,
      shape: 'shard',
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 18,
      flipSpeed: 0,
      wobble: 0,
      wobbleSpeed: 0,
      alpha: 1,
      life: 0,
      ttl: 0.9 + Math.random() * 0.5,
    });
  }
  start();
}

export function clearFx() {
  particles = [];
  rainUntil = 0;
}
