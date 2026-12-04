/**
 * Transaction audit log and webhook de-duplication.
 *
 * Disk: DATA_DIR/ledger/*.jsonl and DATA_DIR/webhook-events/
 * Postgres (config.useDb): LedgerEntry + WebhookEvent tables via Prisma.
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { sha256 } from './security.js';
import { getPrisma } from './prisma.js';

const LEDGER_DIR = path.join(config.dataDir, 'ledger');
const EVENTS_DIR = path.join(config.dataDir, 'webhook-events');

const FIELDS = ['giftId', 'orderId', 'paymentId', 'refundId', 'invoiceNo', 'amount', 'currency', 'status', 'method', 'via', 'eventId', 'event', 'code', 'note'];
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

let dirsReady = null;
function ensureDirs() {
  if (config.useDb) return Promise.resolve();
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
    out[k] = String(v).replace(/\p{Cc}/gu, ' ').slice(0, 120);
  }
  return out;
}

export async function record(type, fields = {}) {
  const entry = { at: new Date().toISOString(), type: String(type).slice(0, 40), ...clean(fields) };
  try {
    if (config.useDb) {
      const prisma = getPrisma();
      await prisma.ledgerEntry.create({
        data: { month: entry.at.slice(0, 7), at: new Date(entry.at), data: entry },
      });
    } else {
      await ensureDirs();
      await fsp.appendFile(path.join(LEDGER_DIR, `${entry.at.slice(0, 7)}.jsonl`), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    }
  } catch (err) {
    const shown = entry.giftId ? { ...entry, giftId: `${String(entry.giftId).slice(0, 4)}…` } : entry;
    console.error('[ledger] write failed', err.code || err.message, JSON.stringify(shown));
  }
  return entry;
}

export async function readLedger({ month } = {}) {
  const m = /^\d{4}-\d{2}$/.test(String(month || '')) ? month : new Date().toISOString().slice(0, 7);
  if (config.useDb) {
    const rows = await getPrisma().ledgerEntry.findMany({ where: { month: m }, orderBy: { at: 'asc' } });
    return rows.map((r) => r.data);
  }
  let text = '';
  try { text = await fsp.readFile(path.join(LEDGER_DIR, `${m}.jsonl`), 'utf8'); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  return text.split('\n').filter(Boolean).map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
}

export async function ledgerMonths() {
  if (config.useDb) {
    const rows = await getPrisma().ledgerEntry.findMany({ select: { month: true }, distinct: ['month'], orderBy: { month: 'desc' } });
    return rows.map((r) => r.month);
  }
  const names = await fsp.readdir(LEDGER_DIR).catch(() => []);
  return names.filter((n) => /^\d{4}-\d{2}\.jsonl$/.test(n)).map((n) => n.slice(0, 7)).sort().reverse();
}

export function eventIdFor(header, rawBody) {
  const id = String(header || '').trim();
  return ID_RE.test(id) ? id : `sha_${sha256(rawBody).slice(0, 40)}`;
}

const eventFile = (id) => path.join(EVENTS_DIR, `${id}.json`);

let tmpSeq = 0;
async function createExclusive(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  await fsp.writeFile(tmp, data, { flag: 'wx', mode: 0o600 });
  try {
    await fsp.link(tmp, file);
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  } finally {
    await fsp.rm(tmp, { force: true });
  }
}

async function writeClaim(file, rec) {
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(rec), { mode: 0o600 });
  await fsp.rename(tmp, file);
}

export async function claimEvent(id) {
  if (config.useDb) {
    const prisma = getPrisma();
    const now = Date.now();
    try {
      await prisma.webhookEvent.create({ data: { id, state: 'processing', at: BigInt(now) } });
      return 'new';
    } catch (err) {
      if (err.code !== 'P2002') throw err;
    }
    const rec = await prisma.webhookEvent.findUnique({ where: { id } });
    if (!rec || (rec.state === 'processing' && now - Number(rec.at) > 10 * 60 * 1000)) {
      await prisma.webhookEvent.update({ where: { id }, data: { state: 'processing', at: BigInt(now) } });
      return 'new';
    }
    return rec.state === 'done' ? 'done' : 'processing';
  }

  await ensureDirs();
  const file = eventFile(id);
  if (await createExclusive(file, JSON.stringify({ state: 'processing', at: Date.now() }))) return 'new';
  let rec = null;
  try { rec = JSON.parse(await fsp.readFile(file, 'utf8')); } catch { rec = null; }
  if (!rec || (rec.state === 'processing' && Date.now() - rec.at > 10 * 60 * 1000)) {
    await writeClaim(file, { state: 'processing', at: Date.now() });
    return 'new';
  }
  return rec.state === 'done' ? 'done' : 'processing';
}

export async function completeEvent(id) {
  if (config.useDb) {
    await getPrisma().webhookEvent.upsert({
      where: { id },
      create: { id, state: 'done', at: BigInt(Date.now()) },
      update: { state: 'done', at: BigInt(Date.now()) },
    });
    return;
  }
  await writeClaim(eventFile(id), { state: 'done', at: Date.now() });
}

export async function releaseEvent(id) {
  if (config.useDb) {
    await getPrisma().webhookEvent.delete({ where: { id } }).catch(() => {});
    return;
  }
  await fsp.rm(eventFile(id), { force: true });
}

export async function pruneEvents(maxAgeMs) {
  let removed = 0;
  const now = Date.now();
  if (config.useDb) {
    const cutoff = BigInt(now - maxAgeMs);
    const res = await getPrisma().webhookEvent.deleteMany({ where: { at: { lt: cutoff } } });
    return res.count;
  }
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
