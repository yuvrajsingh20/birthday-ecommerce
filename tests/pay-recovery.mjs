/**
 * Closing the Razorpay window must never lose a gift or charge twice, for birthday and Christmas gifts, for
 * the two recaps and for the four cards.
 * A real browser, the real app, and the test suite's fake Razorpay: nothing leaves this machine.
 *
 *   node tests/pay-recovery.mjs [birthday christmas recap mixtape apology series period wedding]
 *
 * Without a list it takes them all.
 * The buyer presses Pay, then closes the payment window (which unlocks the comeback offer):
 *   1. their UPI payment went through after all, and they press Pay again  -> that gift, no new order
 *   2. the same, but they reload the page instead                          -> that gift is shown
 *   3. they really hadn't paid, and press Pay again                        -> one new order at the lower price
 *
 * The PIN of a recap or a card is made for the buyer and kept only in the order (an invitation has none, and it
 * is kept the same way), so a paid one is never replaced either when
 *   4. they change the text after closing the window, and the payment went through after all
 *   5. the answer to their payment got lost on the way, and they change the text and press Pay again
 *   6. they paid in another tab while the pay sheet was open in this one
 * and it makes room for a new one when
 *   7. the shop refunded and closed that gift before the buyer ever got its link
 */
import { chromium } from 'playwright-core';
import { startMockRazorpay } from './compliance/helpers/mock-razorpay.mjs';
import { startApp, checkoutSignature, KEYS, PRICE_PAISE } from './compliance/helpers/app.mjs';
import { CARDS, MAKERS } from './compliance/helpers/cards.mjs';

const rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
const app = await startApp({ mock: rzp });
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true });
const only = process.argv.slice(2);
const chosen = (list) => Object.keys(list).filter((occasion) => !only.length || only.includes(occasion));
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

for (const occasion of chosen(OCCASIONS)) {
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

/** The makers that share recap/flow.js. A card's last step has no text in it: `textStep` is the one before. */
const RECAPS = {
  recap: { path: '/yearly-recap/make', extra: { songUrl: '', songTitle: '', songArtist: '' } },
  mixtape: { path: '/mixtape-recap/make', extra: { group: 'partner', relation: '' } },
  ...Object.fromEntries(Object.keys(CARDS).map((id) => [id, { path: MAKERS[id], textStep: true, open: id === 'wedding', extra: { ...structuredClone(CARDS[id]), step: 99, moments: [], wishes: [] } }])),
};

/** A buyer at the last step of a recap or card maker. tab() is one more tab of the same browser. */
async function recapBuyer(occasion) {
  const { path, extra, textStep, open } = RECAPS[occasion];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/checkout\.razorpay\.com/.test(r.request().url()) ? r.fulfill({ contentType: 'text/javascript', body: FAKE_CHECKOUT }) : r.abort()));
  const draft = { v: 1, id: 'draftdraft123456', occasion, started: true, step: 6, recipient: 'Asha', sender: 'Ravi', age: '', reasons: [], photos: [], moments: ['One', 'Two', 'Three'], wishes: ['Travel', 'Dance', 'Rest'], letter: 'A letter that is long enough.', lang: 'en', pinLength: 4, pin: '', hint: '', createdAt: Date.now(), updatedAt: Date.now(), ...extra };
  await context.addInitScript(([k, d]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, d); }, [`bd.draft.${occasion}.v1`, JSON.stringify(draft)]);
  let made = 0;
  context.on('request', (r) => { if (r.method() === 'POST' && /\/api\/gifts$/.test(r.url())) made++; });

  async function tab() {
    const page = await context.newPage();
    await page.goto(`${app.base}${path}`);
    const openSheet = async () => {
      await page.click('.rk-wz__foot .rk-btn');
      await page.waitForTimeout(500); // a second click right after the first counts as a double tap
      if (!(await page.locator('.wm-pay').count())) await page.waitForSelector('.rk-pv.is-ready', { timeout: 120_000 });
      await page.click('.rk-pv__next, .wm-pay'); // the invitation has a preview of its own
      await page.waitForSelector('.pay-btn');
      await page.waitForTimeout(500);
      if (!(await page.inputValue('.pay-input input[type=tel]'))) await page.fill('.pay-input input[type=tel]', '9876543210');
    };
    return {
      page,
      openSheet,
      /** Presses Pay and waits for Razorpay's window. */
      async pay() {
        await page.click('.pay-btn');
        await page.waitForFunction(() => window.__rzp && window.__rzp.length === 1);
      },
      /** Back to the last step, change a line there, and open the pay sheet again. */
      async change() {
        for (let i = 0; i < 3 && await page.locator('.modal-root:not(.is-leaving)').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
        await page.click('.rk-pv__back, .wm-back');
        await page.waitForTimeout(500);
        if (textStep) { await page.click('.rk-wz__top .rk-round'); await page.waitForTimeout(500); }
        await page.locator('input[type=text]:visible, input:not([type]):visible, textarea:visible').first().fill('Something else');
        if (textStep) { await page.click('.rk-wz__foot .rk-btn'); await page.waitForTimeout(500); }
        await openSheet();
      },
      shown: () => page.waitForURL(/\/thank-you/, { timeout: 15000, waitUntil: 'commit' }),
    };
  }
  const first = await tab();
  const order = () => first.page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), `bd.order.${occasion}.v1`);
  /** Razorpay has the money, and tells the page. */
  const paid = async ({ page }, { payment }) => {
    const { id } = rzp.createPayment({ orderId: payment.orderId, status: 'captured' });
    await page.evaluate(([o, p, sign]) => window.__rzp[0].handler({ razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: sign }), [payment.orderId, id, checkoutSignature(payment.orderId, id)]);
  };
  const kept = async (before) => { const now = await order(); return made === 1 && now.giftId === before.giftId && now.status === 'active' && now.pin === before.pin && (open ? !now.pin : /^\d{4}$/.test(now.pin)); };
  return { context, first, tab, order, paid, kept };
}

const results = await Promise.all(chosen(RECAPS).map(async (occasion) => {
  const lines = [];
  {
    const b = await recapBuyer(occasion);
    await b.first.openSheet();
    await b.first.pay();
    const before = await b.order();
    await b.first.page.evaluate(() => window.__rzp[0].modal.ondismiss());
    await b.first.change();
    rzp.createPayment({ orderId: before.payment.orderId, status: 'captured' });
    await b.first.page.click('.pay-btn');
    await b.first.shown();
    lines.push([`text changed, paid after all: Pay shows that gift${RECAPS[occasion].open ? '' : ' and its PIN'}`, await b.kept(before)]);
    await b.context.close();
  }
  {
    const b = await recapBuyer(occasion);
    await b.first.openSheet();
    await b.first.pay();
    const before = await b.order();
    const lost = /\/api\/gifts\/[A-Za-z0-9]+\/(confirm|owner)$/;
    await b.context.route(lost, (r) => r.abort());
    await b.paid(b.first, before);
    await b.first.page.waitForSelector('.pay-btn:not(:disabled)', { timeout: 30000 }); // it has tried four times
    lines.push(['the answer got lost: the order keeps the proof of payment', (await b.order()).status === 'paid-unconfirmed']);
    await b.context.unroute(lost);
    await b.first.change();
    await b.first.page.click('.pay-btn');
    await b.first.shown();
    lines.push(['the answer got lost, text changed: Pay finishes that gift', await b.kept(before)]);
    await b.context.close();
  }
  {
    const b = await recapBuyer(occasion);
    await b.first.openSheet();
    await b.first.pay();
    const before = await b.order();
    const lost = /\/api\/gifts\/[A-Za-z0-9]+\/(confirm|owner)$/;
    await b.context.route(lost, (r) => r.abort());
    await b.paid(b.first, before);
    await b.first.page.waitForSelector('.pay-btn:not(:disabled)', { timeout: 30000 });
    await app.admin('reconcile'); // the server finds the payment by itself
    await app.admin('refund', before.giftId, '--reason', 'order cancelled', '--revoke', '--yes');
    const closed = app.readGift(before.giftId).status;
    await b.context.unroute(lost);
    await b.first.page.click('.pay-btn');
    await b.first.page.waitForSelector('.pay-btn:not(:disabled)', { timeout: 15000 });
    lines.push(['refunded and closed since: Pay lets go of that gift', closed === 'revoked' && (await b.order()) === null]);
    await b.first.page.click('.pay-btn');
    await b.first.page.waitForFunction(() => window.__rzp.length === 2, null, { timeout: 15000 });
    const next = await b.order();
    lines.push(['and the next press makes a new order', next.giftId !== before.giftId && next.status === 'pending']);
    await b.context.close();
  }
  {
    const b = await recapBuyer(occasion);
    const other = await b.tab();
    await b.first.openSheet();
    await other.openSheet();
    await b.first.pay();
    const before = await b.order();
    await b.paid(b.first, before);
    await b.first.shown();
    await other.page.click('.pay-btn');
    await other.shown();
    lines.push(['paid in another tab: Pay shows that gift', await b.kept(before)]);
    await b.context.close();
  }
  return [occasion, lines];
}));
for (const [occasion, lines] of results) {
  console.log(`\n${occasion}`);
  for (const [what, ok] of lines) check(what, ok);
}
check('\nhermetic: the server contacted nobody else', app.blockedRequests().length === 0);
await browser.close();
await app.close();
await rzp.close();
console.log(failed ? `\n${failed} failure(s)` : '\nall checks passed');
process.exit(failed ? 1 : 0);
