/**
 * HTTP plumbing shared by both hosts (Next.js route handlers and the plain Node server):
 *
 *   request   { method, url: URL, headers: {lowercase: value}, ip, proto, body(limit) -> Buffer }
 *   response  { status, headers, body: string | Buffer | null }
 *
 * Handlers take a request and return a response (or throw HttpError); only server/node.js and
 * server/web.js touch the host's own request/response objects. Static files are Node-only: under
 * Next they come from public/ directly.
 */
import fs from 'node:fs';
import path from 'node:path';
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
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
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
export function clientIp({ remoteAddress, headers }) {
  let ip = remoteAddress || 'unknown';
  if (config.trustProxy) {
    const fwd = String(headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (fwd.length) ip = fwd[Math.max(0, fwd.length - config.trustProxy)];
  }
  return addressKey(ip);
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

/** Headers for every response: set by server/node.js, and by next.config.mjs under Next. */
export function securityHeaders() {
  const music = musicOrigin();
  const csp = [
    "default-src 'self'",
    "script-src 'self' https://checkout.razorpay.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    `media-src 'self' blob: data:${music ? ' ' + music : ''}`,
    `connect-src 'self' https://*.razorpay.com${music ? ' ' + music : ''}`,
    'frame-src https://*.razorpay.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
  const headers = {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  };
  if (config.baseUrl.startsWith('https://')) headers['Strict-Transport-Security'] = 'max-age=15552000';
  return headers;
}

/* ------------------------------------------------------------------ responses */
export function json(status, data, headers = {}) {
  return { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }, body: JSON.stringify(data) };
}

export function empty(status, headers = {}) {
  return { status, headers, body: null };
}

/** A thrown error as a response: HttpError says what to send; anything else is logged and hidden. */
export function errorResponse(err, req) {
  if (err instanceof HttpError) {
    const headers = err.status === 429 && err.extra.retryAfter ? { 'Retry-After': String(err.extra.retryAfter) } : {};
    return json(err.status, { error: err.code, ...err.extra }, headers);
  }
  console.error('[error]', req.method, req.url.pathname, err);
  return json(500, { error: 'server_error' });
}

/* ------------------------------------------------------------------ request bodies */
export function readBody(req, limit) {
  return req.body(limit);
}

/** Body of a Node request, at most `limit` bytes (413 as soon as it is known to be larger). */
export function readNodeBody(req, limit) {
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

/** Body of a Web (fetch) Request, at most `limit` bytes. Streams, so an oversized body is not buffered. */
export async function readWebBody(request, limit) {
  if (Number(request.headers.get('content-length') || 0) > limit) throw new HttpError(413, 'too_large');
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        reader.cancel().catch(() => {});
        throw new HttpError(413, 'too_large');
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'aborted');
  }
  return Buffer.concat(chunks);
}

export async function readJson(req, limit = 64 * 1024) {
  // Exactly application/json: other sites can only send it after a CORS preflight, which we never
  // allow. ("text/plain; application/json" would pass a substring check without one.)
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'unsupported_media_type');
  const buf = await readBody(req, limit);
  try {
    return JSON.parse(buf.toString('utf8') || '{}');
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
}

/**
 * Serve a file from `root`. Never escapes root. HTML/JS/CSS revalidate on every load;
 * media is cached for a day.
 */
export function serveFile(req, res, root, relPath, { cache } = {}) {
  const decoded = safeDecode(relPath);
  if (decoded == null) return false;
  const full = path.resolve(/* turbopackIgnore: true */ root, '.' + path.posix.normalize('/' + decoded));
  if (!full.startsWith(root + path.sep) && full !== root) return false;
  let stat;
  try { stat = fs.statSync(/* turbopackIgnore: true */ full); } catch { return false; }
  if (!stat.isFile()) return false;

  const type = mimeFor(full);
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const isCode = /text\/html|javascript|text\/css|json/.test(type);
  const cacheControl = cache || (isCode ? 'no-cache' : 'public, max-age=86400');
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl });
    res.end();
    return true;
  }

  // Code and SVG go out compressed: the vendored 3D engine is ~770 KB as is, ~200 KB gzipped.
  const encoding = compressible(type, stat.size) ? pickEncoding(req.headers['accept-encoding']) : null;
  if (encoding) {
    const body = compressedFile(full, stat, encoding);
    const zetag = `${etag.slice(0, -1)}-${encoding === 'br' ? 'br' : 'gz'}"`;
    const zheaders = { 'Content-Type': type, ETag: zetag, 'Cache-Control': cacheControl, 'Content-Encoding': encoding, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === zetag) {
      res.writeHead(304, { ETag: zetag, 'Cache-Control': cacheControl, Vary: 'Accept-Encoding' });
      res.end();
      return true;
    }
    res.writeHead(200, { ...zheaders, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }

  const headers = { 'Content-Type': type, ETag: etag, 'Cache-Control': cacheControl, 'Accept-Ranges': 'bytes' };
  if (compressible(type, stat.size)) headers.Vary = 'Accept-Encoding';
  const range = req.headers.range;
  if (range && /^bytes=\d*-\d*$/.test(range) && !isCode) {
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
    stream(fs.createReadStream(/* turbopackIgnore: true */ full, { start, end }), res);
    return true;
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') { res.end(); return true; }
  stream(fs.createReadStream(/* turbopackIgnore: true */ full), res);
  return true;
}

/* ------------------------------------------------------------------ compression */
const COMPRESSIBLE = /^(text\/|application\/(json|manifest\+json)|image\/svg\+xml)/;
function compressible(type, size) {
  return size >= 1024 && COMPRESSIBLE.test(type);
}

/** 'br' or 'gzip' when the client accepts it (q=0 means "not acceptable"), else null. */
function pickEncoding(header) {
  const accepted = new Map();
  for (const part of String(header || '').toLowerCase().split(',')) {
    const [name, ...params] = part.trim().split(';');
    if (!name) continue;
    const q = params.map((p) => /^\s*q=([0-9.]+)\s*$/.exec(p)).find(Boolean);
    accepted.set(name.trim(), q ? Number(q[1]) : 1);
  }
  if ((accepted.get('br') || 0) > 0) return 'br';
  if ((accepted.get('gzip') || 0) > 0) return 'gzip';
  return null;
}

/**
 * Compressed bytes of a static file, made once per file version (path + size + mtime) and kept in
 * memory. Static code is small and fixed, so the cache stays bounded by the public folder's size.
 */
const zcache = new Map();
function compressedFile(full, stat, encoding) {
  const key = `${encoding}:${full}`;
  const version = `${stat.size}-${stat.mtimeMs}`;
  const hit = zcache.get(key);
  if (hit && hit.version === version) return hit.body;
  const raw = fs.readFileSync(/* turbopackIgnore: true */ full);
  const body = encoding === 'br'
    ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
    : zlib.gzipSync(raw, { level: 9 });
  zcache.set(key, { version, body });
  return body;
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
