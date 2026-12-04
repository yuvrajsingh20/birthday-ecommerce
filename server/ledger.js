/**
 * Transaction audit log and webhook de-duplication.
 *
 *   DATA_DIR/ledger/YYYY-MM.jsonl          one JSON line per payment event (append-only, UTC month)
 *   DATA_DIR/webhook-events/<eventId>.json  claim for a Razorpay webhook event: processing | done
 *
 * The ledger keeps what support and accounting need (ids, amounts, statuses, how a change happened)
 * and nothing else: never names, emails, phone numbers, UPI ids, card data, PINs, owner keys,
 * signatures or raw gateway payloads. record() drops any field that is not on the list below.
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { sha256 } from './security.js';

const LEDGER_DIR = path.join(config.dataDir, 'ledger');
const EVENTS_DIR = path.join(config.dataDir, 'webhook-events');

const FIELDS = ['giftId', 'orderId', 'paymentId', 'refundId', 'invoiceNo', 'amount', 'currency', 'status', 'method', 'via', 'eventId', 'event', 'code', 'note'];
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

let dirsReady = null;
function ensureDirs() {
  if (!dirsReady) dirsReady = Promise.all([LEDGER_DIR, EVENTS_DIR].map((d) => fsp.mkdir(d, { recursive: true, mode: 0o700 })));
  return dirsReady;
}

function clean(fields) {
  const out = {};
  for (const k of FIELDS) {
    const v = fields[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'number') { if (Number.isFinite(v)) out[k] = v; continue; }
    if (typeof v === 'boolean') { out[k] = v; continue; }
    out[k] = String(v).replace(/\p{Cc}/gu, ' ').slice(0, 120); // control characters would break the one-line-per-entry format
  }
  return out;
}

/**
 * Append one entry. Never throws: losing an audit line must not fail a payment, so a write error
 * is reported on stderr instead.
 */
export async function record(type, fields = {}) {
  const entry = { at: new Date().toISOString(), type: String(type).slice(0, 40), ...clean(fields) };
  try {
    await ensureDirs();
    await fsp.appendFile(path.join(LEDGER_DIR, `${entry.at.slice(0, 7)}.jsonl`), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
  } catch (err) {
    console.error('[ledger] write failed', err.code || err.message, JSON.stringify(entry));
  }
  return entry;
}

/** Entries for one month ('YYYY-MM', default: this month), oldest first. */
export async function readLedger({ month } = {}) {
  const m = /^\d{4}-\d{2}$/.test(String(month || '')) ? month : new Date().toISOString().slice(0, 7);
  let text = '';
  try { text = await fsp.readFile(path.join(LEDGER_DIR, `${m}.jsonl`), 'utf8'); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  return text.split('\n').filter(Boolean).map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
}

/** Months that have a ledger file, newest first. */
export async function ledgerMonths() {
  const names = await fsp.readdir(LEDGER_DIR).catch(() => []);
  return names.filter((n) => /^\d{4}-\d{2}\.jsonl$/.test(n)).map((n) => n.slice(0, 7)).sort().reverse();
}

/* ------------------------------------------------------------------ webhook events */

/** Razorpay's x-razorpay-event-id when usable, else a hash of the signed body (same body = same event). */
export function eventIdFor(header, rawBody) {
  const id = String(header || '').trim();
  return ID_RE.test(id) ? id : `sha_${sha256(rawBody).slice(0, 40)}`;
}

const eventFile = (id) => path.join(EVENTS_DIR, `${id}.json`);

/**
 * Claim an event before handling it. Returns 'new' (handle it), 'done' (already handled: a duplicate
 * delivery) or 'processing' (another delivery of it is being handled right now). The claim is an
 * exclusive file create, so two deliveries can never both get 'new'.
 */
export async function claimEvent(id) {
  await ensureDirs();
  try {
    await fsp.writeFile(eventFile(id), JSON.stringify({ state: 'processing', at: Date.now() }), { flag: 'wx', mode: 0o600 });
    return 'new';
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
  try {
    const rec = JSON.parse(await fsp.readFile(eventFile(id), 'utf8'));
    // A claim left behind by a crash mid-handling would block the event for ever: let it be retried.
    if (rec.state === 'processing' && Date.now() - rec.at > 10 * 60 * 1000) {
      await fsp.writeFile(eventFile(id), JSON.stringify({ state: 'processing', at: Date.now() }));
      return 'new';
    }
    return rec.state === 'done' ? 'done' : 'processing';
  } catch {
    return 'processing'; // being written this instant
  }
}

export async function completeEvent(id) {
  await fsp.writeFile(eventFile(id), JSON.stringify({ state: 'done', at: Date.now() }));
}

/** Give a claim back after a failure, so Razorpay's retry of the event gets handled. */
export async function releaseEvent(id) {
  await fsp.rm(eventFile(id), { force: true });
}

/** Delete claims older than maxAgeMs (Razorpay stops retrying an event long before that). */
export async function pruneEvents(maxAgeMs) {
  let removed = 0;
  const now = Date.now();
  for (const name of await fsp.readdir(EVENTS_DIR).catch(() => [])) {
    const file = path.join(EVENTS_DIR, name);
    const st = await fsp.stat(file).catch(() => null);
    if (st && now - st.mtimeMs > maxAgeMs) {
      await fsp.rm(file, { force: true });
      removed++;
    }
  }
  return removed;
}
