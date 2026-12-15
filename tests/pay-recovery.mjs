/**
 * Closing the Razorpay window must never lose a gift or charge twice, for birthday and Christmas gifts.
 * A real browser, the real app, and the test suite's fake Razorpay: nothing leaves this machine.
 *
 *   node tests/pay-recovery.mjs
 *
 * The buyer presses Pay, then closes the payment window (which unlocks the comeback offer):
 *   1. their UPI payment went through after all, and they press Pay again  -> that gift, no new order
 *   2. the same, but they reload the page instead                          -> that gift is shown
 *   3. they really hadn't paid, and press Pay again                        -> one new order at the lower price
 */
import { chromium } from 'playwright-core';
import { startMockRazorpay } from './compliance/helpers/mock-razorpay.mjs';
import { startApp, KEYS, PRICE_PAISE } from './compliance/helpers/app.mjs';

const rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
const app = await startApp({ mock: rzp });
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true });
let failed = 0;
const check = (what, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
/** Razorpay's script, replaced by one that only remembers how it was opened. */
const FAKE_CHECKOUT = 'window.__rzp = []; window.Razorpay = function (o) { this.o = o; this.on = () => {}; this.open = () => window.__rzp.push(o); };';

const OCCASIONS = {
  birthday: { path: '/birthday', key: 'v1', extra: { cake: 'vanilla', age: '' } },
  christmas: { path: '/christmas/make', key: 'xmas.v1', extra: { occasion: 'christmas', cake: 'plum', tree: 'rose', age: '' } },
};

async function buyer(occasion) {
  const { path, key, extra } = OCCASIONS[occasion];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/checkout\.razorpay\.com/.test(r.request().url()) ? r.fulfill({ contentType: 'text/javascript', body: FAKE_CHECKOUT }) : r.abort()));
  const draft = { v: 1, id: 'draftdraft123456', recipient: 'Asha', sender: 'Ravi', reasons: ['You laugh', '', '', '', ''], photos: [], letter: 'A letter that is long enough.', lang: 'en', pinLength: 4, pin: '4821', hint: '', step: 5, createdAt: Date.now(), updatedAt: Date.now(), ...extra };
  await context.addInitScript(([k, d]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, d); }, [`bd.draft.${key}`, JSON.stringify(draft)]);
  await page.goto(`${app.base}${path}?lang=en`);
  const openSheet = async () => {
    await page.waitForFunction(() => window.__builder && window.__builder.state.shell);
    await page.evaluate(() => { window.__builder.checkout(); });
    await page.waitForSelector('.pay-btn');
  };
  const order = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), `bd.order.${key}`);
  const ordersMade = () => rzp.requests({ method: 'POST', path: /\/orders$/ }).length;
  await openSheet();
  await page.fill('.pay-input input[type=tel]', '9876543210');
  await page.click('.pay-btn');
  await page.waitForFunction(() => window.__rzp && window.__rzp.length === 1);
  const first = await order();
  await page.evaluate(() => window.__rzp[0].modal.ondismiss()); // the buyer closes Razorpay's window
  await page.waitForTimeout(200);
  return { page, context, order, ordersMade, first };
}

for (const occasion of Object.keys(OCCASIONS)) {
  console.log(`\n${occasion}`);
  {
    const b = await buyer(occasion);
    check('closing the payment window keeps the order and unlocks the comeback offer', (await b.order())?.giftId === b.first.giftId && /₹179/.test(await b.page.innerText('.pay-btn')));
    rzp.createPayment({ orderId: b.first.payment.orderId, status: 'captured' });
    const made = b.ordersMade();
    await b.page.click('.pay-btn');
    await b.page.waitForURL(/\/thank-you/, { timeout: 15000 });
    check('paid after all: Pay shows that gift and makes no second order', b.ordersMade() === made && (await b.order()).giftId === b.first.giftId && (await b.order()).status === 'active');
    await b.context.close();
  }
  {
    const b = await buyer(occasion);
    rzp.createPayment({ orderId: b.first.payment.orderId, status: 'captured' });
    await b.page.reload();
    await b.page.waitForSelector('.sealed', { timeout: 15000 });
    check('paid after all: reloading the page shows that gift', (await b.order()).giftId === b.first.giftId && (await b.order()).status === 'active');
    await b.context.close();
  }
  {
    const b = await buyer(occasion);
    const made = b.ordersMade();
    await b.page.click('.pay-btn');
    await b.page.waitForFunction(() => window.__rzp.length === 2, null, { timeout: 15000 });
    const second = await b.order();
    check('not paid: one new order, at the lower price', b.ordersMade() === made + 1 && second.giftId !== b.first.giftId && second.payment.amount === PRICE_PAISE - 2000);
    check('it is for the same gift and the right occasion', app.readGift(second.giftId).content.recipient === 'Asha' && (app.readGift(second.giftId).occasion || 'birthday') === occasion);
    await b.context.close();
  }
}
check('\nhermetic: the server contacted nobody else', app.blockedRequests().length === 0);
await browser.close();
await app.close();
await rzp.close();
console.log(failed ? `\n${failed} failure(s)` : '\nall checks passed');
process.exit(failed ? 1 : 0);
