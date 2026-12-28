/**
 * Hidden owner admin at /secret (the footer © links there): log in, then three tabs.
 * Orders: one card per paid (or free-coupon) order with its gift link and, when a copy was saved,
 * its PIN, so a buyer who lost them can be given them again.
 * Analytics: sales, checkout conversion, capture gaps and campaign plays from the gift records.
 * Coupons: create, switch on/off, share and delete checkout coupon codes.
 * Credentials never live in this file; the server checks them and works out every price itself.
 */
import { h, fromHTML } from './core/dom.js';
import { CARDS } from './core/cards.js';
import { setBusy, toast } from './core/ui.js';
import { analyticsView } from './admin-analytics.js';

const TOKEN_KEY = 'wishora_admin_token';
export { ADMIN_PATH } from './admin-gate.js';

export const getToken = () => sessionStorage.getItem(TOKEN_KEY) || '';
export const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' };
  // Every POST carries a JSON body ({} when there is nothing to send): the server reads POST
  // bodies as JSON only.
  const payload = body != null ? body : method !== 'GET' ? {} : null;
  if (payload) headers['Content-Type'] = 'application/json';
  const auth = token || getToken();
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await fetch(path, { method, headers, body: payload ? JSON.stringify(payload) : undefined });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'request_failed');
    err.status = res.status;
    err.code = data && data.error;
    // Keep the server's extra fields (which form field was wrong, and why) for inline messages.
    err.data = data || {};
    err.field = data && data.field;
    err.reason = data && data.reason;
    throw err;
  }
  return data;
}

function money(n) {
  const v = Number(n) || 0;
  return `₹${v % 1 ? v.toFixed(2) : v}`;
}

function when(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

/** tel: target with the country code (10-digit numbers are Indian mobiles saved without +91). */
function phoneHref(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return `tel:+${digits.length === 10 ? `91${digits}` : digits}`;
}

function phoneLabel(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.startsWith('91') && digits.length === 12) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return digits ? `+${digits}` : null;
}

function field(label, name, { type = 'text', autocomplete = 'off', autofocus = false } = {}) {
  const input = h('input', {
    class: 'admin-input',
    type,
    name,
    autocomplete,
    required: true,
    attrs: autofocus ? { autofocus: '' } : {},
  });
  return h('label', { class: 'admin-field' },
    h('span', { class: 'admin-field__label', text: label }),
    input);
}

function eyeIcon({ slashed = false } = {}) {
  const slash = slashed
    ? '<line x1="4" y1="4" x2="20" y2="20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
    : '';
  return fromHTML(`<svg class="admin-pass-toggle__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M1.5 12s3.8-6.5 10.5-6.5S22.5 12 22.5 12s-3.8 6.5-10.5 6.5S1.5 12 1.5 12Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/>
    ${slash}
  </svg>`);
}

export function loginForm(onSubmit) {
  const err = h('p', { class: 'admin-error', attrs: { hidden: '' } });
  const idField = field('Admin ID', 'id', { autocomplete: 'username', autofocus: true });
  const passField = field('Password', 'password', { type: 'password', autocomplete: 'current-password' });
  const passInput = passField.querySelector('input');
  const passToggle = h('button', {
    class: 'admin-pass-toggle',
    type: 'button',
    attrs: {
      'aria-label': 'Show password',
      'aria-pressed': 'false',
      title: 'Show password',
    },
    on: {
      click: () => {
        const isVisible = passInput.type === 'text';
        passInput.type = isVisible ? 'password' : 'text';
        passToggle.setAttribute('aria-label', isVisible ? 'Show password' : 'Hide password');
        passToggle.setAttribute('title', isVisible ? 'Show password' : 'Hide password');
        passToggle.setAttribute('aria-pressed', String(!isVisible));
        passToggle.replaceChildren(eyeIcon({ slashed: !isVisible }));
      },
    },
  }, eyeIcon());
  // Move the input into a wrap after creating it — do not pass the live input as a
  // child of a node that then replaces it (HierarchyRequestError).
  const passWrap = h('div', { class: 'admin-input-wrap' });
  passInput.replaceWith(passWrap);
  passWrap.append(passInput, passToggle);
  const submit = h('button', { class: 'btn btn--primary btn--block', type: 'submit', text: 'Log in' });
  return h('form', { class: 'admin-form', on: { submit: async (e) => {
    e.preventDefault();
    err.hidden = true;
    setBusy(submit, true);
    try {
      await onSubmit({
        id: idField.querySelector('input').value.trim(),
        password: passField.querySelector('input').value,
      });
    } catch (ex) {
      err.textContent = ex.code === 'invalid_credentials' ? 'Wrong ID or password.'
        : ex.code === 'admin_unavailable' ? 'Admin login is not configured on this server.'
          : ex.code === 'rate_limited' ? 'Too many tries. Wait a bit and try again.'
            : 'Could not log in. Try again.';
      err.hidden = false;
    } finally {
      setBusy(submit, false);
    }
  } } },
  h('p', { class: 'admin-lead', text: 'Owner login' }),
  idField,
  passField,
  err,
  submit);
}

/* ------------------------------------------------------------------ order cards */

/** Copy with the async Clipboard API, falling back to a hidden textarea (older browsers, http). */
function legacyCopy(text) {
  const area = h('textarea', { attrs: { readonly: '', 'aria-hidden': 'true' }, style: { position: 'fixed', top: '-1000px', opacity: '0' } });
  area.value = text;
  document.body.append(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  if (!ok) throw new Error('copy_failed');
}

async function copyText(text, what) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); } catch { legacyCopy(text); }
    } else {
      legacyCopy(text);
    }
    toast(`${what} copied`);
  } catch {
    toast('Could not copy. Try again, or use Show and copy it by hand.');
  }
}

const smallBtn = (text, onClick, { primary = false } = {}) => h('button', {
  class: ['btn', primary ? 'btn--primary' : 'btn--ghost', 'btn--sm', 'admin-btn'],
  type: 'button',
  text,
  on: { click: onClick },
});

/** One labelled line of a card: "Gift link | wishora.store/g/… [Copy] [Open]". */
function cardRow(label, ...value) {
  return h('div', { class: 'admin-order__row' },
    h('dt', { class: 'admin-order__label', text: label }),
    h('dd', { class: 'admin-order__value' }, ...value));
}

const dash = () => h('span', { class: 'admin-muted', text: '—' });

const CLOSED_NOTE = {
  expired: 'The link has expired and no longer opens.',
  deleted: 'The gift was deleted. The link no longer opens.',
  revoked: 'The gift was cancelled and refunded. The link no longer opens.',
};

function linkValue(p) {
  const shown = String(p.link || '').replace(/^https?:\/\//, '');
  return [
    h('span', { class: 'admin-order__link', text: shown }),
    h('span', { class: 'admin-order__actions' },
      smallBtn('Copy', () => copyText(p.link, 'Link')),
      h('a', {
        class: 'btn btn--ghost btn--sm admin-btn',
        href: p.link,
        target: '_blank',
        rel: 'noopener noreferrer',
        text: 'Open',
      })),
    p.status !== 'active' ? h('p', { class: 'admin-order__note', text: CLOSED_NOTE[p.status] || 'The link no longer opens.' }) : null,
  ];
}

function pinValue(p) {
  const pin = p.pin || { state: 'gone' };
  if (pin.state === 'not_saved') return [h('span', { class: 'admin-muted', text: 'Not saved (ordered before PIN saving started)' })];
  if (pin.state === 'unreadable') return [h('span', { class: 'admin-muted', text: 'Saved, but this server can’t read it (the admin session secret was changed)' })];
  if (pin.state === 'none') return [h('span', { class: 'admin-muted', text: 'No PIN: every guest opens it with the link' })];
  if (pin.state !== 'saved') return [dash()];

  const masked = '•'.repeat(pin.length || pin.value.length);
  const code = h('code', { class: 'admin-pin', text: masked });
  let shown = false;
  const toggle = smallBtn('Show', () => {
    shown = !shown;
    code.textContent = shown ? pin.value : masked;
    toggle.textContent = shown ? 'Hide' : 'Show';
    toggle.setAttribute('aria-pressed', String(shown));
  });
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-label', 'Show or hide the PIN');
  return [
    code,
    h('span', { class: 'admin-order__actions' },
      toggle,
      smallBtn('Copy', () => copyText(pin.value, 'PIN'))),
    h('span', { class: 'admin-order__actions admin-order__actions--block' },
      smallBtn('Copy link + PIN', () => copyText(`Gift link: ${p.link}\nPIN: ${pin.value}`, 'Link and PIN'), { primary: true })),
  ];
}

/** "Coupon WISH20" on an order that used a code (taken from the gift, so it outlives the coupon). */
function couponTag(code) {
  return h('span', { class: 'admin-tag' }, 'Coupon ', h('code', { text: code }));
}

/** True when the buyer started checkout on a different calendar day than they paid. */
function paidOnLaterDay(p) {
  if (!p.paidAt || !p.createdAt || p.free) return false;
  try {
    return dayKey(new Date(p.paidAt)) !== dayKey(new Date(p.createdAt));
  } catch {
    return false;
  }
}

function orderCard(p) {
  const phone = phoneLabel(p.phone);
  const refs = [p.paymentId, p.orderId].filter(Boolean);
  const foot = [p.invoiceNo, p.method || p.provider].filter(Boolean).join(' · ');
  const latePay = paidOnLaterDay(p);
  return h('li', { class: 'admin-order' },
    h('div', { class: 'admin-order__head' },
      h('div', { class: 'admin-order__title' },
        // A free-coupon order took no money: "Free" says so where "₹0" would look like a fault.
        h('strong', { class: 'admin-order__amount', text: p.free ? 'Free' : money(p.amountInr) }),
        h('span', { class: ['admin-badge', `is-${p.status}`], text: p.status }),
        p.occasion === 'christmas' ? h('span', { class: 'admin-tag', text: 'Christmas' }) : p.occasion === 'recap' ? h('span', { class: 'admin-tag', text: 'Yearly recap' }) : p.occasion === 'mixtape' ? h('span', { class: 'admin-tag', text: 'Mixtape recap' }) : CARDS[p.occasion] ? h('span', { class: 'admin-tag', text: CARDS[p.occasion].name }) : null,
        p.coupon && p.coupon.code ? couponTag(p.coupon.code) : null),
      h('span', { class: 'admin-order__when', text: when(p.paidAt || p.createdAt) })),
    latePay ? h('p', {
      class: 'admin-order__note',
      text: `Checkout started ${when(p.createdAt)} — in Razorpay this order sits under that day, not under the paid day. Match with Payments (${p.paymentId || 'pay_…'}).`,
    }) : null,
    h('dl', { class: 'admin-order__rows' },
      cardRow('Gift link', ...linkValue(p)),
      cardRow('PIN', ...pinValue(p)),
      cardRow('Phone', phone
        ? h('a', { href: phoneHref(p.phone), text: phone })
        : dash()),
      cardRow('Email', p.email
        ? h('a', { class: 'admin-order__email', href: `mailto:${p.email}`, text: p.email })
        : dash())),
    (foot || refs.length) ? h('p', { class: 'admin-order__foot' },
      foot ? h('span', { text: foot }) : null,
      ...refs.map((id) => h('code', { text: id }))) : null);
}

/* ------------------------------------------------------------------ date filter */

/** 'YYYY-MM-DD' of a Date in this browser's time zone (the same zone the card times are shown in). */
function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rowDay(p) {
  const iso = p.paidAt || p.createdAt;
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : dayKey(d);
}

function keyDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** '12 Dec 2026' for a day key (built from parts: browsers differ on en-IN's commas). */
function shortDay(key) {
  const d = keyDate(key);
  return `${d.getDate()} ${d.toLocaleDateString('en-IN', { month: 'short' })} ${d.getFullYear()}`;
}

/** 'Sat, 12 Dec 2026' for a day key. */
function longDay(key) {
  return `${keyDate(key).toLocaleDateString('en-IN', { weekday: 'short' })}, ${shortDay(key)}`;
}

/** Today, yesterday, a week back and the 1st of this month, as day keys. */
function calendarKeys() {
  const now = new Date();
  const back = (n) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  return { today: back(0), yesterday: back(1), weekStart: back(6), monthStart: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)) };
}

const QUICK_RANGES = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'This month' },
];

/** Does an order made on `day` fall in the chosen range? (`all` also keeps orders with no date.) */
function inRange(day, range, k) {
  if (range.key === 'all') return true;
  if (!day) return false;
  switch (range.key) {
    case 'today': return day === k.today;
    case 'yesterday': return day === k.yesterday;
    case 'week': return day >= k.weekStart && day <= k.today;
    case 'month': return day >= k.monthStart && day <= k.today;
    case 'day': return day === range.day;
    default: return true;
  }
}

function rangeLabel(range) {
  if (range.key === 'day') return `on ${longDay(range.day)}`;
  const quick = QUICK_RANGES.find((r) => r.key === range.key);
  return quick ? quick.label.toLowerCase() : '';
}

function totalOf(rows) {
  return rows.reduce((sum, r) => sum + (Number(r.amountInr) || 0), 0);
}

/** "12 paid · ₹948", or "12 paid · 2 free · ₹948" once free-coupon orders are among them. */
function countPaid(rows) {
  const free = rows.filter((r) => r.free).length;
  const counts = free ? `${rows.length - free} paid · ${free} free` : `${rows.length} paid`;
  return `${counts} · ${money(totalOf(rows))}`;
}

/** Rows (already newest first) split into one group per day, in the same order. */
function groupByDay(rows) {
  const groups = [];
  let current = null;
  for (const p of rows) {
    const day = rowDay(p);
    if (!current || current.day !== day) {
      current = { day, rows: [] };
      groups.push(current);
    }
    current.rows.push(p);
  }
  return groups;
}

function dayHeading(day, k) {
  if (!day) return 'Date unknown';
  if (day === k.today) return `Today · ${longDay(day)}`;
  if (day === k.yesterday) return `Yesterday · ${longDay(day)}`;
  return longDay(day);
}

function daySection(group, k) {
  return h('section', { class: 'admin-day' },
    h('h2', { class: 'admin-day__head' },
      h('span', { class: 'admin-day__title', text: dayHeading(group.day, k) }),
      h('span', { class: 'admin-day__meta', text: countPaid(group.rows) })),
    h('ul', { class: 'admin-orders' }, group.rows.map(orderCard)));
}

/** The Orders tab: summary, date filter and one section per day (or the "no payments yet" state). */
function ordersView(rows) {
  const summary = h('p', { class: 'admin-summary' });

  if (!rows.length) {
    summary.textContent = 'Waiting for live payments';
    return [
      h('div', { class: 'admin-panel__intro' }, summary),
      h('div', { class: 'admin-empty' },
        h('p', { class: 'admin-empty__title', text: 'No payments yet' }),
        h('p', { class: 'admin-empty__text', text: 'Real Razorpay payments will show up here once checkout is live.' })),
    ];
  }

  let range = { key: 'all' };
  const results = h('div', { class: 'admin-days' });

  const quickBtns = QUICK_RANGES.map((r) => {
    const btn = h('button', {
      class: 'btn btn--ghost btn--sm admin-btn admin-filter__btn',
      type: 'button',
      text: r.label,
      on: { click: () => { dateInput.value = ''; setRange({ key: r.key }); } },
    });
    btn.dataset.range = r.key;
    return btn;
  });

  const days = rows.map(rowDay).filter(Boolean).sort();
  const dateInput = h('input', {
    class: 'admin-filter__input',
    type: 'date',
    attrs: { 'aria-label': 'Pick a date', min: days[0] || null, max: calendarKeys().today },
    on: { change: () => setRange(dateInput.value ? { key: 'day', day: dateInput.value } : { key: 'all' }) },
  });
  const dateField = h('label', { class: 'admin-filter__date' },
    h('span', { text: 'Pick a date' }),
    dateInput);

  function setRange(next) {
    range = next;
    render();
  }

  function render() {
    // Worked out on every change, so "Today" stays right on a page left open past midnight.
    const k = calendarKeys();
    dateInput.max = k.today;
    for (const btn of quickBtns) {
      const on = btn.dataset.range === range.key;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    dateField.classList.toggle('is-active', range.key === 'day');

    const shown = rows.filter((p) => inRange(rowDay(p), range, k));
    summary.textContent = range.key === 'all'
      ? `${countPaid(shown)} total`
      : `${countPaid(shown)} ${rangeLabel(range)}`;

    results.replaceChildren(...(shown.length
      ? groupByDay(shown).map((g) => daySection(g, k))
      : [h('div', { class: 'admin-empty' },
        h('p', { class: 'admin-empty__title', text: 'No orders on these dates' }),
        h('p', { class: 'admin-empty__text', text: 'Pick another date, or show every order.' }),
        h('button', {
          class: 'btn btn--ghost btn--sm admin-empty__btn',
          type: 'button',
          text: 'Show all',
          on: { click: () => { dateInput.value = ''; setRange({ key: 'all' }); } },
        }))]));
  }

  render();

  return [
    h('div', { class: 'admin-panel__intro' },
      summary,
      h('p', { class: 'admin-note', text: 'Days here are by payment time. In Razorpay, reconcile with Payments (pay_… ids) — Orders filtered by created date can miss a checkout started the day before.' }),
      h('p', { class: 'admin-note', text: 'Don’t type a customer’s PIN on their link yourself: that counts as opening the gift, and an opened gift can’t be cancelled for a refund.' })),
    h('div', { class: 'admin-filter', attrs: { role: 'group', 'aria-label': 'Filter orders by date' } },
      ...quickBtns,
      dateField),
    results,
  ];
}

/* ------------------------------------------------------------------ tabs */

/** The tab the address bar asks for: #analytics, #coupons, or Orders. */
const tabFromHash = () => (location.hash === '#coupons' ? 'coupons' : location.hash === '#analytics' ? 'analytics' : 'orders');

/**
 * Orders | Coupons tabs (WAI-ARIA tabs pattern, selection follows focus): Left/Right/Home/End move
 * between tabs. The chosen tab lives in the address bar (#coupons), so a reload or a bookmark opens
 * the same tab. Items: { key, label, content, onShow }; the first item is the default tab.
 */
function tabsView(items) {
  const tabs = items.map((it) => h('button', {
    class: 'admin-tab',
    type: 'button',
    id: `admin-tab-${it.key}`,
    text: it.label,
    attrs: { role: 'tab', 'aria-controls': `admin-tabpanel-${it.key}` },
    on: { click: () => select(it.key) },
  }));
  const panels = items.map((it) => h('div', {
    class: 'admin-tabpanel',
    id: `admin-tabpanel-${it.key}`,
    // Focusable: the Orders panel starts with plain text, so Tab from the tab lands on the panel.
    attrs: { role: 'tabpanel', 'aria-labelledby': `admin-tab-${it.key}`, tabindex: '0' },
  }, it.content));
  const list = h('div', {
    class: 'admin-tabs',
    attrs: { role: 'tablist', 'aria-label': 'Admin sections' },
    on: {
      keydown: (e) => {
        const i = tabs.indexOf(e.target);
        if (i < 0) return;
        const last = tabs.length - 1;
        const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(items[to].key, { focus: true });
      },
    },
  }, tabs);

  function select(key, { focus = false } = {}) {
    const index = Math.max(0, items.findIndex((it) => it.key === key));
    items.forEach((it, i) => {
      tabs[i].setAttribute('aria-selected', String(i === index));
      tabs[i].tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (focus) tabs[index].focus();
    // replaceState, not `location.hash =`: no history entry per click and no jump to an element id.
    const hash = index ? `#${items[index].key}` : '';
    if (location.hash !== hash) history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
    if (items[index].onShow) items[index].onShow();
  }

  // A typed or pasted #coupons switches tabs too, while this view is on screen.
  const onHash = () => {
    if (!list.isConnected) { window.removeEventListener('hashchange', onHash); return; }
    select(tabFromHash());
  };
  window.addEventListener('hashchange', onHash);

  select(tabFromHash());
  return [list, ...panels];
}

/* ------------------------------------------------------------------ coupons */

const COUPON_STATUS = { live: 'Live', off: 'Off', expired: 'Expired', used_up: 'Used up' };
const COUPONS_UNAVAILABLE = 'Coupons aren’t set up on this server yet (database table missing).';

/** Today in India as 'YYYY-MM-DD': coupon end dates are India dates, whatever this browser's zone. */
const indiaToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

/** The links that apply the code for the buyer, for a birthday gift or a Christmas one. */
const couponLink = (code, page = '/birthday') => `${location.origin}${page}?coupon=${encodeURIComponent(code)}`;

/** The server's rule: case doesn't matter and spaces/dashes don't count; then 3–20 letters or digits. */
const normalizeCode = (raw) => String(raw ?? '').trim().toUpperCase().replace(/[\s-]+/g, '');
const isCode = (code) => /^[A-Z0-9]{3,20}$/.test(code);

/** A whole number typed in a box: '' → null, digits → the number, anything else → NaN. */
function wholeNumber(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  return /^\d+$/.test(s) ? Number(s) : NaN;
}

/** Keep only digits in a number box (it is type=text, so the keyboard can't be trusted). */
function digitsOnly(input) {
  const clean = input.value.replace(/\D+/g, '');
  if (clean !== input.value) input.value = clean;
}

/** What to tell the owner about a bad field; the browser's checks and the server's 400s share these. */
function fieldMessage(name, reason, priceInr) {
  switch (name) {
    case 'code': return reason === 'taken' ? 'That code already exists' : 'Use 3–20 letters or digits (A–Z, 0–9).';
    case 'kind': return 'Choose ₹ off or Free (₹0).';
    case 'amountInr': return reason === 'too_big'
      ? `Must be less than ${money(priceInr)}. For a ₹0 gift, choose Free (₹0).`
      : `Enter whole rupees from 1 to ${priceInr - 1}.`;
    case 'maxUses': return 'Leave it blank for no limit, or enter a whole number from 1 to 1,000,000.';
    case 'endsOn': return 'Pick today or a later date (India time), or leave it blank.';
    default: return 'Check this and try again.';
  }
}

function couponOffer(c) {
  return c.kind === 'free' ? 'Free (₹0)' : `${money(c.amountInr)} off → ${money(c.finalInr)}`;
}

/** "Used 12 / 50 · Ends 31 Dec 2026". Paid orders always count, so "Used 52 / 50" is shown as is. */
function couponUsage(c) {
  const used = Number(c.usedCount) || 0;
  const uses = c.maxUses == null ? `Used ${used}` : `Used ${used} / ${c.maxUses}`;
  const ends = c.endsOn ? `${c.status === 'expired' ? 'Ended' : 'Ends'} ${shortDay(c.endsOn)}` : 'No end date';
  return `${uses} · ${ends}`;
}

/** One coupon: code + status, offer, uses and end date, then the on/off switch, Copy link and Delete. */
function couponCard(c, { onToggle, onDelete }) {
  const codeId = `admin-coupon-card-${c.code}`;
  // The label stays "Active" (the track shows on/off); the code is the description, so a screen
  // reader says "Active, switch, on, WISH20".
  const toggle = h('button', {
    class: 'admin-switch',
    type: 'button',
    attrs: { role: 'switch', 'aria-checked': String(Boolean(c.active)), 'aria-describedby': codeId },
    on: { click: () => onToggle(c, card, toggle) },
  },
  h('span', { class: 'admin-switch__track', attrs: { 'aria-hidden': 'true' } }),
  h('span', { text: 'Active' }));
  const copy = smallBtn('Copy link', () => copyText(couponLink(c.code), 'Link'));
  copy.setAttribute('aria-label', `Copy link for ${c.code}`);
  const copyChristmas = smallBtn('Copy Christmas link', () => copyText(couponLink(c.code, '/christmas'), 'Christmas link'));
  copyChristmas.setAttribute('aria-label', `Copy Christmas link for ${c.code}`);
  const del = smallBtn('Delete', () => onDelete(c, card, del));
  del.classList.add('admin-btn--danger');
  del.setAttribute('aria-label', `Delete ${c.code}`);
  const card = h('li', { class: 'admin-order admin-coupon' },
    h('div', { class: 'admin-order__head' },
      h('div', { class: 'admin-order__title' },
        h('code', { class: 'admin-coupon__code', id: codeId, text: c.code }),
        h('span', {
          class: ['admin-badge', `is-${String(c.status || '').replace(/_/g, '-')}`],
          text: COUPON_STATUS[c.status] || c.status || '',
        })),
      toggle),
    h('p', { class: 'admin-coupon__offer', text: couponOffer(c) }),
    h('p', { class: 'admin-coupon__meta', text: couponUsage(c) }),
    h('div', { class: 'admin-order__actions' }, copy, copyChristmas, del));
  return card;
}

/** One form field: label, input, an optional hint and an inline error line (empty until needed). */
function formField(label, input, hint) {
  const hintEl = hint ? h('p', { class: 'admin-field__hint', id: `${input.id}-hint`, text: hint }) : null;
  const error = h('p', { class: 'admin-field__error', id: `${input.id}-error`, hidden: true });
  input.setAttribute('aria-describedby', [hintEl && hintEl.id, error.id].filter(Boolean).join(' '));
  return {
    el: h('div', { class: 'admin-field' },
      h('label', { class: 'admin-field__label', for: input.id, text: label }),
      input, hintEl, error),
    error,
  };
}

/**
 * The "+ New coupon" form. The browser checks what it can so most slips never leave the page; the
 * server checks everything again and works out the price, and its field errors are shown in place.
 */
function couponForm({ getPrice, onCreated, onCancel, failure }) {
  const code = h('input', {
    class: 'admin-input admin-input--code',
    type: 'text',
    id: 'admin-coupon-code',
    name: 'code',
    autocomplete: 'off',
    autocapitalize: 'characters',
    placeholder: 'WISH20',
    attrs: { spellcheck: 'false', enterkeyhint: 'next' },
    on: {
      // Not mid-composition: rewriting the value then garbles words on Android keyboards.
      input: (e) => { if (!e.isComposing) tidyCode(); },
      compositionend: () => tidyCode(),
    },
  });
  const amount = h('input', {
    class: 'admin-input admin-input--amount',
    type: 'text',
    id: 'admin-coupon-amount',
    name: 'amountInr',
    inputmode: 'numeric',
    autocomplete: 'off',
    placeholder: '20',
    attrs: { 'aria-label': 'Rupees off' },
    on: { input: () => digitsOnly(amount) },
  });
  const maxUses = h('input', {
    class: 'admin-input',
    type: 'text',
    id: 'admin-coupon-max',
    name: 'maxUses',
    inputmode: 'numeric',
    autocomplete: 'off',
    placeholder: 'No limit',
    on: { input: () => digitsOnly(maxUses) },
  });
  const endsOn = h('input', { class: 'admin-input', type: 'date', id: 'admin-coupon-ends', name: 'endsOn' });

  const radio = (value, label) => {
    const input = h('input', { class: 'admin-radio__input', type: 'radio', name: 'kind', value, attrs: { checked: value === 'flat' } });
    return { input, el: h('label', { class: 'admin-radio' }, input, h('span', { text: label })) };
  };
  const flat = radio('flat', '₹ off');
  const free = radio('free', 'Free (₹0)');
  const amountError = h('p', { class: 'admin-field__error', id: 'admin-coupon-amount-error', hidden: true });
  amount.setAttribute('aria-describedby', amountError.id);

  const codeField = formField('Code', code, '3–20 letters or digits. Buyers can type it in any case.');
  const maxField = formField('Max uses (optional)', maxUses, 'Blank = no limit.');
  const endsField = formField('Ends on (optional)', endsOn, 'Last day it works, India time. Blank = no end date.');

  const preview = h('p', { class: 'admin-coupon-form__preview' });
  const warn = h('p', { class: 'admin-warn', hidden: true, text: 'Anyone with this code can make free gifts until you switch it off.' });
  const formError = h('p', { class: 'admin-error admin-coupon-form__wide', hidden: true, attrs: { role: 'alert' } });
  const create = h('button', { class: 'btn btn--primary btn--sm', type: 'submit', text: 'Create coupon' });

  const fields = {
    code: { input: code, error: codeField.error },
    kind: { input: flat.input, error: amountError },
    amountInr: { input: amount, error: amountError },
    maxUses: { input: maxUses, error: maxField.error },
    endsOn: { input: endsOn, error: endsField.error },
  };

  const el = h('form', {
    class: 'admin-coupon-form',
    id: 'admin-coupon-form',
    hidden: true,
    attrs: { novalidate: true, 'aria-label': 'New coupon' },
    on: {
      submit: (e) => { e.preventDefault(); submit(); },
      input: (e) => edited(e.target),
      change: (e) => edited(e.target),
    },
  },
  codeField.el,
  h('fieldset', { class: 'admin-offer' },
    h('legend', { class: 'admin-field__label', text: 'Offer' }),
    h('div', { class: 'admin-offer__row' }, flat.el, amount),
    h('div', { class: 'admin-offer__row' }, free.el),
    amountError),
  maxField.el,
  endsField.el,
  h('div', { class: 'admin-coupon-form__wide', attrs: { 'aria-live': 'polite' } }, preview, warn),
  formError,
  h('div', { class: 'admin-coupon-form__wide admin-coupon-form__actions' },
    create,
    h('button', { class: 'btn btn--ghost btn--sm', type: 'button', text: 'Cancel', on: { click: () => { reset(); onCancel(); } } })));

  /** Upper-case and drop spaces/dashes as the owner types, keeping the caret where it was. */
  function tidyCode() {
    const raw = code.value;
    const clean = normalizeCode(raw);
    if (clean === raw) return;
    const caret = normalizeCode(raw.slice(0, code.selectionStart ?? raw.length)).length;
    code.value = clean;
    if (document.activeElement === code) code.setSelectionRange(caret, caret);
  }

  function clearError(name) {
    const f = fields[name];
    if (!f) return;
    f.error.textContent = ''; // emptied as well: aria-describedby still reads hidden text
    f.error.hidden = true;
    f.input.removeAttribute('aria-invalid');
  }

  function clearErrors() {
    for (const name of Object.keys(fields)) clearError(name);
    formError.textContent = '';
    formError.hidden = true;
  }

  /** Show one field's problem in place and put the cursor there. */
  function fail(name, reason) {
    const f = fields[name];
    f.error.textContent = fieldMessage(name, reason, getPrice());
    f.error.hidden = false;
    f.input.setAttribute('aria-invalid', 'true');
    f.input.focus();
  }

  function edited(target) {
    const name = target && target.name;
    // The offer's two inputs share one error line.
    if (name === 'kind' || name === 'amountInr') { clearError('kind'); clearError('amountInr'); }
    else clearError(name);
    sync();
  }

  /** Amount box on/off, the "Buyer pays" preview and the free-code warning, from the current values. */
  function sync() {
    const isFree = free.input.checked;
    const price = getPrice();
    const off = wholeNumber(amount.value);
    amount.disabled = isFree;
    preview.textContent = isFree ? 'Buyer pays ₹0 (free)'
      : Number.isInteger(off) && off >= 1 && off < price ? `Buyer pays ${money(price - off)}`
        : `Enter ₹1–₹${price - 1} off to see what the buyer pays.`;
    // Allowed, but a free code with no limit and no end date is an open door: say so.
    warn.hidden = !(isFree && !maxUses.value.trim() && !endsOn.value);
  }

  function values() {
    const kind = free.input.checked ? 'free' : 'flat';
    return {
      code: normalizeCode(code.value),
      kind,
      amountInr: kind === 'flat' ? wholeNumber(amount.value) : 0,
      maxUses: wholeNumber(maxUses.value),
      endsOn: endsOn.value || null,
    };
  }

  /** The first problem the browser can see, as [field, reason], or null (same limits as the server). */
  function problem(v) {
    if (!isCode(v.code)) return ['code', 'format'];
    if (v.kind === 'flat') {
      if (!Number.isInteger(v.amountInr) || v.amountInr < 1) return ['amountInr', 'invalid'];
      if (v.amountInr >= getPrice()) return ['amountInr', 'too_big'];
    }
    if (v.maxUses !== null && !(Number.isInteger(v.maxUses) && v.maxUses >= 1 && v.maxUses <= 1000000)) return ['maxUses', 'invalid'];
    if (v.endsOn && !(/^\d{4}-\d{2}-\d{2}$/.test(v.endsOn) && v.endsOn >= indiaToday())) return ['endsOn', 'past'];
    return null;
  }

  async function submit() {
    if (create.disabled) return;
    clearErrors();
    const v = values();
    code.value = v.code; // show the code exactly as buyers will type it
    const bad = problem(v);
    if (bad) { fail(...bad); return; }
    setBusy(create, true);
    try {
      const data = await api('/api/admin/coupons', { method: 'POST', body: v });
      reset();
      onCreated(data.coupon);
    } catch (err) {
      if (err.code === 'code_taken') fail('code', 'taken');
      else if (err.code === 'invalid' && fields[err.field]) fail(err.field, err.reason);
      else {
        const msg = failure(err, 'Could not create the coupon. Try again.');
        if (msg) { formError.hidden = false; formError.textContent = msg; }
      }
    } finally {
      setBusy(create, false);
    }
  }

  function reset() {
    el.reset();
    clearErrors();
    sync();
  }

  return {
    el,
    /** On open: today (India) is the earliest end date, and the preview uses the loaded price. */
    open() {
      endsOn.min = indiaToday();
      sync();
      code.focus();
    },
  };
}

/** The Coupons tab: list (fetched the first time the tab opens), "+ New coupon" form, card actions. */
function couponsView({ onAuthLost }) {
  let priceInr = 0;
  let coupons = [];
  let started = false;

  /** Words for a failed request, or null after a 401 (the login form takes over). */
  function failure(err, fallback) {
    if (err.status === 401) { onAuthLost(); return null; }
    if (err.code === 'coupons_unavailable') return COUPONS_UNAVAILABLE;
    if (err.code === 'rate_limited') return 'Too many requests. Wait a bit and try again.';
    return fallback;
  }

  const list = h('div', { class: 'admin-coupons__list' });
  const form = couponForm({
    getPrice: () => priceInr,
    failure,
    onCancel: () => setFormOpen(false),
    onCreated: (c) => {
      coupons = [c, ...coupons.filter((x) => x.code !== c.code)];
      renderList();
      setFormOpen(false);
      toast(`${c.code} created`);
    },
  });
  const newBtn = h('button', {
    class: 'btn btn--primary btn--sm',
    type: 'button',
    text: '+ New coupon',
    disabled: true, // until the list, and the price the preview needs, has loaded
    attrs: { 'aria-expanded': 'false', 'aria-controls': form.el.id },
    on: { click: () => setFormOpen(form.el.hidden) },
  });

  function setFormOpen(open) {
    form.el.hidden = !open;
    newBtn.setAttribute('aria-expanded', String(open));
    if (open) form.open();
    else newBtn.focus();
  }

  const actions = {
    async onToggle(c, card, toggle) {
      setBusy(toggle, true);
      try {
        const { coupon } = await api(`/api/admin/coupons/${encodeURIComponent(c.code)}/state`, { method: 'POST', body: { active: !c.active } });
        coupons = coupons.map((x) => (x.code === coupon.code ? coupon : x));
        const next = couponCard(coupon, actions);
        card.replaceWith(next);
        next.querySelector('[role="switch"]').focus();
        toast(`${coupon.code} switched ${coupon.active ? 'on' : 'off'}`);
      } catch (err) {
        setBusy(toggle, false);
        if (err.code === 'not_found') { drop(c.code, card); toast(`${c.code} no longer exists`); return; }
        const msg = failure(err, 'Could not switch it. Try again.');
        if (msg) toast(msg);
      }
    },
    async onDelete(c, card, btn) {
      if (!window.confirm(`Delete ${c.code}? Buyers can’t use it any more. Orders that already used it keep their price.`)) return;
      setBusy(btn, true);
      try {
        await api(`/api/admin/coupons/${encodeURIComponent(c.code)}/delete`, { method: 'POST', body: {} });
        drop(c.code, card);
        toast(`${c.code} deleted`);
      } catch (err) {
        setBusy(btn, false);
        if (err.code === 'not_found') { drop(c.code, card); toast(`${c.code} was already deleted`); return; }
        const msg = failure(err, 'Could not delete it. Try again.');
        if (msg) toast(msg);
      }
    },
  };

  /** Take a coupon off the list and keep a keyboard user's place (the next card, or "+ New coupon"). */
  function drop(code, card) {
    coupons = coupons.filter((x) => x.code !== code);
    const near = card.nextElementSibling || card.previousElementSibling;
    if (!coupons.length || !near) { renderList(); newBtn.focus(); return; }
    card.remove();
    near.querySelector('button').focus();
  }

  function renderList() {
    list.replaceChildren(coupons.length
      ? h('ul', { class: 'admin-orders admin-coupons' }, coupons.map((c) => couponCard(c, actions)))
      : h('div', { class: 'admin-empty' },
        h('p', { class: 'admin-empty__title', text: 'No coupons yet' }),
        h('p', { class: 'admin-empty__text', text: 'Create one with + New coupon, then share the code or its link.' })));
  }

  async function load() {
    newBtn.disabled = true;
    list.replaceChildren(h('p', { class: 'admin-muted', text: 'Loading coupons…', attrs: { role: 'status' } }));
    try {
      const data = await api('/api/admin/coupons');
      priceInr = Number(data.priceInr) || 0;
      coupons = Array.isArray(data.coupons) ? data.coupons : [];
      newBtn.disabled = false;
      renderList();
    } catch (err) {
      const msg = failure(err, 'Could not load coupons.');
      if (!msg) return;
      list.replaceChildren(h('div', { class: 'admin-empty' },
        h('p', { class: 'admin-empty__title', text: msg }),
        h('p', {
          class: 'admin-empty__text',
          text: err.code === 'coupons_unavailable'
            ? 'Checkout without a coupon still works. Apply the database update (npm run prisma:migrate), then try again.'
            : 'Check your connection and try again.',
        }),
        h('button', { class: 'btn btn--ghost btn--sm admin-empty__btn', type: 'button', text: 'Try again', on: { click: () => load() } })));
    }
  }

  return {
    content: [
      h('div', { class: 'admin-coupons__head' },
        h('div', null,
          h('h2', { class: 'admin-coupons__title', text: 'Coupons' }),
          h('p', { class: 'admin-note', text: 'Buyers type the code at checkout, or open its link and it’s applied for them.' })),
        newBtn),
      form.el,
      list,
    ],
    // Fetched the first time the tab opens, not on every visit to /secret.
    show() {
      if (started) return;
      started = true;
      load();
    },
  };
}

export function paymentsView(data, { onLogout, onAuthLost = onLogout } = {}) {
  const logout = h('button', {
    class: 'btn btn--ghost btn--sm',
    type: 'button',
    text: 'Log out',
    on: { click: onLogout },
  });
  const coupons = couponsView({ onAuthLost });
  const analytics = analyticsView({ h, api, copyText, onAuthLost });

  // The tabs sit outside the "no payments yet" case, so coupons can be set up before the first order.
  return h('div', { class: 'admin-panel admin-panel--page' },
    h('div', { class: 'admin-panel__head' },
      h('p', { class: 'admin-lead', text: 'Owner admin' }),
      logout),
    tabsView([
      { key: 'orders', label: 'Orders', content: ordersView(data.payments || []) },
      { key: 'analytics', label: 'Analytics', content: analytics.content, onShow: analytics.show },
      { key: 'coupons', label: 'Coupons', content: coupons.content, onShow: coupons.show },
    ]));
}

// The footer © gate lives in admin-gate.js (public pages load it without this file).
export { initAdminGate } from './admin-gate.js';

/** Full-page mount for /secret. */
export async function mountAdminPage(root) {
  if (!root) return;

  const showLogin = () => {
    try {
      root.replaceChildren(h('div', { class: 'admin-page__card' },
        loginForm(async ({ id, password }) => {
          const data = await api('/api/admin/login', { method: 'POST', body: { id, password } });
          setToken(data.token);
          await showPayments();
        })));
    } catch (err) {
      root.replaceChildren(h('div', { class: 'admin-page__card' },
        h('p', { class: 'admin-lead', text: 'Could not load login.' }),
        h('p', { class: 'admin-summary', text: 'Refresh the page and try again.' }),
        h('button', {
          class: 'btn btn--primary',
          type: 'button',
          text: 'Refresh',
          on: { click: () => location.reload() },
        })));
    }
  };

  const showPayments = async () => {
    root.replaceChildren(h('p', { class: 'admin-lead', text: 'Loading payments…' }));
    try {
      const data = await api('/api/admin/payments');
      root.replaceChildren(paymentsView(data, {
        onLogout: () => {
          setToken('');
          toast('Logged out');
          showLogin();
        },
        // A coupon request found the session gone: back to the login form, as a 401 here does.
        onAuthLost: () => {
          setToken('');
          toast('Please log in again.');
          showLogin();
        },
      }));
    } catch (err) {
      if (err.status === 401) {
        setToken('');
        showLogin();
        return;
      }
      root.replaceChildren(h('div', { class: 'admin-page__card' },
        h('p', { class: 'admin-lead', text: 'Could not load payments.' }),
        h('p', { class: 'admin-summary', text: err.code === 'admin_unavailable'
          ? 'Admin login is not configured on this server.'
          : 'Try refreshing the page.' }),
        h('button', {
          class: 'btn btn--primary',
          type: 'button',
          text: 'Try again',
          on: { click: () => { if (getToken()) showPayments(); else showLogin(); } },
        })));
    }
  };

  if (getToken()) await showPayments();
  else showLogin();
}
