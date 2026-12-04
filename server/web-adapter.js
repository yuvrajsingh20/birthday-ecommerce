/**
 * Bridge Web Fetch API Request/Response (Next.js / Vercel) to the Node-style
 * IncomingMessage / ServerResponse that server/routes.js expects.
 */
import { Readable, Writable } from 'node:stream';
import { handle } from './routes.js';
import { securityHeaders } from './http.js';

/**
 * Run the existing Node router against a Web Request and return a Web Response.
 */
export async function handleWeb(request) {
  const { req, res, done } = createShim(request);
  securityHeaders(res);
  try {
    await handle(req, res);
    // Handlers that never call end() (shouldn't happen) — still settle.
    // If headers were already sent (e.g. serveFile started a pipeline), do NOT
    // call end() early: that truncates the body to empty and is what made small
    // binary assets look like 200 OK with 0 bytes through this adapter.
    if (!res.writableEnded && !res.destroyed && !res.headersSent) {
      res.writeHead(res.statusCode || 200);
      res.end();
    }
  } catch (err) {
    console.error('[web-adapter]', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'server_error' }));
    } else if (!res.writableEnded) {
      try { res.destroy(); } catch { /* ignore */ }
    }
  }
  return done;
}

function createShim(request) {
  const url = new URL(request.url);
  const pathWithQuery = `${url.pathname}${url.search}`;

  const headers = Object.create(null);
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  // Next / the edge already compress responses. If we also gzip here the body
  // is double-encoded and browsers show mojibake after one decompress.
  delete headers['accept-encoding'];

  const req = new Readable({
    read() {},
  });
  req.method = request.method;
  req.url = pathWithQuery;
  req.headers = headers;
  req.socket = {
    remoteAddress: String(headers['x-forwarded-for'] || '').split(',')[0].trim() || '127.0.0.1',
    encrypted: url.protocol === 'https:',
  };

  queueMicrotask(async () => {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD' && request.body) {
        const buf = Buffer.from(await request.arrayBuffer());
        if (buf.length) req.push(buf);
      }
    } catch (err) {
      req.destroy(err);
      return;
    }
    req.push(null);
  });

  let statusCode = 200;
  const outHeaders = Object.create(null);
  const chunks = [];
  let settled = false;
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });

  const settle = () => {
    if (settled) return;
    settled = true;
    const body = Buffer.concat(chunks.map((c) => (Buffer.isBuffer(c) ? c : Buffer.from(c))));
    const h = new Headers();
    for (const [k, v] of Object.entries(outHeaders)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) v.forEach((item) => h.append(k, String(item)));
      else h.set(k, String(v));
    }
    // Fetch forbids a body on null-body statuses (204/304/…) and on HEAD.
    // An empty Buffer still counts as a body and throws, which left `done`
    // unresolved and hung the serverless invocation until maxDuration.
    const nullBody = request.method === 'HEAD' || statusCode === 101 || statusCode === 204 || statusCode === 205 || statusCode === 304;
    try {
      resolveDone(new Response(nullBody ? null : body, { status: statusCode, headers: h }));
    } catch (err) {
      console.error('[web-adapter] Response build failed', statusCode, err);
      resolveDone(new Response(JSON.stringify({ error: 'server_error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }));
    }
  };

  const res = new Writable({
    write(chunk, enc, cb) {
      if (chunk != null && chunk !== '') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc || 'utf8'));
      }
      cb();
    },
    final(cb) {
      settle();
      cb();
    },
    destroy(err, cb) {
      if (!settled) {
        if (statusCode < 400) statusCode = 500;
        settle();
      }
      cb(err);
    },
  });

  res.statusCode = 200;
  res.headersSent = false;

  res.setHeader = (name, value) => {
    outHeaders[String(name).toLowerCase()] = value;
  };
  res.getHeader = (name) => outHeaders[String(name).toLowerCase()];
  res.removeHeader = (name) => { delete outHeaders[String(name).toLowerCase()]; };
  res.writeHead = (code, maybeHeaders, maybeMore) => {
    statusCode = code;
    res.statusCode = code;
    res.headersSent = true;
    const hdrs = typeof maybeHeaders === 'object' && maybeHeaders !== null && !Array.isArray(maybeHeaders)
      ? maybeHeaders
      : (typeof maybeMore === 'object' && maybeMore !== null ? maybeMore : null);
    if (hdrs) {
      for (const [k, v] of Object.entries(hdrs)) outHeaders[String(k).toLowerCase()] = v;
    }
    return res;
  };

  const origEnd = res.end.bind(res);
  res.end = (chunk, encoding, cb) => {
    res.headersSent = true;
    return origEnd(chunk, encoding, cb);
  };

  return { req, res, done };
}
