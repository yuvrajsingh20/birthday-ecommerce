/**
 * Unit tests for the SEO helpers and the analytics privacy rules.  node --test tests/unit/
 * Runs without a server. Sets its own environment before importing the server modules.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SEO_INDEXING = 'on';
process.env.SITE_URL = 'https://site.test';
process.env.GA4_MEASUREMENT_ID = 'G-TEST12345';
process.env.GA4_API_SECRET = 'secret';
process.env.DATA_DIR = (await import('node:os')).tmpdir() + '/bd-unit-' + process.pid;

const { cleanAttribution, purchasePayload, transactionId } = await import('../../server/analytics.js');
const seo = await import('../../server/site/seo.js');
const { parseContent, allPages } = await import('../../server/site/content.js');
const { fillTokens, renderBody } = await import('../../server/site/layout.js');
const { jsonForScript, esc } = await import('../../server/site/html.js');

test('cleanAttribution keeps only safe, known fields', () => {
  const out = cleanAttribution({
    cid: '123456789.1700000000', sid: '1700000000', landing: '/birthday-surprise-for-wife', type: 'search',
    source: 'google', medium: 'organic', campaign: 'diwali_2026', ref: 'www.google.com',
    name: 'Ananya', email: 'a@b.c', extra: 'x',
  });
  assert.deepEqual(Object.keys(out).sort(), ['campaign', 'cid', 'landing', 'medium', 'ref', 'sid', 'source', 'type']);
});

test('cleanAttribution rejects gift links, free text and bad ids', () => {
  assert.equal(cleanAttribution({ landing: '/g/AbCdEfGhJk' }), null);
  assert.equal(cleanAttribution({ landing: '/blog/x?name=Ananya' }), null);
  assert.equal(cleanAttribution({ source: 'Ananya <3 Rahul!' }), null);
  assert.equal(cleanAttribution({ cid: 'abc' }), null);
  assert.equal(cleanAttribution({ type: 'whatever' }), null);
  assert.equal(cleanAttribution('nope'), null);
});

test('purchase payload carries no personal data and a one-way transaction id', () => {
  const gift = {
    id: 'Xy7Kp2mQr9', lang: 'hi', payment: { provider: 'razorpay', amount: 19900, orderId: 'order_abc' },
    content: { recipient: 'Ananya Sharma', sender: 'Rahul', letter: 'Secret words', reasons: ['r1'] },
    contact: { phone: '9876543210', email: 'rahul@example.com' }, pin: { len: 4 },
    analytics: { cid: '1.2', sid: '3', landing: '/', type: 'search' },
  };
  const body = JSON.stringify(purchasePayload(gift));
  for (const secret of ['Ananya', 'Rahul', 'Secret words', '9876543210', 'rahul@example.com', 'Xy7Kp2mQr9', 'order_abc']) {
    assert.ok(!body.includes(secret), `payload leaks ${secret}`);
  }
  const p = purchasePayload(gift).events[0].params;
  assert.equal(p.value, 199);
  assert.equal(p.currency, 'INR');
  assert.equal(p.transaction_id, transactionId(gift));
  assert.match(p.transaction_id, /^bs_[0-9a-f]{20}$/);
  assert.equal(purchasePayload(gift).client_id, '1.2');
});

test('robots.txt keeps private paths out, names the search bots and points at the sitemap', () => {
  const r = seo.robotsTxt('https://site.test');
  for (const p of ['/api/', '/m/', '/u/', '/dev/']) assert.match(r, new RegExp(`Disallow: ${p}`));
  assert.doesNotMatch(r, /Disallow: \/g\//);
  for (const bot of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'GPTBot']) assert.match(r, new RegExp(`User-agent: ${bot}`));
  assert.match(r, /Sitemap: https:\/\/site\.test\/sitemap\.xml/);
});

test('sitemap lists only published, indexable pages with absolute URLs', () => {
  const entries = seo.sitemapEntries();
  const xml = seo.sitemapXml('https://site.test', entries);
  assert.match(xml, /<loc>https:\/\/site\.test\/<\/loc>/);
  assert.doesNotMatch(xml, /\/birthday<|\/demo<|\/g\/|\/api\//);
  for (const p of allPages()) if (p.status !== 'published' || p.indexable === false) assert.ok(!xml.includes(`${p.path}<`), `${p.path} should not be listed`);
  const big = Array.from({ length: 45001 }, (_, i) => ({ path: `/p${i}`, lastmod: '2026-12-04' }));
  const files = seo.sitemapFiles('https://site.test', big);
  assert.ok(files.index && files.parts.length === 2, 'splits into a sitemap index past 45,000 URLs');
});

test('robots meta follows SEO_INDEXING and page indexability', () => {
  assert.match(seo.robotsFor(true), /^index, follow/);
  assert.equal(seo.robotsFor(false), 'noindex, follow');
});

test('Organization data contains only configured facts', () => {
  const org = seo.organization('https://site.test');
  assert.equal(org.address, undefined);
  assert.equal(org.aggregateRating, undefined);
  assert.equal(org.foundingDate, undefined);
  assert.equal(org.url, 'https://site.test/');
});

test('content parser requires front matter and reports bad JSON', () => {
  assert.throws(() => parseContent('<p>no front matter</p>', 'x.html'), /front matter/);
  assert.throws(() => parseContent('<!-- { bad json } -->', 'x.html'), /not valid JSON/);
  const ok = parseContent('<!--\n{ "title": "T" }\n-->\n<p>Hi</p>', 'x.html');
  assert.equal(ok.front.title, 'T');
  assert.equal(ok.body, '<p>Hi</p>');
});

test('tokens are filled and escaped; unknown tokens stay visible', () => {
  assert.match(fillTokens('₹{{price}} for {{linkLife}}'), /^₹\d+ for \d+ (year|day)s?$/);
  assert.equal(fillTokens('{{nope}}'), '{{nope}}');
  assert.match(renderBody('<!--@nothing-->', {}), /unknown component/);
});

test('JSON-LD cannot break out of its script tag', () => {
  assert.ok(!jsonForScript({ a: '</script><script>alert(1)</script>' }).includes('</script>'));
  assert.equal(esc('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
});
