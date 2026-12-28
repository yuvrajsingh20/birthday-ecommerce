/**
 * Public business and policy pages (what Razorpay's website review checks) and customer support
 * (scenario 14): every page public and linked from every footer, business details shown from
 * configuration (or a visible placeholder, never an invented value), pricing consistent with
 * checkout, and private areas kept out of search engines.
 * node --test tests/compliance/pages.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, KEYS } from './helpers/app.mjs';

const T = { timeout: 60_000 };

const PAGES = Object.freeze([
  '/about',
  '/contact',
  '/pricing',
  '/terms-and-conditions',
  '/privacy-policy',
  '/shipping-and-delivery-policy',
]);

/** Fake but valid owner details (example.test is a reserved domain). */
const BUSINESS = Object.freeze({
  BUSINESS_LEGAL_NAME: 'Example Gifts Private Limited',
  BUSINESS_ADDRESS: '12 Test Street, Pune 411001, Maharashtra, India',
  BUSINESS_EMAIL: 'support@example.test',
  BUSINESS_PHONE: '+91 98765 43210',
  BUSINESS_SUPPORT_HOURS: 'Mon-Sat, 10:00-18:00 IST',
  BUSINESS_COUNTRY: 'India',
  BUSINESS_JURISDICTION_CITY: 'Pune',
  GRIEVANCE_OFFICER_NAME: 'Test Grievance Officer',
  HOSTING_PROVIDER: 'Example Host',
  DATA_STORAGE_LOCATIONS: 'India and Australia',
});

let bare; // nothing configured (development)
let live; // configured, production, search indexing on
let mock;
let priced; // a different price and policy settings, Razorpay mode

before(async () => {
  bare = await startApp({ env: { NODE_ENV: 'development' } });
  live = await startApp({ env: { ...BUSINESS, NODE_ENV: 'production', BASE_URL: 'https://example.test', SITE_URL: 'https://example.test' } });
  mock = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  priced = await startApp({ mock, env: { ...BUSINESS, NODE_ENV: 'development', PRICE_INR: '249', CANCELLATION_WINDOW_HOURS: '48', LINK_EXPIRY_DAYS: '60' } });
});

after(async () => {
  for (const app of [bare, live, priced]) if (app) await app.close();
  if (mock) await mock.close();
});

const footerLinks = (html) => PAGES.filter((p) => html.includes(`href="${p}"`));

test('all six business and policy pages are public: 200 HTML without any login, an h1, no unfilled {{tokens}}, no stub text', T, async () => {
  for (const app of [bare, live]) {
    for (const p of PAGES) {
      const r = await app.get(p);
      assert.equal(r.status, 200, `${p} -> ${r.status}`);
      assert.match(r.headers.get('content-type') || '', /text\/html/, p);
      assert.match(r.text, /<h1[\s>]/, `${p} has an h1`);
      assert.ok(!/\{\{\w+\}\}/.test(r.text), `${p} has an unfilled token: ${(r.text.match(/\{\{\w+\}\}/) || [])[0]}`);
      assert.ok(!/being written|lorem ipsum/i.test(r.text), `${p} still has stub text`);
    }
  }
});

test('every public page (home and all six) links to all six business and policy pages', T, async () => {
  for (const p of ['/', ...PAGES]) {
    const r = await live.get(p);
    assert.equal(r.status, 200, `${p} -> ${r.status}`);
    assert.deepEqual(footerLinks(r.text), [...PAGES], `${p} footer is missing: ${PAGES.filter((x) => !footerLinks(r.text).includes(x)).join(', ')}`);
  }
});

test('the home page is served in its own layout with its own styles (home.js, home.css)', T, async () => {
  const { text } = await live.get('/');
  assert.match(text, /<style>[^<]*\.tile\b/, 'home.css is in the page');
  assert.match(text, /<a class="tile /, 'home.js drew it');
});

test('every link on the home page and the six pages opens straight away and finds the part it names; "How it works" is in every menu and footer', T, async () => {
  const seen = new Map();
  const get = async (p) => {
    if (!seen.has(p)) { const r = await fetch(`${live.base}${p}`, { redirect: 'manual' }); seen.set(p, { status: r.status, text: await r.text() }); }
    return seen.get(p);
  };
  for (const p of ['/', ...PAGES]) {
    const { text } = await get(p);
    for (const place of ['nav', 'footer']) assert.match(new RegExp(`<${place}[ >][\\s\\S]*?</${place}>`).exec(text)[0], />How it works</, `${p}: the ${place}`);
    for (const [, href] of text.matchAll(/<a\b[^>]*\shref="([/#][^"]*)"/g)) {
      const [to, id] = href.split('#');
      const target = await get(to || p);
      assert.equal(target.status, 200, `${p} links to ${href}`);
      if (id) assert.ok(target.text.includes(` id="${id}"`), `${p} links to ${href}`);
    }
  }
});

test('a seasonal page that is switched off leads home and keeps the coupon, because sold gifts and the makers link to it', T, async () => {
  const sitemap = (await live.get('/sitemap.xml')).text;
  for (const p of ['/christmas', '/yearly-recaps']) {
    const r = await fetch(`${live.base}${p}?coupon=X`, { redirect: 'manual' });
    if (sitemap.includes(`${p}<`)) assert.equal(r.status, 200, p);
    else assert.deepEqual([r.status, r.headers.get('location')], [302, '/?coupon=X'], p);
  }
});

test('without owner details the pages show a visible placeholder, never an invented name, email or phone', T, async () => {
  const contact = await bare.get('/contact');
  assert.match(contact.text, /\[To be added by the business owner: /);
  assert.ok(!/mailto:[^"\[]+@/.test(contact.text), 'no real-looking mailto address is invented');
  assert.ok(!/tel:\+?\d{6,}/.test(contact.text), 'no phone number is invented');
  for (const p of PAGES) {
    const r = await bare.get(p);
    assert.ok(!/Example Gifts|support@example\.test/.test(r.text), `${p} must not contain test values`);
  }
});

test('S14 customer support: /contact shows working email and phone links, the address, support hours and the grievance officer from configuration', T, async () => {
  const r = await live.get('/contact');
  assert.equal(r.status, 200);
  assert.ok(r.text.includes('href="mailto:support@example.test"'), 'mailto link to the configured support email');
  assert.ok(r.text.includes('href="tel:+919876543210"'), 'tel link with digits only');
  assert.ok(r.text.includes('Example Gifts Private Limited'), 'legal name');
  assert.ok(r.text.includes('12 Test Street, Pune 411001'), 'address');
  assert.ok(r.text.includes('Mon-Sat, 10:00-18:00 IST'), 'support hours');
  assert.ok(r.text.includes('Test Grievance Officer'), 'grievance officer');
  assert.ok(!/\[To be added by the business owner: (support email|support phone|business address|legal name)/.test(r.text), 'no placeholder left for configured values');
});

test('S14 support is reachable from the purchase flow: /api/config gives checkout the support contact and every policy link', T, async () => {
  const r = await live.get('/api/config');
  assert.equal(r.status, 200);
  const b = r.body.business;
  assert.equal(b.email, 'support@example.test');
  assert.equal(b.phone, '+91 98765 43210');
  assert.equal(b.legalName, 'Example Gifts Private Limited');
  assert.deepEqual(Object.values(b.policies).sort(), [...PAGES].sort());
});

test('pricing is consistent: the pricing page, /api/config and the Razorpay order all use PRICE_INR', T, async () => {
  const page = await priced.get('/pricing');
  assert.equal(page.status, 200);
  assert.ok(page.text.includes('₹249'), 'pricing page shows the configured price');
  assert.ok(!page.text.includes('₹199'), 'no stale default price on the pricing page');
  const cfg = await priced.get('/api/config');
  assert.equal(cfg.body.price.amount, 249);
  const gift = await priced.createGift();
  assert.equal(gift.amount, 24900, 'the Razorpay order is for the same price');
  const order = mock.orders.get(gift.orderId);
  assert.equal(order.amount, 24900);
});

test('the policies follow configuration: cancellation window and link validity are not hard-coded', T, async () => {
  const terms = await priced.get('/terms-and-conditions');
  assert.equal(terms.status, 200);
  assert.ok(/48(\s|&nbsp;)hours?/.test(terms.text), 'terms refunds section uses CANCELLATION_WINDOW_HOURS');
  assert.ok(!/24(\s|&nbsp;)hours? of payment/.test(terms.text), 'no stale 24-hour window');
  for (const p of ['/pricing', '/terms-and-conditions', '/shipping-and-delivery-policy']) {
    const r = await priced.get(p);
    assert.equal(r.status, 200, p);
    assert.ok(/60(\s|&nbsp;|-)days?/.test(r.text), `${p} uses LINK_EXPIRY_DAYS`);
  }
});

test('every page states today\'s offer: 8 photos, open for 1 year and then deleted, the preview before the PIN, no old price', T, async () => {
  const text = async (p) => (await live.get(p)).text.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const p of ['/', '/about', '/pricing', '/terms-and-conditions', '/privacy-policy', '/llms.txt']) {
    const page = await text(p);
    assert.match(page, /1 year/, `${p} says how long the link stays open`);
    assert.match(page, /up to 8 photos/i, `${p} says how many photos`);
    // (The privacy policy also says that Meta's click cookie lasts up to 90 days: that is not the link.)
    const old = page.match(/.{0,40}((open|valid|works?|link|for) (for )?90[ -]days?|\b(5|five) photos|never expires?).{0,20}/i);
    assert.equal(old && old[0], null, `${p} still states an old limit`);
    assert.ok(!/PIN,? (and )?watch the (full|whole) (preview|film)/i.test(page), `${p} puts the PIN before the preview`);
    assert.ok(!/<s>|<del>|₹\s?(379|499)/.test((await live.get(p)).text), `${p} shows a crossed-out price`);
  }
  assert.match(await text('/pricing'), /After 1 year the link closes\..{0,120}photos in it are deleted/);
  assert.match(await text('/terms-and-conditions'), /stays open for 1 year \(365 days\) from the moment your payment is confirmed/);
});

test('tax is stated truthfully: no GST line without a GSTIN; with one, the price is shown as GST-inclusive', T, async () => {
  const plain = await live.get('/pricing');
  assert.ok(/No GST is added/.test(plain.text), 'pricing says no GST is added');
  const gst = await startApp({ env: { ...BUSINESS, NODE_ENV: 'development', BUSINESS_GSTIN: '27AAAAA0000A1Z5', BUSINESS_STATE: 'Maharashtra' } });
  try {
    const r = await gst.get('/pricing');
    assert.ok(/includes GST at 18%/.test(r.text), 'pricing says GST is included');
    assert.ok(r.text.includes('27AAAAA0000A1Z5'));
  } finally {
    await gst.close();
  }
});

test('search engines: policy pages are indexable and in the sitemap; the API, photos, uploads, gift links and invoices are not', T, async () => {
  const robots = await live.get('/robots.txt');
  assert.equal(robots.status, 200);
  for (const p of ['/api/', '/m/', '/u/']) assert.ok(robots.text.includes(`Disallow: ${p}`), `robots.txt disallows ${p}`);
  for (const p of PAGES) assert.ok(!robots.text.includes(`Disallow: ${p}\n`), `robots.txt must not block ${p}`);
  const sitemap = await live.get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  for (const p of PAGES) assert.ok(sitemap.text.includes(`https://example.test${p}<`), `sitemap lists ${p}`);
  for (const p of PAGES) {
    const r = await live.get(p);
    assert.ok(!/noindex/i.test(r.headers.get('x-robots-tag') || ''), `${p} has no noindex header`);
    assert.ok(!/<meta name="robots" content="[^"]*noindex/i.test(r.text), `${p} has no noindex meta`);
  }
  const api = await live.get('/api/config');
  assert.match(api.headers.get('x-robots-tag') || '', /noindex/);
  const gift = await live.get('/g/AbCdEfGh23');
  assert.match(gift.headers.get('x-robots-tag') || '', /noindex/);
  const invoice = await live.get('/invoice.html');
  if (invoice.status === 200) {
    assert.match(invoice.headers.get('x-robots-tag') || '', /noindex/);
    assert.ok(/<meta name="robots" content="noindex/.test(invoice.text), 'invoice page has a noindex meta');
  }
});
