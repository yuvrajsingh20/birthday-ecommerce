/**
 * Entry point:  node server/index.js   (or npm start)
 */
import http from 'node:http';
import { config } from './config.js';
import { securityHeaders } from './http.js';
import { handle } from './routes.js';
import { cleanup } from './store.js';
import { provider } from './payments.js';
import { supabaseEnabled, ensureBucket } from './supabase.js';
import { contentErrors, allPages } from './site/content.js';

const server = http.createServer((req, res) => {
  securityHeaders(res);
  // An unhandled rejection would take the whole server down, so never leave one behind.
  handle(req, res).catch((err) => {
    console.error('[error]', req.method, err);
    if (!res.headersSent) { res.writeHead(500); res.end(); } else res.destroy();
  });
});
server.requestTimeout = 120_000;
server.headersTimeout = 30_000;

server.listen(config.port, config.host, () => {
  console.log(`[server] listening on http://localhost:${config.port}  (payments: ${provider()})`);
  if (provider() === 'demo') console.log('[server] DEMO payments are on: gifts activate without charging. Set RAZORPAY_KEY_ID/SECRET for real payments.');
  if (provider() === 'none') console.warn('[server] No payment provider configured: gift creation is disabled.');
  const pages = allPages().length;
  const problems = contentErrors().length;
  console.log(`[site] ${pages} content page(s)${problems ? `, ${problems} with errors (see [content] lines above)` : ''}; search indexing ${config.indexing ? 'on' : 'off (SEO_INDEXING)'}`);
  if (config.isProd && !config.siteUrl) console.warn('[site] SITE_URL (or BASE_URL) is not set: canonical tags and the sitemap use whatever host the request came in on. Set it to the live origin.');
  if (config.isProd && !config.indexing) console.warn('[site] SEO_INDEXING is off in production: every page says noindex.');
  if (supabaseEnabled) {
    console.log(`[server] Supabase Storage on → bucket "${config.supabase.bucket}"`);
    ensureBucket().catch((err) => console.error('[supabase] bucket setup failed:', err.message || err));
  } else if (config.supabase.secretKey && !config.supabase.url) {
    console.warn('[server] SUPABASE_SECRET_KEY set but SUPABASE_URL is empty — photos stay on local disk.');
  }
});

const runCleanup = () => cleanup().then((n) => n && console.log(`[cleanup] removed ${n} stale item(s)`)).catch((err) => console.error('[cleanup]', err));
setTimeout(runCleanup, 10_000).unref();
setInterval(runCleanup, 6 * 3600 * 1000).unref();

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(`[server] ${sig}, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
