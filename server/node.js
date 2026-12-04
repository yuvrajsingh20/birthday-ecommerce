/**
 * Plain Node host (server/index.js): Node req/res <-> dispatch(), plus the static files and page
 * fallbacks that Next.js / Vercel provide from public/ on that host.
 */
import path from 'node:path';
import { config, ROOT } from './config.js';
import { clientIp, json, readNodeBody, securityHeaders, serveFile } from './http.js';
import { dispatch, pageFallback } from './routes.js';

const PUBLIC = path.join(ROOT, 'public');

function send(req, res, { status, headers, body }) {
  const bytes = body == null ? null : Buffer.isBuffer(body) ? body : Buffer.from(body);
  const out = { ...headers };
  if (bytes && status !== 204 && status !== 304) out['Content-Length'] = bytes.length;
  res.writeHead(status, out);
  res.end(req.method === 'HEAD' || status === 204 || status === 304 ? undefined : bytes);
}

export async function handleNode(req, res) {
  for (const [k, v] of Object.entries(securityHeaders())) res.setHeader(k, v);
  let url;
  try {
    url = new URL(req.url, 'http://local');
  } catch {
    // e.g. "GET //[ HTTP/1.1": left unhandled, this rejection used to crash the process.
    send(req, res, json(400, { error: 'bad_request' }));
    return;
  }
  const forwardedProto = config.trustProxy && req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : '';
  const out = await dispatch({
    method: req.method,
    url,
    headers: req.headers,
    ip: clientIp({ remoteAddress: req.socket.remoteAddress, headers: req.headers }),
    proto: forwardedProto || (req.socket.encrypted ? 'https' : 'http'),
    body: (limit) => readNodeBody(req, limit),
  });
  if (out) {
    send(req, res, out);
    return;
  }
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  if (method !== 'GET') return send(req, res, json(405, { error: 'method_not_allowed' }));
  if (config.isProd && url.pathname.startsWith('/dev/')) return send(req, res, json(404, { error: 'not_found' }));
  const rel = url.pathname === '/' || url.pathname === '/birthday' || url.pathname === '/birthday/' ? '/index.html' : url.pathname;
  if (serveFile(req, res, PUBLIC, rel)) return;
  send(req, res, pageFallback(url.pathname));
}
