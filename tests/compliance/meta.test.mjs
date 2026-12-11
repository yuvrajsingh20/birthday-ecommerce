/**
 * Meta Pixel + Conversions API, end to end against the real server: the inline base code and a
 * CSP open to Meta (never a pixel on gift pages), and the server's AddPaymentInfo and Purchase events (hashed
 * contact details, browser ids, IP and user agent, event ids shared with the browser, once per
 * gift, context dropped afterwards) through checkout confirmation and the webhook.
 * Meta's Graph API is a local mock (META_GRAPH_BASE, honoured only outside production).
 *   node --test tests/compliance/meta.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, KEYS, PRICE_PAISE, GIFT_TEXT, giftPayload, events, waitFor, sleep } from './helpers/app.mjs';

const T = { timeout: 60_000 };
const PIXEL = '1234567890123456';
const TOKEN = 'EAAcomplianceCapiToken1234567890';
const FBP = 'fb.1.1797017353195.297313970390384486';
const FBC = 'fb.1.1797017353188.IwTEST_abc123XYZ';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

let rzp;
let graph;
let app;

/** A stand-in for graph.facebook.com that records every request. */
async function startMockGraph() {
  const received = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      let body = null;
      try { body = JSON.parse(raw); } catch { body = null; }
      received.push({ method: req.method, url: req.url, body });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ events_received: body && Array.isArray(body.data) ? body.data.length : 0, messages: [], fbtrace_id: 'Amock' }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, received, close: () => new Promise((r) => server.close(r)) };
}

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  graph = await startMockGraph();
  app = await startApp({ mock: rzp, env: { META_PIXEL_ID: PIXEL, META_CAPI_TOKEN: TOKEN, META_GRAPH_BASE: graph.url } });
});

after(async () => {
  await app?.close();
  await rzp?.close();
  await graph?.close();
});

const sent = (name, id) => graph.received.flatMap((r) => (r.body && r.body.data) || []).filter((e) => e.event_name === name && e.event_id === id);

test('M1 pages carry the base code with autoConfig off, allowed by a CSP open to Meta; gift pages carry no pixel', T, async () => {
  for (const p of ['/', '/birthday', '/privacy-policy']) {
    const r = await app.get(p);
    assert.equal(r.status, 200, p);
    const m = /<script>(!function\(f,b,e,v,n,t,s\)[^<]*)<\/script>/.exec(r.text);
    assert.ok(m, `${p} has the inline base code`);
    assert.ok(m[1].endsWith(`fbq('set','autoConfig',false,'${PIXEL}');fbq('init','${PIXEL}');fbq('track','PageView');`), p);
    const scriptSrc = r.headers.get('content-security-policy').split(';').find((d) => d.trim().startsWith('script-src'));
    assert.ok(scriptSrc.includes("'unsafe-inline'") && !scriptSrc.includes("'sha256-") && scriptSrc.includes('https://*.facebook.net'), `${p}: ${scriptSrc}`);
    assert.equal(r.headers.get('cross-origin-opener-policy'), null, `${p}: no COOP, so the Event Setup Tool keeps window.opener`);
  }
  const { gift } = await app.paidGift();
  const g = await app.get(`/g/${gift.id}`);
  assert.equal(g.status, 200);
  assert.ok(!/fbq|fbevents|meta-pixel-id|facebook\.com\/tr/.test(g.text), 'no Meta Pixel on a gift page (its URL is the private link)');
});

test('M2 checkout: AddPaymentInfo when the order is made, one Purchase on confirm, matched and deduplicated with the browser', T, async () => {
  const ua = 'Mozilla/5.0 (Linux; Android 14) ComplianceBrowser/1.0';
  const r = await app.post('/api/gifts', giftPayload({ meta: { fbp: FBP, fbc: FBC, junk: 'x' } }), { headers: { 'User-Agent': ua }, ip: '203.0.113.77' });
  assert.equal(r.status, 201, r.text);
  const id = r.body.giftId;
  const ids = r.body.meta;
  assert.match(ids.payinfo, /^payinfo_[0-9a-f]{24}$/);
  assert.match(ids.purchase, /^purchase_[0-9a-f]{24}$/);
  assert.ok(!JSON.stringify(ids).includes(id), 'event ids never contain the gift id');
  assert.deepEqual(app.readGift(id).meta, { fbp: FBP, fbc: FBC, ip: '203.0.113.77', ua });

  await waitFor(() => sent('AddPaymentInfo', ids.payinfo).length === 1, { what: 'AddPaymentInfo at Meta' });
  const req = graph.received.find((x) => x.body && x.body.data && x.body.data.some((e) => e.event_id === ids.payinfo));
  assert.equal(req.method, 'POST');
  assert.match(req.url, new RegExp(`^/v\\d+\\.\\d/${PIXEL}/events$`));
  assert.equal(req.body.access_token, TOKEN, 'the token travels in the body');
  assert.ok(!req.url.includes(TOKEN), 'never in the URL');
  const expectedUser = {
    em: [sha(GIFT_TEXT.email.trim().toLowerCase())],
    ph: [sha(`91${GIFT_TEXT.phone}`)],
    country: [sha('in')],
    fbp: FBP,
    fbc: FBC,
    client_ip_address: '203.0.113.77',
    client_user_agent: ua,
  };
  const api = sent('AddPaymentInfo', ids.payinfo)[0];
  assert.equal(api.action_source, 'website');
  assert.ok(api.event_source_url.endsWith('/birthday'));
  assert.deepEqual(api.user_data, expectedUser);
  assert.equal(api.custom_data.value, PRICE_PAISE / 100);
  assert.equal(api.custom_data.currency, 'INR');

  const gift = { id, ownerKey: r.body.ownerKey, orderId: r.body.payment.orderId };
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const c = await app.confirm(gift, payment.id);
  assert.equal(c.status, 200, c.text);
  await waitFor(() => sent('Purchase', ids.purchase).length === 1, { what: 'Purchase at Meta' });
  const purchase = sent('Purchase', ids.purchase)[0];
  assert.ok(purchase.event_source_url.endsWith('/thank-you'));
  assert.deepEqual(purchase.user_data, expectedUser);
  assert.equal(purchase.custom_data.value, PRICE_PAISE / 100);
  assert.match(purchase.custom_data.order_id, /^bs_[0-9a-f]{20}$/);
  assert.ok(Math.abs(purchase.event_time - Date.now() / 1000) < 120, 'event_time in seconds, now');

  // Once reported, only the stamp stays on the gift.
  await waitFor(() => { const m = app.readGift(id).meta; return m && m.purchaseSentAt; }, { what: 'purchase stamp' });
  assert.deepEqual(Object.keys(app.readGift(id).meta), ['purchaseSentAt']);

  // The webhook for the same payment changes nothing: still one Purchase.
  const w = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(w.status, 200);
  await sleep(400);
  assert.equal(sent('Purchase', ids.purchase).length, 1);

  // Nothing private ever reached Meta.
  const everything = JSON.stringify(graph.received);
  for (const secret of [GIFT_TEXT.phone, GIFT_TEXT.email, GIFT_TEXT.recipient, GIFT_TEXT.pin, id]) {
    assert.ok(!everything.includes(secret), `${secret} must never be sent to Meta`);
  }
});

test('M3 a payment only the webhook confirms (the buyer never came back from the UPI app) is still reported once', T, async () => {
  const r = await app.post('/api/gifts', giftPayload({ meta: { fbp: 'not-an-fbp' } }), { headers: { 'User-Agent': 'UA-webhook-only' } });
  assert.equal(r.status, 201, r.text);
  const ids = r.body.meta;
  assert.deepEqual(Object.keys(app.readGift(r.body.giftId).meta).sort(), ['ip', 'ua'], 'a malformed browser id is dropped');
  const payment = rzp.createPayment({ orderId: r.body.payment.orderId, status: 'captured' });
  const w = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(w.status, 200);
  await waitFor(() => sent('Purchase', ids.purchase).length === 1, { what: 'Purchase from the webhook' });
  assert.equal(sent('Purchase', ids.purchase)[0].user_data.client_user_agent, 'UA-webhook-only');
});

test('M4 with the pixel on but no CAPI token, nothing is kept for Meta and the server sends nothing', T, async () => {
  const before = graph.received.length;
  const pixelOnly = await startApp({ mock: rzp, env: { META_PIXEL_ID: PIXEL, META_GRAPH_BASE: graph.url } });
  try {
    const { gift } = await pixelOnly.paidGift({ meta: { fbp: FBP, fbc: FBC } });
    assert.ok(!pixelOnly.readGift(gift.id).meta, 'no IP, user agent or browser ids stored');
    assert.match(gift.response.meta.purchase, /^purchase_/, 'the browser still gets event ids');
    await sleep(400);
    assert.equal(graph.received.length, before, 'no Conversions API calls');
  } finally {
    await pixelOnly.close();
  }
});
