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

/*
 * The copy of a gift's PIN that the owner admin can read back, so that support can give a lost PIN
 * to the buyer (gifts made since this copy was introduced; older gifts have only the hash above).
 * AES-256-GCM with a key derived from `secret`, which lives in the server's environment, not in the
 * gift record: a copy of the database alone doesn't reveal PINs. The gift id is bound in as
 * additional data, so a sealed PIN can't be moved to another gift. Format: v1.<iv>.<tag>.<ciphertext>
 * (base64url). openPin() returns null for anything it can't open (no secret, a changed secret, a
 * tampered value, another gift's copy) instead of throwing.
 */
const PIN_COPY_INFO = 'wishora pin copy v1';
const SEALED_PIN_RE = /^v1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{4,16})$/;

function pinCopyKey(secret) {
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(String(secret), 'utf8'), Buffer.alloc(0), PIN_COPY_INFO, 32));
}

export function sealPin(pin, secret, giftId) {
  if (!secret || !giftId || !/^\d{4,6}$/.test(String(pin))) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', pinCopyKey(secret), iv);
  cipher.setAAD(Buffer.from(String(giftId), 'utf8'));
  const ct = Buffer.concat([cipher.update(String(pin), 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ct.toString('base64url')}`;
}

export function openPin(sealed, secret, giftId) {
  if (!secret || !giftId || typeof sealed !== 'string') return null;
  const m = SEALED_PIN_RE.exec(sealed);
  if (!m) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', pinCopyKey(secret), Buffer.from(m[1], 'base64url'));
    decipher.setAAD(Buffer.from(String(giftId), 'utf8'));
    decipher.setAuthTag(Buffer.from(m[2], 'base64url'));
    const pin = Buffer.concat([decipher.update(Buffer.from(m[3], 'base64url')), decipher.final()]).toString('utf8');
    return /^\d{4,6}$/.test(pin) ? pin : null;
  } catch {
    return null;
  }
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
