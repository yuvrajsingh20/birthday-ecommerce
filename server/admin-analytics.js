/**
 * Owner analytics for /secret: sales, checkout conversion, capture quality and campaign plays.
 *
 * Built only from gift records. The response is aggregates: no names, letters, photos, PINs, gift
 * links, phone numbers or emails. Repeat buyers are counted in memory and never listed.
 *
 * Days and hours are India time (UTC+5:30), the same clock coupons already use.
 *
 * Two clocks, on purpose:
 *   sales        payment day, so the totals match the Orders tab
 *   conversion   the day checkout started, because unpaid gifts are deleted after a few days
 */
import { giftStatus, isFreeOrder } from './orders.js';
import { cardOf } from './cards.js';

export const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const RANGES = new Set(['all', 'today', 'yesterday', 'week', 'month', 'day']);
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TEST_SOURCE = /(^|\.)(eventsmanager\.facebook\.com|business\.facebook\.com)$/;
const TEST_COUPON = /TEST|DEMO|SELF/;

const rupees = (paise) => Math.round(Number(paise) || 0) / 100;
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

/** 'YYYY-MM-DD' in India time. */
export function istDay(ms) {
  return new Date(Number(ms) + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function istHour(ms) {
  return new Date(Number(ms) + IST_OFFSET_MS).getUTCHours();
}

export function istWeekday(ms) {
  return new Date(Number(ms) + IST_OFFSET_MS).getUTCDay();
}

function shiftDay(day, delta) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function monthStart(day) {
  return `${day.slice(0, 8)}01`;
}

/** Inclusive India-time day bounds for a range. `all` has no bounds. */
export function rangeBounds(range, { day = '', now = Date.now() } = {}) {
  const today = istDay(now);
  if (range === 'today') return { from: today, to: today, label: 'Today' };
  if (range === 'yesterday') {
    const y = shiftDay(today, -1);
    return { from: y, to: y, label: 'Yesterday' };
  }
  if (range === 'week') return { from: shiftDay(today, -6), to: today, label: 'Last 7 days' };
  if (range === 'month') return { from: monthStart(today), to: today, label: 'This month' };
  if (range === 'day') return { from: day, to: day, label: day };
  return { from: null, to: null, label: 'All time' };
}

export function parseAnalyticsQuery(searchParams) {
  const range = String(searchParams.get('range') || 'all');
  const day = String(searchParams.get('day') || '');
  if (!RANGES.has(range)) return { error: 'bad_range' };
  if (range === 'day') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: 'bad_day' };
    const [y, m, d] = day.split('-').map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return { error: 'bad_day' };
  }
  return { range, day: range === 'day' ? day : '' };
}

function inBounds(day, bounds) {
  if (!day) return false;
  if (!bounds.from) return true;
  return day >= bounds.from && day <= bounds.to;
}

function isDemo(g) {
  return Boolean(g && g.payment && g.payment.provider === 'demo');
}

/** Same rule as the Orders tab: real Razorpay payments, and free coupon gifts once they exist. */
export function isCompletedOrder(g) {
  if (!g || !g.payment || isDemo(g)) return false;
  if (g.payment.provider === 'free') return Boolean(g.activatedAt);
  if (g.payment.paymentId && g.payment.paymentId !== 'demo') return true;
  if (g.invoiceNo && !String(g.invoiceNo).startsWith('DEMO/')) return true;
  if (g.payment.captured) return true;
  return false;
}

function isCheckout(g) {
  if (!g || !g.payment || isDemo(g)) return false;
  if (g.status === 'pending') return true;
  return isCompletedOrder(g);
}

function paidAt(g) {
  return (g.payment && (g.payment.paidAt || g.activatedAt)) || g.activatedAt || g.createdAt || 0;
}

function refundedPaise(g) {
  const list = g.payment && Array.isArray(g.payment.refunds) ? g.payment.refunds : [];
  return list.filter((r) => r && r.status !== 'failed').reduce((s, r) => s + (Number(r.amount) || Number(r.amountPaise) || 0), 0);
}

function phoneKey(contact) {
  const digits = String((contact && contact.phone) || '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return '';
}

function emailKey(contact) {
  const email = String((contact && contact.email) || '').trim().toLowerCase();
  return email.includes('@') ? email : '';
}

function bump(map, key, row) {
  const k = key || '(unknown)';
  const cur = map.get(k) || { key: k, count: 0, paid: 0, free: 0, revenueInr: 0 };
  cur.count += 1;
  if (row.free) cur.free += 1;
  else cur.paid += 1;
  cur.revenueInr += row.revenueInr;
  map.set(k, cur);
}

function ranked(map, { limit = 12 } = {}) {
  return [...map.values()]
    .sort((a, b) => b.count - a.count || b.revenueInr - a.revenueInr || a.key.localeCompare(b.key))
    .slice(0, limit)
    .map((row) => ({ ...row, revenueInr: Math.round(row.revenueInr * 100) / 100 }));
}

function hourLabel(hour) {
  const h = ((hour + 11) % 12) + 1;
  return `${h} ${hour < 12 ? 'am' : 'pm'}`;
}

function isTestOrder(g) {
  const a = g.analytics || {};
  const source = String(a.source || a.ref || '').toLowerCase();
  if (TEST_SOURCE.test(source)) return true;
  const code = g.payment && g.payment.coupon && g.payment.coupon.code;
  return Boolean(code && TEST_COUPON.test(String(code).toUpperCase()));
}

function trafficKey(g) {
  const a = g.analytics;
  if (!a || !a.type) return '(unknown)';
  return a.type;
}

function sourceKey(g) {
  const a = g.analytics;
  if (!a) return '(unknown)';
  return a.source || a.ref || '(none)';
}

/**
 * @param {object[]} gifts
 * @param {{ range?: string, day?: string, now?: number, pendingTtlMs?: number }} [opts]
 */
export function buildAnalytics(gifts, opts = {}) {
  const now = opts.now || Date.now();
  const range = RANGES.has(opts.range) ? opts.range : 'all';
  const bounds = rangeBounds(range, { day: opts.day || '', now });
  const pendingTtlMs = Number(opts.pendingTtlMs) > 0 ? Number(opts.pendingTtlMs) : 7 * DAY_MS;
  const pendingDays = Math.max(1, Math.round(pendingTtlMs / DAY_MS));
  const today = istDay(now);
  const keptFrom = shiftDay(today, -(pendingDays - 1));

  // Conversion can only see unpaid checkouts that housekeeping has not deleted yet.
  let convFrom = keptFrom;
  let convTo = today;
  let clipped = range === 'all' || range === 'month';
  if (bounds.from) {
    convFrom = bounds.from > keptFrom ? bounds.from : keptFrom;
    convTo = bounds.to < today ? bounds.to : today;
    clipped = bounds.from < keptFrom;
  }
  if (convFrom > convTo) {
    convFrom = bounds.from;
    convTo = bounds.to;
  }

  const sales = [];
  const checkouts = [];
  for (const g of gifts || []) {
    if (!g || typeof g !== 'object') continue;
    if (isCheckout(g) && inBounds(istDay(g.createdAt || 0), { from: convFrom, to: convTo })) checkouts.push(g);
    if (isCompletedOrder(g) && inBounds(istDay(paidAt(g)), bounds)) sales.push(g);
  }

  const maps = {
    traffic: new Map(), source: new Map(), medium: new Map(), campaign: new Map(), landing: new Map(),
    hour: new Map(), weekday: new Map(), lang: new Map(), occasion: new Map(), amount: new Map(),
    method: new Map(), coupon: new Map(), priceKind: new Map(),
  };

  let paid = 0;
  let free = 0;
  let revenueInr = 0;
  let refundedInr = 0;
  let opened = 0;
  let unopenedActive = 0;
  let latePay = 0;
  let exitOffer = 0;
  let couponOrders = 0;
  let phone = 0;
  let email = 0;
  let both = 0;
  let neither = 0;
  let contactKept = 0;
  let contactGone = 0;
  let withAttribution = 0;
  let missingAttribution = 0;
  let withCampaign = 0;
  let testOrders = 0;
  let lowAmount = 0;
  let deleted = 0;
  let revoked = 0;
  const buyerOrders = new Map();
  let ordersWithoutBuyerKey = 0;

  for (const g of sales) {
    const p = g.payment || {};
    const freeOrder = isFreeOrder(g) || p.provider === 'free';
    const amountInr = rupees(p.amount);
    const refundInr = rupees(refundedPaise(g));
    const row = { free: freeOrder, revenueInr: freeOrder ? 0 : amountInr };
    if (freeOrder) free += 1;
    else {
      paid += 1;
      revenueInr += amountInr;
      refundedInr += refundInr;
    }

    const status = giftStatus(g);
    if (status === 'deleted') deleted += 1;
    if (status === 'revoked') revoked += 1;
    if (g.firstOpenedAt) opened += 1;
    else if (status === 'active') unopenedActive += 1;

    if (!freeOrder && g.createdAt && paidAt(g) && istDay(g.createdAt) !== istDay(paidAt(g))) latePay += 1;
    if (p.offer === 'exit') exitOffer += 1;
    if (p.coupon && p.coupon.code) {
      couponOrders += 1;
      bump(maps.coupon, String(p.coupon.code).toUpperCase(), row);
    }
    if (!freeOrder && amountInr > 0 && amountInr <= 1) lowAmount += 1;
    if (isTestOrder(g)) testOrders += 1;

    const when = paidAt(g);
    bump(maps.hour, String(istHour(when)).padStart(2, '0'), row);
    bump(maps.weekday, WEEKDAYS[istWeekday(when)], row);
    bump(maps.lang, g.lang === 'hi' ? 'Hindi' : 'English', row);
    bump(maps.occasion, g.occasion === 'christmas' ? 'Christmas' : g.occasion === 'recap' ? 'Yearly recap' : g.occasion === 'mixtape' ? 'Mixtape recap' : cardOf(g) ? cardOf(g).label : 'Birthday', row);
    bump(maps.amount, freeOrder ? 'Free' : `₹${amountInr % 1 ? amountInr.toFixed(2) : amountInr}`, row);
    bump(maps.method, freeOrder ? 'free coupon' : (p.method || '(unknown)'), row);
    bump(maps.traffic, trafficKey(g), row);
    bump(maps.source, sourceKey(g), row);
    bump(maps.medium, (g.analytics && g.analytics.medium) || '(unknown)', row);
    bump(maps.landing, (g.analytics && g.analytics.landing) || '(unknown)', row);
    if (g.analytics && g.analytics.campaign) {
      withCampaign += 1;
      bump(maps.campaign, g.analytics.campaign, row);
    }
    if (g.analytics && g.analytics.type) withAttribution += 1;
    else missingAttribution += 1;

    let kind = 'Full price';
    if (freeOrder) kind = 'Free coupon';
    else if (p.coupon && p.coupon.code) kind = 'Coupon';
    else if (p.offer === 'exit') kind = 'Comeback offer';
    bump(maps.priceKind, kind, row);

    if (!g.contact) {
      contactGone += 1;
      ordersWithoutBuyerKey += 1;
    } else {
      contactKept += 1;
      const ph = phoneKey(g.contact);
      const em = emailKey(g.contact);
      if (ph) phone += 1;
      if (em) email += 1;
      if (ph && em) both += 1;
      if (!ph && !em) neither += 1;
      const key = ph || em;
      if (key) buyerOrders.set(key, (buyerOrders.get(key) || 0) + 1);
      else ordersWithoutBuyerKey += 1;
    }
  }

  let started = 0;
  let converted = 0;
  let abandoned = 0;
  let abandonedWithContact = 0;
  let abandonedNoContact = 0;
  for (const g of checkouts) {
    started += 1;
    if (isCompletedOrder(g)) converted += 1;
    else {
      abandoned += 1;
      const ph = phoneKey(g.contact);
      const em = emailKey(g.contact);
      if (ph || em) abandonedWithContact += 1;
      else abandonedNoContact += 1;
    }
  }

  const repeatBuyers = [...buyerOrders.values()].filter((n) => n > 1);
  const hours = Array.from({ length: 24 }, (_, hour) => {
    const key = String(hour).padStart(2, '0');
    const row = maps.hour.get(key) || { key, count: 0, paid: 0, free: 0, revenueInr: 0 };
    return { ...row, label: hourLabel(hour) };
  });
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((key) => {
    const row = maps.weekday.get(key) || { key, count: 0, paid: 0, free: 0, revenueInr: 0 };
    return { ...row, label: key };
  });

  const orders = paid + free;
  const netInr = Math.round((revenueInr - refundedInr) * 100) / 100;
  const report = {
    generatedAt: new Date(now).toISOString(),
    timeZone: 'Asia/Kolkata',
    range: { key: range, day: range === 'day' ? opts.day || '' : '', ...bounds },
    conversion: {
      pendingDays,
      clipped,
      from: convFrom,
      to: convTo,
      started,
      converted,
      paid: checkouts.filter((g) => isCompletedOrder(g) && !(isFreeOrder(g) || (g.payment && g.payment.provider === 'free'))).length,
      free: checkouts.filter((g) => isCompletedOrder(g) && (isFreeOrder(g) || (g.payment && g.payment.provider === 'free'))).length,
      abandoned,
      abandonedWithContact,
      abandonedNoContact,
      rate: pct(converted, started),
    },
    sales: {
      orders,
      paid,
      free,
      revenueInr: Math.round(revenueInr * 100) / 100,
      refundedInr: Math.round(refundedInr * 100) / 100,
      netInr,
      aovInr: paid ? Math.round((revenueInr / paid) * 100) / 100 : 0,
      opened,
      unopenedActive,
      openRate: pct(opened, orders),
      latePay,
      exitOffer,
      couponOrders,
      deleted,
      revoked,
    },
    capture: {
      contactKept,
      contactGone,
      phone,
      email,
      both,
      neither,
      phoneRate: pct(phone, contactKept),
      emailRate: pct(email, contactKept),
      neitherRate: pct(neither, contactKept),
      withAttribution,
      missingAttribution,
      attributionRate: pct(withAttribution, orders),
      withCampaign,
      testOrders,
      lowAmount,
    },
    buyers: {
      unique: buyerOrders.size,
      repeat: repeatBuyers.length,
      repeatOrders: repeatBuyers.reduce((s, n) => s + n, 0),
      ordersWithoutBuyerKey,
    },
    breakdowns: {
      traffic: ranked(maps.traffic),
      source: ranked(maps.source),
      medium: ranked(maps.medium),
      campaign: ranked(maps.campaign),
      landing: ranked(maps.landing),
      hour: hours,
      weekday: weekdays,
      lang: ranked(maps.lang),
      occasion: ranked(maps.occasion),
      amount: ranked(maps.amount, { limit: 16 }),
      method: ranked(maps.method),
      coupon: ranked(maps.coupon),
      priceKind: ranked(maps.priceKind),
    },
    notes: [],
    plays: [],
    brief: '',
  };

  report.notes = notesFor(report);
  report.plays = playsFor(report);
  report.brief = briefFor(report);
  return report;
}

function top(rows, skip = []) {
  return (rows || []).find((r) => r.count > 0 && !skip.includes(r.key)) || null;
}

function notesFor(r) {
  const notes = [
    'Sales use the payment day in India time, same as Orders.',
    `Checkout conversion uses the day Pay was pressed. Unpaid checkouts are kept for ${r.conversion.pendingDays} days, then deleted.`,
  ];
  if (r.conversion.clipped) {
    notes.push(`Conversion for this range uses ${r.conversion.from} to ${r.conversion.to}, the days unpaid checkouts still exist.`);
  }
  notes.push('Direct visits include apps that hide the referrer, such as WhatsApp and some Instagram browsers.');
  notes.push('A gift counts as opened when the correct PIN is first entered, including when the buyer checks it.');
  notes.push('Repeat buyers are matched by phone, or by email when no phone was left. Orders with neither are left out of that count.');
  return notes;
}

function playsFor(r) {
  const plays = [];
  const paid = r.sales.paid;
  const orders = r.sales.orders;
  const enough = paid >= 8;

  if (!orders && !r.conversion.started) {
    plays.push({
      tone: 'watch',
      title: 'No orders in this range',
      detail: 'Pick All or a wider date range. New sales and unpaid checkouts will show up here as they happen.',
    });
    return plays;
  }

  if (!enough) {
    plays.push({
      tone: 'watch',
      title: 'Small sample',
      detail: `${paid} paid order${paid === 1 ? '' : 's'} in this range. Treat the splits below as clues, and wait for a wider range before changing ad spend.`,
    });
  }

  const traffic = top(r.breakdowns.traffic, ['(unknown)']);
  if (traffic && enough) {
    plays.push({
      tone: 'do',
      title: `Put budget where sales already come from: ${labelTraffic(traffic.key)}`,
      detail: `${traffic.count} of ${orders} orders (${pct(traffic.count, orders)}%) arrived as ${labelTraffic(traffic.key)}. Keep that channel’s best ad sets running, and give new tests a smaller share.`,
    });
  }

  const source = top(r.breakdowns.source, ['(unknown)', '(none)']);
  if (source && enough) {
    plays.push({
      tone: 'do',
      title: `Main source: ${source.key}`,
      detail: `${source.count} orders came from ${source.key}. Name every new ad link with utm_source, utm_medium and utm_campaign so the next report can separate campaigns.`,
    });
  }

  const campaign = top(r.breakdowns.campaign);
  if (campaign) {
    plays.push({
      tone: 'do',
      title: `Best tagged campaign: ${campaign.key}`,
      detail: `${campaign.count} orders carry this campaign tag. Compare its cost in Ads Manager with these sales. Campaigns with clicks and no sales here need a new creative or a tighter audience.`,
    });
  } else if (orders) {
    plays.push({
      tone: 'fix',
      title: 'Add campaign names to ad links',
      detail: 'Sales have no utm_campaign value in this range. Add a short campaign name to every ad URL so this page can rank campaigns, not only channels.',
    });
  }

  const landing = top(r.breakdowns.landing, ['(unknown)']);
  if (landing && enough) {
    plays.push({
      tone: 'do',
      title: `Send ad traffic to ${landing.key}`,
      detail: `${landing.count} orders landed on ${landing.key}. Point new ads at the page that already turns visits into gifts, and test other pages with a small budget.`,
    });
  }

  const peakHours = [...r.breakdowns.hour].filter((h) => h.count > 0).sort((a, b) => b.count - a.count).slice(0, 3);
  if (peakHours.length && enough) {
    plays.push({
      tone: 'do',
      title: `Busiest hours: ${peakHours.map((h) => h.label).join(', ')} IST`,
      detail: 'Schedule prospecting ads to be live before these hours, and keep spend on through late evening if those hours stay busy. Gift buying here is often a same-night decision.',
    });
  }

  const peakDays = [...r.breakdowns.weekday].filter((d) => d.count > 0).sort((a, b) => b.count - a.count).slice(0, 3);
  if (peakDays.length && enough) {
    plays.push({
      tone: 'do',
      title: `Strongest days: ${peakDays.map((d) => d.label).join(', ')}`,
      detail: 'Raise daily budget on these days first. Recheck after two more weeks so one busy weekend does not set the whole plan.',
    });
  }

  const lang = top(r.breakdowns.lang);
  const otherLang = r.breakdowns.lang.find((x) => lang && x.key !== lang.key);
  if (lang && enough) {
    const otherShare = otherLang ? pct(otherLang.count, orders) : 0;
    plays.push({
      tone: otherShare < 15 ? 'do' : 'watch',
      title: `${lang.key} is the main gift language`,
      detail: otherLang
        ? `${lang.count} ${lang.key} gift${lang.count === 1 ? '' : 's'} and ${otherLang.count} ${otherLang.key} gift${otherLang.count === 1 ? '' : 's'}. Write the main ads in ${lang.key}. Keep a small ${otherLang.key} test if you want that audience.`
        : `Every gift in this range is ${lang.key}. Write ads in ${lang.key}.`,
    });
  }

  const occasion = top(r.breakdowns.occasion);
  const otherOccasion = r.breakdowns.occasion.find((x) => occasion && x.key !== occasion.key);
  if (occasion && enough) {
    plays.push({
      tone: 'do',
      title: `${occasion.key} gifts lead this range`,
      detail: otherOccasion
        ? `${occasion.count} ${occasion.key} and ${otherOccasion.count} ${otherOccasion.key}. Give the lead occasion the main creative, and send the other to its own landing page.`
        : `Every completed gift in this range is ${occasion.key}.`,
    });
  }
  const christmas = r.breakdowns.occasion.find((x) => x.key === 'Christmas');
  if (christmas && christmas.count && christmas.paid === 0) {
    plays.push({
      tone: 'watch',
      title: 'Christmas gifts in this range were free',
      detail: `${christmas.free} Christmas gift${christmas.free === 1 ? '' : 's'} completed, and none were paid. Treat Christmas ads as a separate test until paid Christmas orders show up.`,
    });
  }

  const paidPrices = r.breakdowns.amount.filter((x) => x.paid > 0 && x.key !== 'Free');
  if (paidPrices.length > 1 && enough) {
    plays.push({
      tone: 'watch',
      title: 'This range mixes more than one paid price',
      detail: `Paid orders landed at ${paidPrices.map((x) => x.key).join(', ')}. Compare a campaign inside one price period before you call it a winner or a loser.`,
    });
  }

  if (r.capture.neitherRate >= 30 && r.capture.contactKept >= 8) {
    plays.push({
      tone: 'fix',
      title: 'Ask for a phone or email at checkout',
      detail: `${r.capture.neither} of ${r.capture.contactKept} orders left neither phone nor email (${r.capture.neitherRate}%). Meta matching, receipts and support all work better when at least one contact is saved. Phone and email are optional today.`,
    });
  } else if (r.capture.contactKept && r.capture.phoneRate < 70) {
    plays.push({
      tone: 'fix',
      title: 'Phone capture is thin',
      detail: `${r.capture.phoneRate}% of orders with contact still on file have a phone number. UPI buyers in India usually have one; prompting for it improves support and ad matching.`,
    });
  }

  if (r.conversion.started >= 8) {
    plays.push({
      tone: r.conversion.rate < 40 ? 'fix' : 'watch',
      title: `Checkout conversion ${r.conversion.rate}%`,
      detail: `${r.conversion.converted} of ${r.conversion.started} checkouts started ${r.conversion.from} to ${r.conversion.to} became gifts. ${r.conversion.abandoned} are still unpaid. ${r.conversion.abandonedWithContact} of those left a phone or email.`,
    });
  }

  if (r.sales.exitOffer && paid) {
    plays.push({
      tone: 'watch',
      title: `${r.sales.exitOffer} paid with the comeback offer`,
      detail: 'These buyers left checkout and came back for the lower price. Keep the offer, and watch whether ads are attracting people who only buy after the discount.',
    });
  }

  if (r.capture.missingAttribution) {
    plays.push({
      tone: 'fix',
      title: `${r.capture.missingAttribution} orders have no traffic source`,
      detail: 'Older gifts, blocked storage, or a builder opened in a new tab can drop the landing note. New ads should still be tagged; unknown rows are not a channel.',
    });
  }

  if (r.capture.testOrders || r.capture.lowAmount) {
    plays.push({
      tone: 'watch',
      title: 'Check test-looking orders before you trust a spike',
      detail: `${r.capture.testOrders} order${r.capture.testOrders === 1 ? '' : 's'} look${r.capture.testOrders === 1 ? 's' : ''} like Meta preview or test coupons, and ${r.capture.lowAmount} paid ₹1 or less. Leave them out of campaign decisions if they were your own checks.`,
    });
  }

  if (r.sales.latePay) {
    plays.push({
      tone: 'watch',
      title: `${r.sales.latePay} payment${r.sales.latePay === 1 ? '' : 's'} landed after the checkout day`,
      detail: 'Sales here follow the payment day. Razorpay Orders filtered by created date can show those on the earlier day.',
    });
  }

  const direct = r.breakdowns.traffic.find((x) => x.key === 'direct');
  if (direct && orders && pct(direct.count, orders) >= 10) {
    plays.push({
      tone: 'watch',
      title: `${direct.count} orders look Direct`,
      detail: 'WhatsApp and some in-app browsers hide the referrer, so Direct is a mix of bookmarks, shares and hidden app traffic. Tagged ad links are the reliable way to credit a campaign.',
    });
  }

  if (r.buyers.repeat) {
    plays.push({
      tone: 'watch',
      title: `${r.buyers.repeat} repeat buyer${r.buyers.repeat === 1 ? '' : 's'}`,
      detail: `${r.buyers.repeatOrders} orders came from buyers who purchased more than once. The store is still mostly new buyers, so prospecting matters more than a loyalty campaign for now.`,
    });
  }

  if (r.sales.unopenedActive) {
    plays.push({
      tone: 'watch',
      title: `${r.sales.unopenedActive} active gift${r.sales.unopenedActive === 1 ? '' : 's'} not opened yet`,
      detail: 'Useful for support and refunds. Opening can be the buyer checking the link, so this is not a recipient-open rate.',
    });
  }

  return plays;
}

function labelTraffic(key) {
  return ({
    campaign: 'paid or tagged campaigns',
    search: 'search',
    social: 'social',
    referral: 'other websites',
    direct: 'direct visits',
    ai_assistant: 'AI assistants',
    '(unknown)': 'unknown source',
  })[key] || key;
}

function briefFor(r) {
  if (!r.sales.orders && !r.conversion.started) return 'No orders in this range yet.';
  const lines = [
    `Wishora campaign brief (${r.range.label}, India time)`,
    `Sales: ${r.sales.paid} paid, ${r.sales.free} free, net ₹${r.sales.netInr}.`,
    `Checkout conversion ${r.conversion.from} to ${r.conversion.to}: ${r.conversion.converted}/${r.conversion.started} (${r.conversion.rate}%).`,
  ];
  const traffic = top(r.breakdowns.traffic, ['(unknown)']);
  const source = top(r.breakdowns.source, ['(unknown)']);
  const landing = top(r.breakdowns.landing, ['(unknown)']);
  const lang = top(r.breakdowns.lang);
  const occasion = top(r.breakdowns.occasion);
  const hours = [...r.breakdowns.hour].sort((a, b) => b.count - a.count).filter((h) => h.count).slice(0, 3);
  if (traffic) lines.push(`Top channel: ${labelTraffic(traffic.key)} (${traffic.count}).`);
  if (source) lines.push(`Top source: ${source.key} (${source.count}).`);
  if (landing) lines.push(`Top landing page: ${landing.key} (${landing.count}).`);
  if (lang) lines.push(`Language: ${lang.key} (${lang.count}).`);
  if (occasion) lines.push(`Occasion: ${occasion.key} (${occasion.count}).`);
  if (hours.length) lines.push(`Peak hours IST: ${hours.map((h) => h.label).join(', ')}.`);
  lines.push(`Contact on file: phone ${r.capture.phoneRate}%, email ${r.capture.emailRate}%, neither ${r.capture.neitherRate}%.`);
  return lines.join('\n');
}
