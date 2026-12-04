/**
 * Entry point:  node server/index.js   (or npm start)
 */
import http from 'node:http';
import { config } from './config.js';
import { securityHeaders } from './http.js';
import { handle } from './routes.js';
import { runMaintenance } from './orders.js';
import { provider } from './payments.js';
import { complianceWarnings } from './business.js';
// Business/policy {{tokens}} for the content pages (registered before the first request).
import './policy-tokens.js';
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
  // Razorpay go-live blockers (also: npm run admin -- check).
  if (config.isProd) for (const w of complianceWarnings()) console.warn(`[compliance] ${w}`);
  if (supabaseEnabled) {
    console.log(`[server] Supabase Storage on → bucket "${config.supabase.bucket}"`);
    ensureBucket().catch((err) => console.error('[supabase] bucket setup failed:', err.message || err));
  } else if (config.supabase.secretKey && !config.supabase.url) {
    console.warn('[server] SUPABASE_SECRET_KEY set but SUPABASE_URL is empty — photos stay on local disk.');
  }
});

// Housekeeping: stale uploads, abandoned unpaid gifts, paid-but-unconfirmed orders, expired gifts.
// On Vercel, use GET /api/cron/cleanup (vercel.json) instead of process timers.
if (!config.onVercel) {
  const runCleanup = () => runMaintenance()
    .then((c) => { const n = Object.values(c).reduce((a, b) => a + b, 0); if (n) console.log('[maintenance]', JSON.stringify(c)); })
    .catch((err) => console.error('[maintenance]', err));
  setTimeout(runCleanup, 10_000).unref();
  setInterval(runCleanup, 6 * 3600 * 1000).unref();
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(`[server] ${sig}, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
