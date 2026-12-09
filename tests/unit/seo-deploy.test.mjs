/**
 * Deployment-level SEO guards: canonical origin warnings, preview deployments kept out of the
 * index, the Next.js redirects/headers that protect app shells served from public/, and the brand
 * facts that structured data and llms.txt repeat.  node --test tests/unit/
 *
 * Config is read once per process, so environment variants run in child processes. Every name
 * found in .env / .env.example is passed as '' (config.js only fills unset names), so a
 * developer's .env can never leak keys or change the outcome.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIG_URL = pathToFileURL(path.join(ROOT, 'server/config.js')).href;

/** One empty working directory (no .env in it) shared by the child processes, removed afterwards. */
let scratch = null;
function tmpCwd() {
  if (!scratch) scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-deploy-'));
  return scratch;
}
after(() => { if (scratch) fs.rmSync(scratch, { recursive: true, force: true }); });

function blankEnv() {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME };
  for (const file of ['.env', '.env.example']) {
    let text = '';
    try { text = fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=/gm)) env[m[1]] = '';
  }
  return env;
}

/** Import server/config.js in a fresh process; returns { config, stderr }. */
function configWith(vars) {
  const cwd = tmpCwd();
  const script = `const { config } = await import(${JSON.stringify(CONFIG_URL)}); console.log(JSON.stringify({ indexing: config.indexing, siteUrl: config.siteUrl, brandName: config.brandName, brandTagline: config.brandTagline, legacyHosts: config.legacyHosts }));`;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd, env: { ...blankEnv(), ...vars }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out.trim().split('\n').pop());
}

function stderrOf(vars) {
  const cwd = tmpCwd();
  const script = `await import(${JSON.stringify(CONFIG_URL)});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd, env: { ...blankEnv(), ...vars }, encoding: 'utf8' });
  return r.stderr;
}

test('indexing: on in production, off on Vercel preview deployments unless SEO_INDEXING says otherwise', () => {
  assert.equal(configWith({ NODE_ENV: 'production' }).indexing, true);
  assert.equal(configWith({ NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'production' }).indexing, true);
  assert.equal(configWith({ NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'preview' }).indexing, false);
  assert.equal(configWith({ NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'development' }).indexing, false);
  assert.equal(configWith({ NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'preview', SEO_INDEXING: 'on' }).indexing, true);
  assert.equal(configWith({ NODE_ENV: 'development' }).indexing, false);
});

test('brand defaults: Wishora with its tagline; BRAND_TAGLINE=off hides it', () => {
  const c = configWith({ NODE_ENV: 'production' });
  assert.equal(c.brandName, 'Wishora');
  assert.equal(c.brandTagline, 'Digital Surprises, Wrapped With Love.');
  assert.equal(configWith({ NODE_ENV: 'production', BRAND_TAGLINE: 'off' }).brandTagline, '');
});

test('a *.vercel.app, former-host or non-https SITE_URL is reported at start-up in production', () => {
  assert.match(stderrOf({ NODE_ENV: 'production', SITE_URL: 'https://birthday-ecommerce.vercel.app' }), /\[site\] SITE_URL "https:\/\/birthday-ecommerce\.vercel\.app" is a \*\.vercel\.app host/);
  assert.match(stderrOf({ NODE_ENV: 'production', SITE_URL: 'https://mylifafa.co' }), /\[site\] SITE_URL "https:\/\/mylifafa\.co" is a former production host/);
  assert.match(stderrOf({ NODE_ENV: 'production', SITE_URL: 'http://www.wishora.store' }), /is not https/);
  assert.doesNotMatch(stderrOf({ NODE_ENV: 'production', SITE_URL: 'https://www.wishora.store' }), /\[site\]/);
  assert.doesNotMatch(stderrOf({ NODE_ENV: 'development', SITE_URL: 'https://birthday-ecommerce.vercel.app' }), /\[site\]/);
});

test('next.config.mjs redirects the public/ app shells and keeps dev/invoice pages out of the index', async () => {
  const { default: nextConfig } = await import(pathToFileURL(path.join(ROOT, 'next.config.mjs')).href);
  const redirects = await nextConfig.redirects();
  const to = Object.fromEntries(redirects.map((r) => [r.source, r]));
  assert.equal(to['/birthday.html'].destination, '/birthday');
  assert.equal(to['/demo.html'].destination, '/demo');
  assert.equal(to['/gift.html'].destination, '/');
  for (const r of redirects) assert.equal(r.permanent, true, `${r.source} should be permanent`);
  assert.ok(!to['/invoice.html'], '/invoice.html is linked from the builder and must keep working');
  const headers = await nextConfig.headers();
  for (const source of ['/dev/:path*', '/invoice.html', '/thank-you']) {
    const h = headers.find((x) => x.source === source);
    assert.ok(h, `${source} has headers`);
    assert.match(h.headers.find((x) => x.key === 'X-Robots-Tag').value, /noindex/);
  }
});

test('canonical origin: https://www.wishora.store on Vercel production unless SITE_URL names another https domain; previews use their own host', () => {
  const prod = { NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'production' };
  const CANON = 'https://www.wishora.store';
  assert.equal(configWith({ ...prod, SITE_URL: 'https://birthday-ecommerce.vercel.app' }).siteUrl, CANON);
  assert.equal(configWith({ ...prod, BASE_URL: 'https://birthday-ecommerce.vercel.app' }).siteUrl, CANON);
  assert.equal(configWith(prod).siteUrl, CANON);
  // A stale project setting that still names a former production host can never become canonical.
  assert.equal(configWith({ ...prod, SITE_URL: 'https://mylifafa.co' }).siteUrl, CANON);
  assert.equal(configWith({ ...prod, SITE_URL: 'https://www.mylifafa.co/' }).siteUrl, CANON);
  assert.equal(configWith({ ...prod, SITE_URL: 'https://www.wishora.store/' }).siteUrl, CANON);
  assert.equal(configWith({ ...prod, SITE_URL: 'https://wishora.store' }).siteUrl, 'https://wishora.store', 'a bare domain set explicitly wins');
  assert.equal(configWith({ ...prod, SITE_URL: 'wishora.store' }).siteUrl, CANON, 'a value without a scheme is not usable');
  for (const VERCEL_ENV of ['preview', 'development']) {
    assert.equal(configWith({ ...prod, VERCEL_ENV, SITE_URL: 'https://www.wishora.store' }).siteUrl, '', `a ${VERCEL_ENV} deployment uses its own host`);
  }
  // Off Vercel (local runs, tests, another host) SITE_URL is used as given.
  assert.equal(configWith({ NODE_ENV: 'production', SITE_URL: 'https://example.test' }).siteUrl, 'https://example.test');
  assert.equal(configWith({ NODE_ENV: 'development', SITE_URL: 'https://birthday-ecommerce.vercel.app' }).siteUrl, 'https://birthday-ecommerce.vercel.app');
  assert.match(stderrOf({ ...prod, SITE_URL: 'https://birthday-ecommerce.vercel.app' }), /\[site\] SITE_URL\/BASE_URL "https:\/\/birthday-ecommerce\.vercel\.app" is a \*\.vercel\.app host: using https:\/\/www\.wishora\.store/);
  assert.match(stderrOf({ ...prod, SITE_URL: 'https://mylifafa.co' }), /\[site\] SITE_URL\/BASE_URL "https:\/\/mylifafa\.co" is a former production host: using https:\/\/www\.wishora\.store/);
  assert.doesNotMatch(stderrOf({ ...prod, SITE_URL: 'https://www.wishora.store' }), /\[site\]/);
  assert.deepEqual(configWith(prod).legacyHosts, ['birthday-ecommerce.vercel.app', 'mylifafa.co', 'www.mylifafa.co']);
  assert.deepEqual(configWith({ ...prod, LEGACY_HOSTS: 'off' }).legacyHosts, []);
  assert.deepEqual(configWith({ ...prod, LEGACY_HOSTS: 'old.example' }).legacyHosts, ['old.example']);
});

test('former production hosts 301 public pages to the canonical origin; API, gift, media, builder, demo and assets stay', () => {
  const cases = [
    ['birthday-ecommerce.vercel.app', '/', 'https://www.wishora.store/'],
    ['birthday-ecommerce.vercel.app', '/about?utm_source=x', 'https://www.wishora.store/about?utm_source=x'],
    ['birthday-ecommerce.vercel.app', '/birthday-surprise-for-wife', 'https://www.wishora.store/birthday-surprise-for-wife'],
    ['birthday-ecommerce.vercel.app', '/blog/midnight-birthday-surprise-ideas', 'https://www.wishora.store/blog/midnight-birthday-surprise-ideas'],
    ['birthday-ecommerce.vercel.app', '/sitemap.xml', 'https://www.wishora.store/sitemap.xml'],
    ['birthday-ecommerce.vercel.app', '/robots.txt', 'https://www.wishora.store/robots.txt'],
    ['birthday-ecommerce.vercel.app', '/llms.txt', 'https://www.wishora.store/llms.txt'],
    ['Birthday-Ecommerce.Vercel.App', '/pricing', 'https://www.wishora.store/pricing'],
    ['mylifafa.co', '/', 'https://www.wishora.store/'],
    ['mylifafa.co', '/about?utm_source=x', 'https://www.wishora.store/about?utm_source=x'],
    ['www.mylifafa.co', '/pricing', 'https://www.wishora.store/pricing'],
    ['www.mylifafa.co', '/sitemap.xml', 'https://www.wishora.store/sitemap.xml'],
    ['birthday-ecommerce.vercel.app', '/birthday', null],
    ['birthday-ecommerce.vercel.app', '/birthday/', null],
    ['birthday-ecommerce.vercel.app', '/thank-you', null],
    ['birthday-ecommerce.vercel.app', '/demo', null],
    ['birthday-ecommerce.vercel.app', '/api/razorpay/webhook', null],
    ['birthday-ecommerce.vercel.app', '/api/cron/cleanup', null],
    ['birthday-ecommerce.vercel.app', '/g/abc123', null],
    ['birthday-ecommerce.vercel.app', '/m/abc123/photo-1.jpg', null],
    ['birthday-ecommerce.vercel.app', '/css/site.css', null],
    ['mylifafa.co', '/g/abc123', null],
    ['mylifafa.co', '/api/razorpay/webhook', null],
    ['mylifafa.co', '/birthday', null],
    ['mylifafa.co', '/css/site.css', null],
    ['www.wishora.store', '/about', null],
    ['wishora.store', '/about', null],
    ['birthday-ecommerce-git-feature-team.vercel.app', '/about', null],
  ];
  const SITE = pathToFileURL(path.join(ROOT, 'server/site/index.js')).href;
  const script = `const { legacyHostRedirect } = await import(${JSON.stringify(SITE)});
    const out = [];
    for (const [host, p] of ${JSON.stringify(cases.map(([h, p]) => [h, p]))}) {
      let status = 0, location = null;
      const req = { method: 'GET', url: p, headers: { host: 'fn.internal', 'x-forwarded-host': host, 'x-forwarded-proto': 'https' }, socket: {} };
      const res = { writeHead(s, h) { status = s; location = h.Location; }, end() {} };
      out.push(legacyHostRedirect(req, res, new URL(p, 'http://local')) ? [status, location] : null);
    }
    console.log(JSON.stringify(out));`;
  const cwd = tmpCwd();
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd, env: { ...blankEnv(), NODE_ENV: 'production', SITE_URL: 'https://www.wishora.store', TRUST_PROXY: '1' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  const got = JSON.parse(out.trim().split('\n').pop());
  cases.forEach(([host, p, want], i) => assert.deepEqual(got[i], want ? [301, want] : null, `${host}${p}`));
});

/** Call one redirect helper of server/site/index.js in a fresh process; returns "status location" or null. */
function redirectOf(vars, fn, host, p) {
  const SITE = pathToFileURL(path.join(ROOT, 'server/site/index.js')).href;
  const script = `const m = await import(${JSON.stringify(SITE)});
    let out = null;
    const req = { method: 'GET', url: ${JSON.stringify(p)}, headers: { host: 'fn.internal', 'x-forwarded-host': ${JSON.stringify(host)}, 'x-forwarded-proto': 'https' }, socket: {} };
    const res = { writeHead(s, h) { out = s + ' ' + h.Location; }, end() {} };
    m[${JSON.stringify(fn)}](req, res, new URL(${JSON.stringify(p)}, 'http://local'));
    console.log(JSON.stringify(out));`;
  const r = execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, env: { ...blankEnv(), ...vars }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(r.trim().split('\n').pop());
}

test('a malformed SITE_URL never breaks old-host pages; CANONICAL_REDIRECT ignores the built-in default', () => {
  assert.equal(redirectOf({ NODE_ENV: 'production', SITE_URL: 'wishora.store', TRUST_PROXY: '1' }, 'legacyHostRedirect', 'mylifafa.co', '/about'), null);
  assert.equal(redirectOf({ NODE_ENV: 'production', SITE_URL: 'wishora.store', TRUST_PROXY: '1', CANONICAL_REDIRECT: 'on' }, 'canonicalRedirect', 'wishora.store', '/about'), null);
  const vercelProd = { NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'production', CANONICAL_REDIRECT: 'on' };
  assert.equal(redirectOf(vercelProd, 'canonicalRedirect', 'wishora.store', '/about'), null, 'no apex -> www loop while SITE_URL is unset');
  assert.equal(redirectOf({ ...vercelProd, SITE_URL: 'https://www.wishora.store' }, 'canonicalRedirect', 'wishora.store', '/about'), '301 https://www.wishora.store/about');
  assert.equal(redirectOf({ ...vercelProd, SITE_URL: 'https://www.wishora.store' }, 'canonicalRedirect', 'www.wishora.store', '/about'), null);
  assert.equal(redirectOf({ ...vercelProd, SITE_URL: 'https://www.wishora.store' }, 'legacyHostRedirect', 'mylifafa.co', '/about'), '301 https://www.wishora.store/about');
});
