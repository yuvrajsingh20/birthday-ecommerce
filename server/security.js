/**
 * IDs, secrets, PIN hashing and an in-memory rate limiter.
 */
import crypto from 'node:crypto';

const ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes

export function randomId(len = 10) {
  const bytes = crypto.randomBytes(len * 2);
  let out = '';
  for (let i = 0; out.length < len && i < bytes.length; i++) {
    // rejection sampling keeps the distribution uniform
    if (bytes[i] < 256 - (256 % ALPHABET.length)) out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out.length === len ? out : randomId(len);
}

export const isId = (v, min = 8, max = 32) => typeof v === 'string' && v.length >= min && v.length <= max && /^[A-Za-z0-9]+$/.test(v);

export function secretToken() {
  return crypto.randomBytes(24).toString('base64url');
}

export function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

const SCRYPT = { N: 16384, r: 8, p: 1 };

function scrypt(pin, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(pin), salt, 32, SCRYPT, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pin, salt);
  return { salt: salt.toString('base64'), hash: hash.toString('base64') };
}

export async function verifyPin(pin, stored) {
  if (!stored || !stored.salt || !stored.hash) return false;
  const hash = await scrypt(pin, Buffer.from(stored.salt, 'base64'));
  return safeEqual(hash, Buffer.from(stored.hash, 'base64'));
}

export function safeEqual(a, b) {
  const ba = Buffer.isBuffer(a) ? a : Buffer.from(String(a));
  const bb = Buffer.isBuffer(b) ? b : Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function hmacHex(secret, data) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

/**
 * Fixed-window limiter: hit(key, limit, windowMs) -> { ok, remaining, retryAfter (s) }.
 * Memory is bounded by pruning expired windows.
 */
export class RateLimiter {
  constructor() {
    this.windows = new Map();
    setInterval(() => this.prune(), 60_000).unref();
  }

  hit(key, limit, windowMs) {
    const now = Date.now();
    let w = this.windows.get(key);
    if (!w || w.resetAt <= now) {
      w = { count: 0, resetAt: now + windowMs };
      this.windows.set(key, w);
    }
    w.count += 1;
    return { ok: w.count <= limit, remaining: Math.max(0, limit - w.count), retryAfter: Math.ceil((w.resetAt - now) / 1000) };
  }

  peek(key, limit) {
    const w = this.windows.get(key);
    if (!w || w.resetAt <= Date.now()) return { ok: true, remaining: limit, retryAfter: 0 };
    return { ok: w.count < limit, remaining: Math.max(0, limit - w.count), retryAfter: Math.ceil((w.resetAt - Date.now()) / 1000) };
  }

  reset(key) {
    this.windows.delete(key);
  }

  /** Give back one hit (e.g. a try that was counted up front and turned out to be fine). */
  refund(key) {
    const w = this.windows.get(key);
    if (w && w.count > 0) w.count -= 1;
  }

  prune() {
    const now = Date.now();
    for (const [k, w] of this.windows) if (w.resetAt <= now) this.windows.delete(k);
  }
}
