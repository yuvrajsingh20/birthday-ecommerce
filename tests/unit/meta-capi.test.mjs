/**
 * Unit tests for the Meta Pixel base code and the Conversions API client (server/meta-pixel.js,
 * server/meta.js, clientAddress in server/http.js).  node --test tests/unit/meta-capi.test.mjs
 * Runs without a server or network: fetch is replaced. Sets its own environment before importing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.SITE_URL = 'https://shop.test';
process.env.TRUST_PROXY = '1';
process.env.META_PIXEL_ID = '1234567890123456';
process.env.META_CAPI_TOKEN = 'EAAunitTestToken1234567890';
process.env.META_TEST_EVENT_CODE = '';
process.env.META_API_VERSION = '';
process.env.META_GRAPH_BASE = '';
process.env.DATA_DIR = (await import('node:os')).tmpdir() + '/bd-unit-meta-' + process.pid;

const meta = await import('../../server/meta.js');
const { metaPixelScript } = await import('../../server/meta-pixel.js');
const { clientAddress, securityHeaders } = await import('../../server/http.js');
const { analyticsMetaTags } = await import('../../server/site/seo.js');
const { transactionId } = await import('../../server/analytics.js');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const FBP = 'fb.1.1797017353195.297313970390384486';
const FBC = 'fb.1.1797017353188.IwZXh0bgNhZW0BMABhZGlk_aem_AbCd-123';

const gift = (over = {}) => ({
  id: 'AbCdEf1234',
  createdAt: 1797017000000,
  contact: { phone: '9876543210', email: '  Buyer.Name@Example.COM ' },
  payment: { provider: 'razorpay', amount: 7900, currency: 'INR', paidAt: 1797017100000 },
  meta: { fbp: FBP, fbc: FBC, ip: '203.0.113.9', ua: 'Mozilla/5.0 Test' },
  ...over,
});

test('the base code turns autoConfig off before init, and the CSP lets every Meta host and inline script through', () => {
  const js = metaPixelScript();
  assert.match(js, /connect\.facebook\.net\/en_US\/fbevents\.js/);
  assert.ok(js.endsWith("fbq('set','autoConfig',false,'1234567890123456');fbq('init','1234567890123456');fbq('track','PageView');"));
  const headers = {};
  securityHeaders({ setHeader: (k, v) => { headers[k] = v; } });
  const dir = (name) => headers['Content-Security-Policy'].split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `));
  const scriptSrc = dir('script-src');
  assert.ok(scriptSrc.includes("'unsafe-inline'") && !scriptSrc.includes("'sha256-"), 'a hash would switch unsafe-inline off');
  for (const name of ['script-src', 'style-src', 'font-src', 'connect-src', 'frame-src']) {
    for (const host of ['https://*.facebook.com', 'https://*.facebook.net', 'https://*.fbcdn.net']) assert.ok(dir(name).includes(host), `${name} ${host}`);
  }
  assert.equal(headers['Cross-Origin-Opener-Policy'], undefined, "COOP would cut the Event Setup Tool's window.opener");
});

test('analyticsMetaTags inlines the base code, and meta:false leaves Meta out', () => {
  const tags = analyticsMetaTags();
  assert.ok(tags.includes(`<script>${metaPixelScript()}</script>`));
  assert.ok(tags.includes('<meta name="meta-pixel-id" content="1234567890123456">'));
  assert.ok(tags.includes('facebook.com/tr?id=1234567890123456&ev=PageView&noscript=1'));
  const giftTags = analyticsMetaTags({ meta: false });
  assert.ok(!/fbq|meta-pixel-id|facebook/.test(giftTags));
});

test('contact details are normalised and hashed the way Meta expects (India: 91 + 10 digits)', () => {
  const h = meta.hashedContact({ phone: '9876543210', email: '  Buyer.Name@Example.COM ' });
  assert.deepEqual(h.em, [sha('buyer.name@example.com')]);
  assert.deepEqual(h.ph, [sha('919876543210')]);
  assert.deepEqual(h.country, [sha('in')]);
  assert.deepEqual(meta.hashedContact({ phone: '', email: '' }), {});
  assert.deepEqual(meta.hashedContact({ phone: '12345' }), {}, 'not a valid Indian mobile: no ph, no country');
  assert.deepEqual(meta.hashedContact(null), {});
});

test('captureContext keeps only well-formed browser ids, a real IP and the user agent', () => {
  const ctx = meta.captureContext({ input: { fbp: FBP, fbc: FBC, extra: 'x' }, ip: '203.0.113.9', userAgent: 'UA/1' });
  assert.deepEqual(ctx, { fbp: FBP, fbc: FBC, ip: '203.0.113.9', ua: 'UA/1' });
  const junk = meta.captureContext({ input: { fbp: '<script>', fbc: 'fb.1.x.y' }, ip: 'unknown', userAgent: '' });
  assert.equal(junk, null);
  assert.deepEqual(meta.captureContext({ input: null, ip: '2001:db8::1', userAgent: 'x'.repeat(900) }), { ip: '2001:db8::1', ua: 'x'.repeat(512) });
});

test('event ids are stable per gift and kind, and never contain the gift id', () => {
  const ids = meta.eventIds('AbCdEf1234');
  assert.match(ids.payinfo, /^payinfo_[0-9a-f]{24}$/);
  assert.match(ids.purchase, /^purchase_[0-9a-f]{24}$/);
  assert.deepEqual(meta.eventIds('AbCdEf1234'), ids);
  assert.notEqual(meta.eventIds('ZZZZZZ9999').purchase, ids.purchase);
  assert.ok(!JSON.stringify(ids).includes('AbCdEf1234'));
});

test('a Purchase event carries the charged amount, the shared event id and hashed user data only', () => {
  const g = gift();
  const e = meta.buildEvent('Purchase', g, { time: g.payment.paidAt });
  assert.equal(e.event_name, 'Purchase');
  assert.equal(e.event_time, 1797017100, 'seconds, not milliseconds');
  assert.equal(e.event_id, meta.eventIds(g.id).purchase);
  assert.equal(e.action_source, 'website');
  assert.equal(e.event_source_url, 'https://shop.test/thank-you');
  assert.equal(e.custom_data.value, 79, 'the comeback-offer price, in rupees');
  assert.equal(e.custom_data.currency, 'INR');
  assert.equal(e.custom_data.order_id, transactionId(g));
  assert.deepEqual(e.custom_data.content_ids, [meta.PRODUCT_ID]);
  assert.deepEqual(e.user_data, {
    em: [sha('buyer.name@example.com')], ph: [sha('919876543210')], country: [sha('in')],
    fbp: FBP, fbc: FBC, client_ip_address: '203.0.113.9', client_user_agent: 'Mozilla/5.0 Test',
  });
  const text = JSON.stringify(e);
  for (const secret of ['9876543210', 'Example.COM', 'buyer.name@example.com', g.id]) assert.ok(!text.includes(secret), `${secret} must not be sent`);
  const api = meta.buildEvent('AddPaymentInfo', g, { time: g.createdAt });
  assert.equal(api.event_id, meta.eventIds(g.id).payinfo);
  assert.equal(api.event_source_url, 'https://shop.test/birthday');
  assert.ok(!('order_id' in api.custom_data));
});

/** Replace fetch for one test; returns the recorded calls. */
function mockFetch(t, responses) {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.body || {}), { status: r.status });
  };
  t.after(() => { globalThis.fetch = real; });
  return calls;
}

test('sendPurchase posts once to the pinned Graph version with the token in the body, then stamps the gift', async (t) => {
  const calls = mockFetch(t, [{ status: 200, body: { events_received: 1 } }]);
  let saved = null;
  assert.equal(await meta.sendPurchase(gift(), async (stamp) => { saved = stamp; }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://graph.facebook.com/v27.0/1234567890123456/events');
  assert.ok(!calls[0].url.includes('EAAunit'), 'the token is never in the URL');
  assert.equal(calls[0].body.access_token, 'EAAunitTestToken1234567890');
  assert.equal(calls[0].body.data[0].event_name, 'Purchase');
  assert.ok(saved && typeof saved.purchaseSentAt === 'number');
  // Already reported, a demo payment, or no gift: nothing is sent.
  assert.equal(await meta.sendPurchase(gift({ meta: { purchaseSentAt: 1 } })), false);
  assert.equal(await meta.sendPurchase(gift({ payment: { provider: 'demo', amount: 9900 } })), false);
  assert.equal(await meta.sendPurchase(null), false);
  assert.equal(calls.length, 1);
});

test('a 5xx or network error is retried once; a 4xx is not; failures never throw or stamp', async (t) => {
  const calls = mockFetch(t, [{ status: 503 }, { status: 200 }]);
  assert.equal(await meta.sendAddPaymentInfo(gift()), true);
  assert.equal(calls.length, 2);
  const calls2 = mockFetch(t, [{ status: 400, body: { error: { message: 'Invalid parameter' } } }]);
  let stamped = false;
  assert.equal(await meta.sendPurchase(gift(), async () => { stamped = true; }), false);
  assert.equal(calls2.length, 1);
  assert.equal(stamped, false);
  const calls3 = mockFetch(t, [new TypeError('fetch failed')]);
  assert.equal(await meta.sendPurchase(gift()), false);
  assert.equal(calls3.length, 2);
});

test('clientAddress gives the full client IP behind one proxy (no /64 grouping)', () => {
  const req = (xff, remote = '10.0.0.1') => ({ headers: { 'x-forwarded-for': xff }, socket: { remoteAddress: remote } });
  assert.equal(clientAddress(req('203.0.113.9')), '203.0.113.9');
  assert.equal(clientAddress(req('198.51.100.1, 203.0.113.9')), '203.0.113.9', 'the entry our proxy added, not a client-forged one');
  assert.equal(clientAddress(req('2001:DB8:85A3::8A2E:370:7334')), '2001:db8:85a3::8a2e:370:7334');
  assert.equal(clientAddress(req('::ffff:203.0.113.9')), '203.0.113.9');
  assert.equal(clientAddress(req('not-an-ip')), '');
});
