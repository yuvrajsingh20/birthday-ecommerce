/**
 * Next.js host (app/**\/route.js): Web Request -> dispatch() -> Web Response.
 * Static files never get here: Next / Vercel serve them from public/, and next.config.mjs adds
 * the security headers to every response.
 */
import { config } from './config.js';
import { clientIp, readWebBody } from './http.js';
import { dispatch, pageFallback } from './routes.js';

export async function handleWeb(request) {
  const url = new URL(request.url);
  const headers = Object.fromEntries(request.headers); // names come lowercased
  const forwardedProto = config.trustProxy && headers['x-forwarded-proto'] ? headers['x-forwarded-proto'].split(',')[0].trim() : '';
  const out = (await dispatch({
    method: request.method,
    url,
    headers,
    // No socket address here: without a trusted proxy (TRUST_PROXY, on by default on Vercel),
    // every client shares one rate-limit key.
    ip: clientIp({ remoteAddress: '', headers }),
    proto: forwardedProto || url.protocol.replace(':', ''),
    body: (limit) => readWebBody(request, limit),
  })) || pageFallback(url.pathname);
  const noBody = request.method === 'HEAD' || out.status === 204 || out.status === 304;
  return new Response(noBody || out.body == null ? null : out.body, { status: out.status, headers: out.headers });
}
