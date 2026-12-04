/**
 * Hidden owner admin: click footer © → login → payment records.
 * Credentials never live in this file; the server checks them.
 */
import { h } from './core/dom.js';
import { openModal, setBusy, toast } from './core/ui.js';

const TOKEN_KEY = 'wishora_admin_token';

const getToken = () => sessionStorage.getItem(TOKEN_KEY) || '';
const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

async function api(path, { method = 'GET', body, token } = {}) {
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

function loginForm(onSubmit) {
  const err = h('p', { class: 'admin-error', attrs: { hidden: '' } });
  const idField = field('Admin ID', 'id', { autocomplete: 'username', autofocus: true });
  const passField = field('Password', 'password', { type: 'password', autocomplete: 'current-password' });
  const submit = h('button', { class: 'btn btn--primary btn--block', type: 'submit', text: 'Log in' });
  const form = h('form', { class: 'admin-form', on: { submit: async (e) => {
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
  return form;
}

function paymentsView(data, onLogout) {
  const rows = (data.payments || []).map((p) => h('li', { class: 'admin-row' },
    h('div', { class: 'admin-row__top' },
      h('strong', { text: money(p.amountInr) }),
      h('span', { class: ['admin-badge', `is-${p.status}`], text: p.status })),
    h('div', { class: 'admin-row__meta' },
      h('span', { text: when(p.paidAt || p.createdAt) }),
      p.invoiceNo ? h('span', { text: p.invoiceNo }) : null),
    h('div', { class: 'admin-row__ids' },
      p.paymentId ? h('code', { text: p.paymentId }) : h('code', { text: p.orderId || p.giftId }),
      p.method ? h('span', { text: p.method }) : null)));

  const list = rows.length
    ? h('ul', { class: 'admin-list' }, rows)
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

  return h('div', { class: 'admin-panel' },
    h('div', { class: 'admin-panel__head' },
      h('div', null,
        h('p', { class: 'admin-lead', text: 'Payment records' }),
        h('p', { class: 'admin-summary', text: summary })),
      logout),
    list);
}

async function openPaymentsModal() {
  const loading = h('p', { class: 'admin-lead', text: 'Loading payments…' });
  const modal = openModal({
    content: loading,
    label: 'Payment records',
    className: 'admin-modal',
    sheet: true,
  });

  try {
    const data = await api('/api/admin/payments');
    loading.replaceWith(paymentsView(data, () => {
      setToken('');
      modal.close();
      toast('Logged out');
    }));
  } catch (err) {
    if (err.status === 401) {
      setToken('');
      modal.close();
      openLoginModal();
      return;
    }
    loading.textContent = 'Could not load payments.';
  }
}

function openLoginModal() {
  const modal = openModal({
    content: loginForm(async ({ id, password }) => {
      const data = await api('/api/admin/login', { method: 'POST', body: { id, password } });
      setToken(data.token);
      modal.close();
      openPaymentsModal();
    }),
    label: 'Admin login',
    className: 'admin-modal',
    sheet: false,
  });
}

export function initAdminGate() {
  document.addEventListener('click', (e) => {
    const gate = e.target.closest && e.target.closest('[data-admin-gate]');
    if (!gate) return;
    e.preventDefault();
    if (getToken()) openPaymentsModal();
    else openLoginModal();
  });
}
