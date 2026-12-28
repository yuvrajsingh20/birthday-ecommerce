/**
 * HTTP plumbing: body reading with limits, JSON responses, security headers, static files.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream';
import { config } from './config.js';

export class HttpError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json',
};

export function mimeFor(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

/**
 * The client's address, used as the rate-limit key. Behind TRUST_PROXY=n proxies it is the n-th
 * X-Forwarded-For entry from the right: each proxy appends the address it saw, so entries further
 * left were sent by the client and can be forged. IPv6 addresses are grouped by /64, because one
 * machine can usually pick any address in its /64.
 */
export function clientIp(req) {
  return addressKey(forwardedAddress(req) || 'unknown');
}

function forwardedAddress(req) {
  let ip = req.socket.remoteAddress || '';
  if (config.trustProxy) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (fwd.length) ip = fwd[Math.max(0, fwd.length - config.trustProxy)];
  }
  return ip;
}

/**
 * The client's full IP address (same proxy rules as clientIp, without the /64 grouping), or '' if
 * it doesn't look like one. Only for the Meta Conversions API, which matches on the exact address.
 */
export function clientAddress(req) {
  const ip = forwardedAddress(req);
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/i.exec(ip);
  if (v4) return v4[1];
  const v6 = ip.replace(/^\[([^\]]*)\](?::\d+)?$/, '$1').split('%')[0].toLowerCase();
  return /^[0-9a-f:]{2,39}$/.test(v6) && v6.includes(':') ? v6 : '';
}

function addressKey(ip) {
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/i.exec(ip); // a.b.c.d, ::ffff:a.b.c.d, a.b.c.d:port
  if (v4) return v4[1];
  const v6 = ip.replace(/^\[([^\]]*)\](?::\d+)?$/, '$1').split('%')[0].toLowerCase();
  if (!v6.includes(':')) return v6;
  const [head, tail] = v6.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(':')}::/64`;
}

/** Origins of configured external media (music / video on a CDN), allowed by the CSP. */
function musicOrigin() {
  const origins = new Set();
  for (const u of [config.musicUrl, config.videoUrl]) {
    try { if (u && /^https?:\/\//i.test(u)) origins.add(new URL(u).origin); } catch { /* relative or invalid */ }
  }
  return [...origins].join(' ');
}

/** Google Analytics hosts, allowed by the CSP only when GA4_MEASUREMENT_ID is set. */
const GA_SCRIPT = config.ga4.measurementId ? ' https://www.googletagmanager.com' : '';
const GA_CONNECT = config.ga4.measurementId ? ' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com' : '';
/**
 * Meta, opened wide on purpose when META_PIXEL_ID is set (owner's call, 2026-12-12): every Meta host
 * in every directive, plus inline and eval scripts, so nothing Meta loads is ever blocked, including
 * the Event Setup Tool and the Pixel Helper. Gift pages carry no pixel, so this adds nothing there.
 */
const META = config.metaPixel.id ? ' https://*.facebook.com https://*.facebook.net https://*.fbcdn.net' : '';
const META_INLINE = config.metaPixel.id ? " 'unsafe-inline' 'unsafe-eval'" : '';

export function securityHeaders(res) {
  const music = musicOrigin();
  const csp = [
    "default-src 'self'",
    `script-src 'self'${META_INLINE} https://checkout.razorpay.com${GA_SCRIPT}${META}`,
    `style-src 'self' 'unsafe-inline'${META}`,
    `font-src 'self' data:${META}`,
    "img-src 'self' data: blob: https:",
    `media-src 'self' blob: data:${music ? ' ' + music : ''}`,
    `connect-src 'self' https://*.razorpay.com${music ? ' ' + music : ''}${GA_CONNECT}${META}`,
    `frame-src https://*.razorpay.com${META}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (config.baseUrl.startsWith('https://')) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")');
  // No Cross-Origin-Opener-Policy: Meta's Event Setup Tool opens the site in a popup and talks to it
  // through window.opener, which any COOP value other than unsafe-none cuts.
}

/** YouTube's player without its tracking cookies: only the yearly recap's own pages may frame it. */
export const YOUTUBE_PLAYER = 'https://www.youtube-nocookie.com';

/** Let this one page show a frame from `origin`, on top of what securityHeaders() allows every page. */
export function allowFrame(res, origin) {
  const csp = String(res.getHeader('Content-Security-Policy') || '');
  if (csp) res.setHeader('Content-Security-Policy', csp.replace(/\bframe-src [^;]*/, (sources) => `${sources} ${origin}`));
}

export function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  });
  res.end(body);
}

export function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) {
      reject(new HttpError(413, 'too_large'));
      req.resume();
      return;
    }
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        done = true;
        reject(new HttpError(413, 'too_large'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
    // The client went away mid-body: answer quietly instead of logging a stack trace per request.
    req.on('error', () => { if (!done) { done = true; reject(new HttpError(400, 'aborted')); } });
  });
}

export async function readJson(req, limit = 64 * 1024) {
  // Exactly application/json: other sites can only send it after a CORS preflight, which we never
  // allow. ("text/plain; application/json" would pass a substring check without one.)
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'unsupported_media_type');
  const buf = await readBody(req, limit);
  let value;
  try {
    value = JSON.parse(buf.toString('utf8') || '{}');
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
  // Every endpoint expects an object: `null`, arrays and bare values would crash handlers.
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'invalid_json');
  return value;
}

/**
 * Serve a file from `root`. Never escapes root. HTML/JS/CSS revalidate on every load (or are
 * cached for a year when `cache` says so, for versioned ?v= URLs); media is cached for a day.
 * Text responses are compressed (brotli or gzip) when the client accepts it.
 */
export function serveFile(req, res, root, relPath, { cache, headers: extra = {} } = {}) {
  const decoded = safeDecode(relPath);
  if (decoded == null) return false;
  const full = path.resolve(root, '.' + path.posix.normalize('/' + decoded));
  if (!full.startsWith(root + path.sep) && full !== root) return false;
  let stat;
  try { stat = fs.statSync(full); } catch { return false; }
  if (!stat.isFile()) return false;

  const type = mimeFor(full);
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const isCode = /text\/html|javascript|text\/css|json/.test(type);
  const compressible = isCode || /text\/|xml|svg/.test(type);
  const cacheControl = cache || (isCode ? 'no-cache' : 'public, max-age=86400');
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl, ...(compressible ? { Vary: 'Accept-Encoding' } : {}), ...extra });
    res.end();
    return true;
  }

  const headers = { 'Content-Type': type, ETag: etag, 'Cache-Control': cacheControl, ...extra };
  if (compressible) {
    // Small text files: read, compress once per version, keep in memory.
    const body = compressedFile(full, stat, req);
    headers.Vary = 'Accept-Encoding';
    if (body.encoding) headers['Content-Encoding'] = body.encoding;
    res.writeHead(200, { ...headers, 'Content-Length': body.buffer.length });
    res.end(req.method === 'HEAD' ? undefined : body.buffer);
    return true;
  }
  headers['Accept-Ranges'] = 'bytes';
  const range = req.headers.range;
  if (range && /^bytes=\d*-\d*$/.test(range)) {
    const [s, e] = range.slice(6).split('-');
    let start = s === '' ? stat.size - Number(e) : Number(s);
    let end = s === '' || e === '' ? stat.size - 1 : Number(e);
    if (start < 0) start = 0;
    if (end >= stat.size) end = stat.size - 1;
    if (start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return true;
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') { res.end(); return true; }
    stream(fs.createReadStream(full, { start, end }), res);
    return true;
  }
  // Tiny binaries (favicon.ico, small PNGs): buffer so the Web adapter settles
  // with a real body. Streaming is for larger media / range requests.
  if (stat.size <= 64 * 1024) {
    const buf = fs.readFileSync(full);
    res.writeHead(200, { ...headers, 'Content-Length': buf.length });
    res.end(req.method === 'HEAD' ? undefined : buf);
    return true;
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') { res.end(); return true; }
  stream(fs.createReadStream(full), res);
  return true;
}

/* ------------------------------------------------------------------ compression */
const MAX_COMPRESS_BYTES = 2 * 1024 * 1024;
const compressCache = new Map(); // full path -> { key, raw, br, gz }

/**
 * The client's preferred encoding we can produce: 'br', 'gzip' or ''.
 * Skip on Vercel — the CDN already compresses. Doing it here double-gzips the
 * body; browsers decompress once and render the remaining gzip as mojibake.
 */
export function acceptedEncoding(req) {
  if (config.onVercel) return '';
  const ae = String(req.headers['accept-encoding'] || '');
  if (/\bbr\b/.test(ae)) return 'br';
  if (/\bgzip\b/.test(ae)) return 'gzip';
  return '';
}

function encodeBuffer(buf, encoding) {
  if (encoding === 'br') return zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
  return zlib.gzipSync(buf, { level: 9 });
}

function compressedFile(full, stat, req) {
  const key = `${stat.size}-${stat.mtimeMs}`;
  let entry = compressCache.get(full);
  if (!entry || entry.key !== key) {
    entry = { key, raw: fs.readFileSync(full) };
    compressCache.set(full, entry);
    while (compressCache.size > 400) compressCache.delete(compressCache.keys().next().value);
  }
  return pickEncoding(entry, req);
}

function pickEncoding(entry, req) {
  const enc = entry.raw.length > 1024 && entry.raw.length <= MAX_COMPRESS_BYTES ? acceptedEncoding(req) : '';
  if (!enc) return { buffer: entry.raw, encoding: '' };
  if (!entry[enc]) entry[enc] = encodeBuffer(entry.raw, enc);
  return { buffer: entry[enc], encoding: enc };
}

/**
 * Send a generated text body (an HTML page, the sitemap…) with a strong ETag, 304 support and
 * compression. `memo` is an optional object reused across requests to keep the compressed copies.
 */
export function sendText(req, res, status, body, { type = 'text/html; charset=utf-8', cache = 'no-cache', headers = {}, memo = null } = {}) {
  let entry = memo;
  if (!entry || entry.body !== body) {
    entry = { body, raw: Buffer.from(body, 'utf8') };
    entry.etag = `"${crypto.createHash('sha1').update(entry.raw).digest('base64url').slice(0, 22)}"`;
    if (memo) { for (const k of Object.keys(memo)) delete memo[k]; Object.assign(memo, entry); entry = memo; }
  }
  const base = { 'Content-Type': type, 'Cache-Control': cache, ETag: entry.etag, Vary: 'Accept-Encoding', ...headers };
  if (status === 200 && req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, base);
    res.end();
    return;
  }
  const out = pickEncoding(entry, req);
  if (out.encoding) base['Content-Encoding'] = out.encoding;
  res.writeHead(status, { ...base, 'Content-Length': out.buffer.length });
  res.end(req.method === 'HEAD' ? undefined : out.buffer);
}

/**
 * pipeline() closes the file when the client goes away early and handles read errors; a bare
 * .pipe() kept one file descriptor open per aborted download, and an unhandled read error
 * (e.g. EMFILE) crashed the process.
 */
function stream(file, res) {
  pipeline(file, res, () => { /* aborted download or read error: both streams are destroyed */ });
}

function safeDecode(p) {
  try {
    const d = decodeURIComponent(p);
    if (d.includes('\0')) return null;
    return d;
  } catch {
    return null;
  }
}
