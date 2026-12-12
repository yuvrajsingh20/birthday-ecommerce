/**
 * Hidden owner admin at /secret (the footer © links there): log in, then one card per paid order
 * with its gift link and, when a copy was saved, its PIN, so a buyer who lost them can be given
 * them again. Credentials never live in this file; the server checks them.
 */
import { h, fromHTML } from './core/dom.js';
import { setBusy, toast } from './core/ui.js';

const TOKEN_KEY = 'wishora_admin_token';
export const ADMIN_PATH = '/secret';

export const getToken = () => sessionStorage.getItem(TOKEN_KEY) || '';
export const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  const auth = token || getToken();
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'request_failed');
    err.status = res.status;
    err.code = data && data.error;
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

function orderCard(p) {
  const phone = phoneLabel(p.phone);
  const ref = p.paymentId || p.orderId || '';
  const foot = [p.invoiceNo, p.method || p.provider].filter(Boolean).join(' · ');
  return h('li', { class: 'admin-order' },
    h('div', { class: 'admin-order__head' },
      h('div', { class: 'admin-order__title' },
        h('strong', { class: 'admin-order__amount', text: money(p.amountInr) }),
        h('span', { class: ['admin-badge', `is-${p.status}`], text: p.status })),
      h('span', { class: 'admin-order__when', text: when(p.paidAt || p.createdAt) })),
    h('dl', { class: 'admin-order__rows' },
      cardRow('Gift link', ...linkValue(p)),
      cardRow('PIN', ...pinValue(p)),
      cardRow('Phone', phone
        ? h('a', { href: phoneHref(p.phone), text: phone })
        : dash()),
      cardRow('Email', p.email
        ? h('a', { class: 'admin-order__email', href: `mailto:${p.email}`, text: p.email })
        : dash())),
    (foot || ref) ? h('p', { class: 'admin-order__foot' },
      foot ? h('span', { text: foot }) : null,
      ref ? h('code', { text: ref }) : null) : null);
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

/** 'Sat, 12 Dec 2026' for a day key (built from parts: browsers differ on en-IN's commas). */
function longDay(key) {
  const d = keyDate(key);
  const part = (opts) => d.toLocaleDateString('en-IN', opts);
  return `${part({ weekday: 'short' })}, ${d.getDate()} ${part({ month: 'short' })} ${d.getFullYear()}`;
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

function countPaid(rows) {
  return `${rows.length} paid · ${money(totalOf(rows))}`;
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

export function paymentsView(data, { onLogout } = {}) {
  const rows = data.payments || [];

  const logout = h('button', {
    class: 'btn btn--ghost btn--sm',
    type: 'button',
    text: 'Log out',
    on: { click: onLogout },
  });

  if (!rows.length) {
    return h('div', { class: 'admin-panel admin-panel--page' },
      h('div', { class: 'admin-panel__head' },
        h('div', null,
          h('p', { class: 'admin-lead', text: 'Owner admin' }),
          h('p', { class: 'admin-summary', text: 'Waiting for live payments' })),
        logout),
      h('div', { class: 'admin-empty' },
        h('p', { class: 'admin-empty__title', text: 'No payments yet' }),
        h('p', { class: 'admin-empty__text', text: 'Real Razorpay payments will show up here once checkout is live.' })));
  }

  let range = { key: 'all' };
  const summary = h('p', { class: 'admin-summary' });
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

  return h('div', { class: 'admin-panel admin-panel--page' },
    h('div', { class: 'admin-panel__head' },
      h('div', null,
        h('p', { class: 'admin-lead', text: 'Owner admin' }),
        summary,
        h('p', { class: 'admin-note', text: 'Don’t type a customer’s PIN on their link yourself: that counts as opening the gift, and an opened gift can’t be cancelled for a refund.' })),
      logout),
    h('div', { class: 'admin-filter', attrs: { role: 'group', 'aria-label': 'Filter orders by date' } },
      ...quickBtns,
      dateField),
    results);
}

/** Footer © → dedicated admin page (keeps PII off the marketing modal). */
export function initAdminGate() {
  document.addEventListener('click', (e) => {
    const gate = e.target.closest && e.target.closest('[data-admin-gate]');
    if (!gate) return;
    e.preventDefault();
    location.assign(ADMIN_PATH);
  });
}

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
