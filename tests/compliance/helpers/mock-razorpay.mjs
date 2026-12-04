/**
 * A local stand-in for the parts of the Razorpay REST API the app uses, for the compliance tests.
 * It never talks to Razorpay: it keeps orders, payments and refunds in memory.
 *
 *   import { startMockRazorpay } from './mock-razorpay.mjs';
 *   const rzp = await startMockRazorpay({ keyId, keySecret });   // listens on 127.0.0.1, port 0
 *   // the app: RAZORPAY_API_BASE=<rzp.apiBase> (honoured only when NODE_ENV is not production)
 *   const pay = rzp.createPayment({ orderId, status: 'authorized' });
 *   rzp.setOutage(true);  rzp.requests({ method: 'POST', path: /\/refund$/ });  await rzp.close();
 *
 * API (under /v1, Basic auth checked against keyId:keySecret when both are given):
 *   POST /v1/orders                       create an order { amount, currency, receipt, notes }
 *   GET  /v1/orders/:id                   the order
 *   GET  /v1/orders/:id/payments          the order's payments, newest first (a collection)
 *   GET  /v1/payments/:id                 the payment (404 when unknown, which the app treats as "not found")
 *   POST /v1/payments/:id/capture         capture an authorized payment { amount, currency }
 *   POST /v1/payments/:id/refund          refund a captured payment { amount?, speed, notes, receipt }
 *   GET  /v1/payments/:id/refunds         the payment's refunds (a collection)
 *
 * Control hooks, in-process (methods on the returned object) or over HTTP for another process:
 *   createPayment({ orderId, status, amount, currency, method })   POST /__mock/pay { order_id, status, amount, method }
 *   setOutage(on)                       every /v1 call answers 503 while on    POST /__mock/outage { on }
 *   requests(filter) / clearLog()       the request log                        GET  /__mock/log
 *   setRefundStatus(refundId, status)   e.g. a refund Razorpay processed later (for refund:sync)
 *
 * Payments carry the payer's UPI id, email and phone like real ones (PAYER below), so the tests can
 * check the app never stores them. Standalone: node tests/compliance/helpers/mock-razorpay.mjs [port]
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

/** Personal data that Razorpay returns with every payment and that the app must never keep. */
export const PAYER = Object.freeze({ vpa: 'payer.vpa.7731@okbank', email: 'payer.gateway.7731@example.com', contact: '+919812377310' });

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** Razorpay-shaped id: prefix + 14 letters/digits (e.g. pay_29QQoUBi66xm2f). */
function newId(prefix) {
  let s = '';
  for (const b of crypto.randomBytes(14)) s += BASE62[b % 62];
  return `${prefix}_${s}`;
}
const nowSec = () => Math.floor(Date.now() / 1000);
const copy = (v) => (v === undefined ? undefined : structuredClone(v));

/**
 * Start the mock. Resolves { port, url, apiBase, orders, payments, refunds, createPayment, payment,
 * order, setPaymentStatus, setRefundStatus, setOutage, requests, clearLog, close }.
 */
export async function startMockRazorpay({ keyId = '', keySecret = '', port = 0 } = {}) {
  const orders = new Map();
  const payments = new Map();
  const refunds = new Map();
  const log = [];
  let outage = false;
  const expectedAuth = keyId && keySecret ? `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}` : null;

  /* ---------------------------------------------------------------- in-memory model */

  function createOrder({ amount, currency, receipt, notes }) {
    const order = {
      id: newId('order'),
      entity: 'order',
      amount,
      amount_paid: 0,
      amount_due: amount,
      currency,
      receipt: receipt ?? null,
      offer_id: null,
      status: 'created',
      attempts: 0,
      notes: notes ?? {},
      created_at: nowSec(),
    };
    orders.set(order.id, order);
    return order;
  }

  /** A payment attempt on an order, as Razorpay would report it after checkout. */
  function createPayment({ orderId, status = 'captured', amount, currency = 'INR', method = 'upi' } = {}) {
    const order = orders.get(orderId);
    const payment = {
      id: newId('pay'),
      entity: 'payment',
      amount: amount ?? (order ? order.amount : 100),
      currency,
      status,
      order_id: orderId ?? null,
      invoice_id: null,
      international: false,
      method,
      amount_refunded: 0,
      refund_status: null,
      captured: status === 'captured',
      description: null,
      card_id: null,
      bank: null,
      wallet: null,
      vpa: method === 'upi' ? PAYER.vpa : null,
      email: PAYER.email,
      contact: PAYER.contact,
      notes: [],
      fee: status === 'captured' ? 470 : null,
      tax: status === 'captured' ? 72 : null,
      error_code: status === 'failed' ? 'BAD_REQUEST_ERROR' : null,
      error_description: status === 'failed' ? 'Payment failed because the bank declined it' : null,
      error_source: status === 'failed' ? 'bank' : null,
      error_step: status === 'failed' ? 'payment_authorization' : null,
      error_reason: status === 'failed' ? 'payment_declined' : null,
      acquirer_data: {},
      created_at: nowSec(),
    };
    payments.set(payment.id, payment);
    if (order) {
      order.attempts += 1;
      order.status = 'attempted';
      if (status === 'captured') markOrderPaid(order, payment.amount);
    }
    return copy(payment);
  }

  function markOrderPaid(order, amount) {
    order.amount_paid += amount;
    order.amount_due = Math.max(0, order.amount - order.amount_paid);
    order.status = 'paid';
  }

  /** Change a payment's status by hand (e.g. a bank that captures late). */
  function setPaymentStatus(paymentId, status) {
    const p = payments.get(paymentId);
    if (!p) throw new Error(`mock: no payment ${paymentId}`);
    p.status = status;
    p.captured = status === 'captured' || p.captured;
    return copy(p);
  }

  /**
   * Move a refund on: 'processed' once the bank has the money, or 'failed' (the amount becomes
   * refundable again, as on Razorpay).
   */
  function setRefundStatus(refundId, status) {
    const r = refunds.get(refundId);
    if (!r) throw new Error(`mock: no refund ${refundId}`);
    const p = payments.get(r.payment_id);
    if (status === 'failed' && r.status !== 'failed' && p) {
      p.amount_refunded -= r.amount;
      p.refund_status = p.amount_refunded > 0 ? 'partial' : null;
      if (p.status === 'refunded') p.status = 'captured';
    }
    r.status = status;
    if (status === 'processed') r.speed_processed = 'normal';
    return copy(r);
  }

  function refundPayment(payment, { amount, speed = 'normal', notes = {}, receipt = null }) {
    const left = payment.amount - payment.amount_refunded;
    const value = amount === undefined ? left : amount;
    if (!Number.isInteger(value) || value < 100) throw badRequest('The amount must be atleast INR 1.00');
    if (value > left) throw badRequest('The total refund amount is greater than the refund payment amount');
    const refund = {
      id: newId('rfnd'),
      entity: 'refund',
      amount: value,
      currency: payment.currency,
      payment_id: payment.id,
      notes,
      receipt,
      acquirer_data: { arn: null },
      created_at: nowSec(),
      batch_id: null,
      status: 'pending',
      speed_processed: null,
      speed_requested: speed,
    };
    refunds.set(refund.id, refund);
    payment.amount_refunded += value;
    payment.refund_status = payment.amount_refunded >= payment.amount ? 'full' : 'partial';
    if (payment.refund_status === 'full') payment.status = 'refunded';
    return refund;
  }

  /* ---------------------------------------------------------------- HTTP */

  class ApiError extends Error {
    constructor(status, description, code = 'BAD_REQUEST_ERROR') {
      super(description);
      this.status = status;
      this.code = code;
    }
  }
  const badRequest = (description) => new ApiError(400, description);

  function send(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
    res.end(body);
  }
  const sendError = (res, err) => send(res, err.status, { error: { code: err.code, description: err.message, source: 'NA', step: 'NA', reason: 'NA', metadata: {} } });

  async function readJson(req) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    if (!raw) return {};
    try { return JSON.parse(raw); } catch { throw badRequest('The request body is not valid JSON'); }
  }

  function control(req, res, p, body) {
    if (req.method === 'POST' && p === '/__mock/outage') { outage = Boolean(body.on); return send(res, 200, { outage }); }
    if (req.method === 'GET' && p === '/__mock/log') return send(res, 200, log);
    if (req.method === 'POST' && p === '/__mock/pay') {
      return send(res, 200, createPayment({ orderId: body.order_id, status: body.status, amount: body.amount, currency: body.currency, method: body.method }));
    }
    return send(res, 404, { error: { code: 'NOT_FOUND', description: `no control route ${req.method} ${p}` } });
  }

  function api(req, p, body) {
    let m;
    if (req.method === 'POST' && p === '/v1/orders') {
      if (!Number.isInteger(body.amount) || body.amount < 100) throw badRequest('The amount must be atleast INR 1.00');
      if (body.currency !== 'INR') throw badRequest('Currency is not supported');
      if (body.receipt != null && String(body.receipt).length > 40) throw badRequest('receipt: the length must be no more than 40.');
      if (body.notes && Object.keys(body.notes).length > 15) throw badRequest('notes: no more than 15 keys');
      return createOrder(body);
    }
    if (req.method === 'GET' && (m = /^\/v1\/orders\/([^/]+)$/.exec(p))) {
      const o = orders.get(m[1]);
      if (!o) throw new ApiError(404, 'The id provided does not exist');
      return o;
    }
    if (req.method === 'GET' && (m = /^\/v1\/orders\/([^/]+)\/payments$/.exec(p))) {
      const items = [...payments.values()].filter((x) => x.order_id === m[1]).reverse();
      return { entity: 'collection', count: items.length, items };
    }
    if (req.method === 'GET' && (m = /^\/v1\/payments\/([^/]+)$/.exec(p))) {
      const x = payments.get(m[1]);
      if (!x) throw new ApiError(404, 'The id provided does not exist');
      return x;
    }
    if (req.method === 'POST' && (m = /^\/v1\/payments\/([^/]+)\/capture$/.exec(p))) {
      const x = payments.get(m[1]);
      if (!x) throw new ApiError(404, 'The id provided does not exist');
      if (x.status === 'captured') throw badRequest('This payment has already been captured');
      if (x.status !== 'authorized') throw badRequest('Only payments which have been authorized and not yet captured can be captured');
      if (body.amount !== x.amount) throw badRequest('Capture amount must be equal to the amount authorized');
      x.status = 'captured';
      x.captured = true;
      const o = orders.get(x.order_id);
      if (o) markOrderPaid(o, x.amount);
      return x;
    }
    if (req.method === 'POST' && (m = /^\/v1\/payments\/([^/]+)\/refund$/.exec(p))) {
      const x = payments.get(m[1]);
      if (!x) throw new ApiError(404, 'The id provided does not exist');
      if (x.status !== 'captured') throw badRequest('The payment has been fully refunded or has not been captured');
      return refundPayment(x, body);
    }
    if (req.method === 'GET' && (m = /^\/v1\/payments\/([^/]+)\/refunds$/.exec(p))) {
      const items = [...refunds.values()].filter((r) => r.payment_id === m[1]).reverse();
      return { entity: 'collection', count: items.length, items };
    }
    throw new ApiError(404, `The requested URL was not found on the server (${req.method} ${p})`, 'NOT_FOUND');
  }

  const server = http.createServer(async (req, res) => {
    const p = new URL(req.url, 'http://mock').pathname;
    const entry = { at: Date.now(), method: req.method, path: p, body: null, authorized: false };
    try {
      const body = await readJson(req);
      entry.body = body;
      if (p.startsWith('/__mock/')) return control(req, res, p, body);
      log.push(entry);
      if (outage) throw new ApiError(503, 'The server is temporarily unavailable', 'SERVER_ERROR');
      const auth = req.headers.authorization || '';
      entry.authorized = expectedAuth ? auth === expectedAuth : /^Basic \S+$/.test(auth);
      if (!entry.authorized) throw new ApiError(401, 'Authentication failed');
      return send(res, 200, api(req, p, body));
    } catch (err) {
      if (err instanceof ApiError) return sendError(res, err);
      return send(res, 500, { error: { code: 'SERVER_ERROR', description: String(err && err.message) } });
    }
  });
  // Keep-alive connections from the app must not hold close() open.
  server.keepAliveTimeout = 1000;

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const actualPort = server.address().port;
  const url = `http://127.0.0.1:${actualPort}`;

  return {
    port: actualPort,
    url,
    apiBase: `${url}/v1`,
    keyId,
    keySecret,
    orders,
    payments,
    refunds,
    createPayment,
    setPaymentStatus,
    setRefundStatus,
    /** A copy of the payment entity (as a webhook would carry it), or undefined. */
    payment: (id) => copy(payments.get(id)),
    order: (id) => copy(orders.get(id)),
    setOutage(on) { outage = Boolean(on); },
    /** Logged /v1 calls, oldest first. filter: { method, path } (path: exact string or RegExp). */
    requests({ method, path } = {}) {
      return log.filter((e) => (!method || e.method === method)
        && (!path || (path instanceof RegExp ? path.test(e.path) : e.path === path))).map(copy);
    },
    clearLog() { log.length = 0; },
    close() {
      return new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
}

// Standalone: node tests/compliance/helpers/mock-razorpay.mjs [port]
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const mock = await startMockRazorpay({ port: Number(process.argv[2]) || 0 });
  console.log(`mock Razorpay on ${mock.apiBase}  (RAZORPAY_API_BASE=${mock.apiBase}, any key works)`);
}
