/**
 * Drafts never reach search engines or AI tools.  node --test tests/unit/seo-drafts.test.mjs
 *
 * A "status": "draft" article must not be in sitemapEntries(), articles() or llms.txt, and in
 * production getPage() must return null for it (it is not served at all). Outside production a
 * draft is served for review, but never as indexable.
 *
 * Hermetic and read-only for the repo: content/{pages,blog,legal} is copied into a temporary
 * project root together with a draft fixture, and the server modules use that root because
 * config.js takes process.cwd() as ROOT on serverless hosts (AWS_LAMBDA_FUNCTION_NAME set).
 * The temporary root has no .env, and every variable named in .env / .env.example is set to ''
 * (names only, never values), so no developer secret or service can leak into the test.
 * Real drafts in content/blog (pillar articles in progress) are copied as they are and checked too.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-drafts-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

for (const dir of ['pages', 'blog', 'legal']) {
  const src = path.join(REPO, 'content', dir);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(TMP, 'content', dir), { recursive: true });
}
const FIXTURE = 'zz-unit-test-draft-article';
const FIXTURE_PATH = `/blog/${FIXTURE}`;
fs.mkdirSync(path.join(TMP, 'content', 'blog'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'content', 'blog', `${FIXTURE}.html`), `<!--
${JSON.stringify({
  slug: FIXTURE,
  title: 'Unit test draft article',
  description: 'A draft used by tests/unit/seo-drafts.test.mjs. It must never be listed anywhere.',
  h1: 'Unit test draft article',
  published: '2099-01-01',
  status: 'draft',
}, null, 2)}
-->
<p>Draft body.</p>
`);

/** Names (never values) of the variables in .env and .env.example, plus the ones set below. */
function blankEnv() {
  const env = {};
  for (const file of ['.env', '.env.example']) {
    let text = '';
    try { text = fs.readFileSync(path.join(REPO, file), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=/gm)) env[m[1]] = '';
  }
  for (const n of ['VERCEL', 'VERCEL_ENV', 'VERCEL_URL', 'GA4_MEASUREMENT_ID', 'GA4_API_SECRET', 'META_PIXEL_ID', 'AI_TRAINING_CRAWLERS', 'BRAND_TAGLINE', 'CANONICAL_REDIRECT']) env[n] = '';
  return env;
}
const ENV = {
  ...blankEnv(),
  AWS_LAMBDA_FUNCTION_NAME: 'seo-drafts-unit-test',
  SEO_INDEXING: 'on',
  SITE_URL: 'https://site.test',
  DATA_DIR: path.join(TMP, 'data'),
};

/** Paths of every draft in the copied content (front matter read directly, not through the registry). */
function draftPaths() {
  const out = [];
  for (const [dir, isArticle] of [['blog', true], ['pages', false], ['legal', false]]) {
    const abs = path.join(TMP, 'content', dir);
    if (!fs.existsSync(abs)) continue;
    for (const name of fs.readdirSync(abs).filter((n) => n.endsWith('.html'))) {
      const m = /^\s*<!--\s*(\{[\s\S]*?\})\s*-->/.exec(fs.readFileSync(path.join(abs, name), 'utf8'));
      let front = null;
      try { front = m && JSON.parse(m[1]); } catch { /* malformed files are reported by content.js */ }
      if (front && front.status === 'draft') out.push(isArticle ? `/blog/${front.slug}` : front.path);
    }
  }
  return out;
}

/**
 * Loads the site modules in a child process with NODE_ENV=<mode> and reports what they expose.
 * A child per mode because config.isProd is fixed when config.js is first imported.
 */
function snapshot(mode) {
  const url = (p) => pathToFileURL(path.join(REPO, p)).href;
  const script = `
    const seo = await import(${JSON.stringify(url('server/site/seo.js'))});
    const content = await import(${JSON.stringify(url('server/site/content.js'))});
    await import(${JSON.stringify(url('server/policy-tokens.js'))});
    const layout = await import(${JSON.stringify(url('server/site/layout.js'))});
    const drafts = ${JSON.stringify(draftPaths())};
    const out = {
      isProd: (await import(${JSON.stringify(url('server/config.js'))})).config.isProd,
      sitemap: seo.sitemapEntries().map((e) => e.path),
      sitemapXml: seo.sitemapXml('https://site.test', seo.sitemapEntries()),
      articles: content.articles().map((p) => p.path),
      llms: seo.llmsTxt('https://site.test'),
      llmsFilled: seo.llmsTxt('https://site.test', (t) => layout.fillTokens(t, { html: false })),
      pages: Object.fromEntries(drafts.map((p) => {
        const page = content.getPage(p);
        return [p, page ? { status: page.status, indexable: seo.isIndexable(page), robots: seo.robotsFor(seo.isIndexable(page)) } : null];
      })),
      errors: content.contentErrors(),
    };
    process.stdout.write(JSON.stringify(out));
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: TMP,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...ENV, NODE_ENV: mode },
    encoding: 'utf8',
    timeout: 30000,
  });
  assert.equal(r.status, 0, `child (${mode}) failed: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

test('the fixture and any real drafts are found', () => {
  const drafts = draftPaths();
  assert.ok(drafts.includes(FIXTURE_PATH), 'fixture draft is present in the temporary content');
});

test('production: a draft is not in the sitemap, the blog index or llms.txt, and is not served', () => {
  const s = snapshot('production');
  assert.equal(s.isProd, true);
  const drafts = draftPaths();
  assert.ok(drafts.length >= 1);
  for (const p of drafts) {
    assert.ok(!s.sitemap.includes(p), `${p} must not be in sitemapEntries()`);
    assert.ok(!s.sitemapXml.includes(`${p}<`), `${p} must not be in sitemap.xml`);
    assert.ok(!s.articles.includes(p), `${p} must not be in articles()`);
    assert.ok(!s.llms.includes(`${p})`), `${p} must not be in llms.txt`);
    assert.equal(s.pages[p], null, `getPage(${p}) must be null in production`);
  }
  assert.ok(s.sitemap.includes('/'), 'the homepage is still listed (sanity check)');
  assert.doesNotMatch(s.llmsFilled, /\{\{\w+\}\}/, 'llms.txt (as served) has no unfilled {{tokens}}');
});

test('development: a draft is viewable for review but never indexable or listed', () => {
  const s = snapshot('development');
  assert.equal(s.isProd, false);
  for (const p of draftPaths()) {
    assert.ok(!s.sitemap.includes(p), `${p} must not be in sitemapEntries() outside production either`);
    assert.ok(!s.articles.includes(p), `${p} must not be in articles() outside production either`);
    assert.ok(!s.llms.includes(`${p})`), `${p} must not be in llms.txt outside production either`);
    const page = s.pages[p];
    if (page) {
      assert.equal(page.status, 'draft');
      assert.equal(page.indexable, false, `${p} must not be indexable`);
      assert.match(page.robots, /^noindex/);
    }
  }
  assert.ok(s.pages[FIXTURE_PATH], 'the fixture draft is served for review outside production');
});
