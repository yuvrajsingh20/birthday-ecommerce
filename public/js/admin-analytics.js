/**
 * Analytics tab for the owner admin: sales, checkout conversion, capture quality and campaign plays.
 * The server sends aggregates only. This file never asks for gift content or buyer contact details.
 */
const RANGES = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'This month' },
];

const indiaToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

function money(n) {
  const v = Number(n) || 0;
  return `₹${v % 1 ? v.toFixed(2) : v}`;
}

function share(count, total) {
  if (!total) return '0%';
  return `${Math.round((count / total) * 1000) / 10}%`;
}

function kpi(h, label, value, hint) {
  return h('div', { class: 'admin-kpi' },
    h('p', { class: 'admin-kpi__label', text: label }),
    h('p', { class: 'admin-kpi__value', text: value }),
    hint ? h('p', { class: 'admin-kpi__hint', text: hint }) : null);
}

function barRows(h, rows, total, { hideZero = false } = {}) {
  const shown = hideZero ? rows.filter((r) => r.count) : rows;
  if (!shown.length) return h('p', { class: 'admin-muted', text: 'None in this range.' });
  const max = Math.max(1, ...shown.map((r) => r.count));
  return h('ul', { class: 'admin-bars' }, shown.map((r) => h('li', { class: 'admin-bar' },
    h('div', { class: 'admin-bar__meta' },
      h('span', { class: 'admin-bar__label', text: r.label || r.key }),
      h('span', { class: 'admin-bar__count', text: `${r.count} · ${share(r.count, total)}${r.revenueInr ? ` · ${money(r.revenueInr)}` : ''}` })),
    h('div', { class: 'admin-bar__track', attrs: { 'aria-hidden': 'true' } },
      h('span', { class: 'admin-bar__fill', style: { width: `${Math.max(4, Math.round((r.count / max) * 100))}%` } })))));
}

function section(h, title, ...body) {
  return h('section', { class: 'admin-stat' },
    h('h2', { class: 'admin-stat__title', text: title }),
    ...body);
}

function renderReport(h, data, copyText) {
  const sales = data.sales || {};
  const conv = data.conversion || {};
  const capture = data.capture || {};
  const buyers = data.buyers || {};
  const b = data.breakdowns || {};
  const orders = sales.orders || 0;

  return [
    h('div', { class: 'admin-kpis' },
      kpi(h, 'Paid', String(sales.paid || 0), `${sales.free || 0} free`),
      kpi(h, 'Net revenue', money(sales.netInr), sales.refundedInr ? `${money(sales.refundedInr)} refunded` : 'After refunds'),
      kpi(h, 'Average paid order', money(sales.aovInr), 'Free gifts left out'),
      kpi(h, 'Checkout conversion', `${conv.rate || 0}%`, `${conv.converted || 0} of ${conv.started || 0} checkouts`),
      kpi(h, 'Opened', `${sales.openRate || 0}%`, `${sales.unopenedActive || 0} active gifts still closed`),
      kpi(h, 'Repeat buyers', String(buyers.repeat || 0), `${buyers.unique || 0} buyers with a phone or email`)),

    section(h, 'Use this for campaigns',
      h('div', { class: 'admin-plays' }, (data.plays || []).map((p) => h('article', { class: ['admin-play', `is-${p.tone || 'watch'}`] },
        h('h3', { class: 'admin-play__title', text: p.title }),
        h('p', { class: 'admin-play__detail', text: p.detail })))),
      data.brief ? h('div', { class: 'admin-brief' },
        h('pre', { class: 'admin-brief__text', text: data.brief }),
        h('button', {
          class: 'btn btn--primary btn--sm admin-btn',
          type: 'button',
          text: 'Copy campaign brief',
          on: { click: () => copyText(data.brief, 'Campaign brief') },
        })) : null),

    section(h, 'What to capture better',
      h('div', { class: 'admin-kpis admin-kpis--compact' },
        kpi(h, 'Phone saved', `${capture.phoneRate || 0}%`, `${capture.phone || 0} orders`),
        kpi(h, 'Email saved', `${capture.emailRate || 0}%`, `${capture.email || 0} orders`),
        kpi(h, 'Neither phone nor email', `${capture.neitherRate || 0}%`, `${capture.neither || 0} orders`),
        kpi(h, 'Traffic source saved', `${capture.attributionRate || 0}%`, `${capture.missingAttribution || 0} missing`),
        kpi(h, 'Unpaid checkouts', String(conv.abandoned || 0), `${conv.abandonedWithContact || 0} left a contact`),
        kpi(h, 'Campaign tag saved', String(capture.withCampaign || 0), 'utm_campaign on the gift'))),

    h('div', { class: 'admin-statgrid' },
      section(h, 'Channel', barRows(h, b.traffic || [], orders)),
      section(h, 'Source', barRows(h, b.source || [], orders)),
      section(h, 'Landing page', barRows(h, b.landing || [], orders)),
      section(h, 'Campaign tag', barRows(h, b.campaign || [], orders)),
      section(h, 'Hour paid (India)', barRows(h, b.hour || [], orders, { hideZero: true })),
      section(h, 'Day paid', barRows(h, b.weekday || [], orders)),
      section(h, 'Language', barRows(h, b.lang || [], orders)),
      section(h, 'Occasion', barRows(h, b.occasion || [], orders)),
      section(h, 'Price paid', barRows(h, b.amount || [], orders)),
      section(h, 'How the price was set', barRows(h, b.priceKind || [], orders)),
      section(h, 'Payment method', barRows(h, b.method || [], orders)),
      section(h, 'Coupons', barRows(h, b.coupon || [], orders))),

    h('div', { class: 'admin-panel__intro' },
      ...(data.notes || []).map((note) => h('p', { class: 'admin-note', text: note }))),
  ];
}

export function analyticsView({ h, api, copyText, onAuthLost }) {
  let range = { key: 'all' };
  let started = false;
  const summary = h('p', { class: 'admin-summary', text: 'Sales, checkout conversion and campaign clues from your orders.' });
  const body = h('div', { class: 'admin-analytics' });
  const quickBtns = RANGES.map((r) => h('button', {
    class: 'btn btn--ghost btn--sm admin-btn admin-filter__btn',
    type: 'button',
    text: r.label,
    dataset: { range: r.key },
    on: { click: () => { dateInput.value = ''; setRange({ key: r.key }); } },
  }));
  const dateInput = h('input', {
    class: 'admin-filter__input',
    type: 'date',
    attrs: { 'aria-label': 'Pick a date', max: indiaToday() },
    on: { change: () => setRange(dateInput.value ? { key: 'day', day: dateInput.value } : { key: 'all' }) },
  });
  const dateField = h('label', { class: 'admin-filter__date' }, h('span', { text: 'Pick a date' }), dateInput);

  function markRange() {
    dateInput.max = indiaToday();
    for (const btn of quickBtns) {
      const on = btn.dataset.range === range.key;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    dateField.classList.toggle('is-active', range.key === 'day');
  }

  function setRange(next) {
    range = next;
    markRange();
    load();
  }

  async function load() {
    markRange();
    summary.textContent = 'Loading analytics…';
    body.replaceChildren();
    const q = new URLSearchParams({ range: range.key });
    if (range.key === 'day') q.set('day', range.day);
    try {
      const data = await api(`/api/admin/analytics?${q}`);
      const sales = data.sales || {};
      summary.textContent = range.key === 'all'
        ? `${sales.paid || 0} paid · ${sales.free || 0} free · ${money(sales.netInr)} net`
        : `${sales.paid || 0} paid · ${sales.free || 0} free · ${money(sales.netInr)} net · ${data.range && data.range.label ? data.range.label : ''}`;
      body.replaceChildren(...renderReport(h, data, copyText));
    } catch (err) {
      if (err.status === 401) {
        onAuthLost();
        return;
      }
      summary.textContent = 'Could not load analytics.';
      body.replaceChildren(h('div', { class: 'admin-empty' },
        h('p', { class: 'admin-empty__title', text: 'Analytics did not load' }),
        h('p', { class: 'admin-empty__text', text: 'Check your connection and try again.' }),
        h('button', { class: 'btn btn--ghost btn--sm admin-empty__btn', type: 'button', text: 'Try again', on: { click: () => load() } })));
    }
  }

  return {
    content: [
      h('div', { class: 'admin-panel__intro' },
        summary,
        h('p', { class: 'admin-note', text: 'Built from your gift records. Names, messages, photos, PINs, phones and emails stay off this page.' })),
      h('div', { class: 'admin-filter', attrs: { role: 'group', 'aria-label': 'Filter analytics by date' } }, ...quickBtns, dateField),
      body,
    ],
    show() {
      if (started) return;
      started = true;
      load();
    },
  };
}
