/**
 * Hidden owner admin: footer © → /secret, or modal fallback.
 * Credentials never live in this file; the server checks them.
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

function detail(label, value, { href, mono = false } = {}) {
  if (!value) return null;
  const body = href
    ? h('a', { class: 'admin-detail__value', href, text: value })
    : h(mono ? 'code' : 'span', { class: ['admin-detail__value', mono ? 'is-mono' : null], text: value });
  return h('div', { class: 'admin-detail' },
    h('span', { class: 'admin-detail__label', text: label }),
    body);
}

function paymentCard(p) {
  const phone = phoneLabel(p.phone);
  const email = p.email || null;
  return h('li', { class: 'admin-row admin-row--detail' },
    h('div', { class: 'admin-row__top' },
      h('strong', { text: money(p.amountInr) }),
      h('span', { class: ['admin-badge', `is-${p.status}`], text: p.status })),
    h('div', { class: 'admin-row__meta' },
      h('span', { text: when(p.paidAt || p.createdAt) }),
      p.invoiceNo ? h('span', { text: p.invoiceNo }) : null),
    h('div', { class: 'admin-row__contact' },
      detail('Phone', phone, phone ? { href: `tel:+${String(p.phone).replace(/\D/g, '')}` } : {}),
      detail('Email', email, email ? { href: `mailto:${email}` } : {})),
    h('div', { class: 'admin-row__ids' },
      detail('Payment', p.paymentId || p.orderId || p.giftId, { mono: true }),
      detail('Method', p.method || p.provider || null),
      detail('Gift', p.giftId, { mono: true })));
}

function paymentsTable(payments) {
  const head = h('thead', null,
    h('tr', null,
      ...['Paid', 'Amount', 'Status', 'Phone', 'Email', 'Invoice', 'Payment', 'Method'].map((label) =>
        h('th', { text: label }))));

  const body = h('tbody', null, payments.map((p) => {
    const phone = phoneLabel(p.phone);
    return h('tr', null,
      h('td', { text: when(p.paidAt || p.createdAt) }),
      h('td', { class: 'admin-td--strong', text: money(p.amountInr) }),
      h('td', null, h('span', { class: ['admin-badge', `is-${p.status}`], text: p.status })),
      h('td', null, phone
        ? h('a', { href: `tel:+${String(p.phone).replace(/\D/g, '')}`, text: phone })
        : h('span', { class: 'admin-muted', text: '—' })),
      h('td', null, p.email
        ? h('a', { href: `mailto:${p.email}`, text: p.email })
        : h('span', { class: 'admin-muted', text: '—' })),
      h('td', { text: p.invoiceNo || '—' }),
      h('td', null, h('code', { text: p.paymentId || p.orderId || p.giftId || '—' })),
      h('td', { text: p.method || p.provider || '—' }));
  }));

  return h('div', { class: 'admin-table-wrap' },
    h('table', { class: 'admin-table' }, head, body));
}

export function paymentsView(data, { onLogout, page = false } = {}) {
  const rows = data.payments || [];
  const list = rows.length
    ? (page
      ? h('div', { class: 'admin-records' },
        paymentsTable(rows),
        h('ul', { class: 'admin-list admin-list--mobile' }, rows.map(paymentCard)))
      : h('ul', { class: 'admin-list' }, rows.map(paymentCard)))
    : h('div', { class: 'admin-empty' },
      h('p', { class: 'admin-empty__title', text: 'No payments yet' }),
      h('p', { class: 'admin-empty__text', text: 'Real Razorpay payments will show up here once checkout is live.' }));

  const logout = h('button', {
    class: 'btn btn--ghost btn--sm',
    type: 'button',
    text: 'Log out',
    on: { click: onLogout },
  });

  const summary = rows.length
    ? `${data.count} paid · ${money(data.totalInr)} total`
    : 'Waiting for live payments';

  return h('div', { class: ['admin-panel', page ? 'admin-panel--page' : null] },
    h('div', { class: 'admin-panel__head' },
      h('div', null,
        h('p', { class: 'admin-lead', text: page ? 'Owner admin' : 'Payment records' }),
        h('p', { class: 'admin-summary', text: summary })),
      logout),
    list);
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
        page: true,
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
