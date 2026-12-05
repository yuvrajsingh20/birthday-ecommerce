/**
 * Shared UI: icons, toast, modal (focus-trapped), button busy state.
 */
import { h, fromHTML } from './dom.js';

/* ------------------------------------------------------------------ icons (stroke, 24px grid) */
const S = (body, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" ${extra}>${body}</svg>`;

export const ICONS = {
  arrowRight: S('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'),
  arrowLeft: S('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>'),
  close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: S('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  image: S('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5.2-5.2L6 19.5"/>'),
  lock: S('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>'),
  unlock: S('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 017.7-1.5"/>'),
  eye: S('<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  eyeOff: S('<path d="M3 3l18 18"/><path d="M10.6 6.1A9.7 9.7 0 0112 6c6 0 9.5 6 9.5 6a17 17 0 01-3.1 3.8M6.3 7.6A16.6 16.6 0 002.5 12s3.5 6 9.5 6c1.6 0 3-.4 4.2-1"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>'),
  bulb: S('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0012 3z"/>'),
  copy: S('<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.7a2.2 2.2 0 00-2.2-2.2H6.7a2.2 2.2 0 00-2.2 2.2v6.6a2.2 2.2 0 002.2 2.2h1.8"/>'),
  mail: S('<rect x="3.5" y="5.5" width="17" height="13" rx="2.2"/><path d="M4 7l8 6 8-6"/>'),
  link: S('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'),
  calendar: S('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  clock: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  bolt: S('<path d="M13 2L4.5 13.5H11l-1 8.5L19.5 10.5H13L13 2z"/>'),
  info: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>'),
  chat: S('<path d="M5 18.5l-1.5 3 4-1.5H17a3.5 3.5 0 003.5-3.5v-8A3.5 3.5 0 0017 5H7A3.5 3.5 0 003.5 8.5v6A3.5 3.5 0 007 18h-2z"/>'),
  share: S('<path d="M12 3v12"/><path d="M7.5 7.5L12 3l4.5 4.5"/><path d="M5 13v5.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V13"/>'),
  gift: S('<rect x="3.5" y="8" width="17" height="4.5" rx="1.2"/><path d="M5 12.5V20a1 1 0 001 1h12a1 1 0 001-1v-7.5M12 8v13"/><path d="M12 8S9.8 3.5 7.6 4.3C5.8 5 7 8 12 8zM12 8s2.2-4.5 4.4-3.7C18.2 5 17 8 12 8z"/>'),
  cake: S('<path d="M4 20.5h16"/><path d="M5 20.5v-6.5a1.5 1.5 0 011.5-1.5h11a1.5 1.5 0 011.5 1.5v6.5"/><path d="M5 16c1.2 0 1.2 1 2.3 1s1.2-1 2.4-1 1.2 1 2.3 1 1.2-1 2.3-1 1.2 1 2.4 1 1.1-1 2.3-1"/><path d="M12 12.5V9"/><path d="M12 4.5c.9 1 1.2 1.8.9 2.5a.98.98 0 01-1.8 0c-.3-.7 0-1.5.9-2.5z"/>'),
  heart: S('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z"/>'),
  soundOn: S('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/>'),
  soundOff: S('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.2a9.7 9.7 0 00-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1012 2.2zm0 17.7a8 8 0 01-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1112 19.9zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 01-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 00-.6.3 2.7 2.7 0 00-.8 2c0 1.2.9 2.3 1 2.5.1.2 1.7 2.7 4.2 3.7 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.5-.2z"/></svg>',
};

export function icon(name, cls = '') {
  const node = fromHTML(ICONS[name] || ICONS.heart);
  if (cls) node.setAttribute('class', cls);
  return node;
}

/* ------------------------------------------------------------------ toast */
let toastHost = null;
let lastToast = null;

export function toast(message, { ms = 2800, dark = false, replace = true } = {}) {
  if (!toastHost) {
    toastHost = h('div', { class: 'toast-host', attrs: { role: 'status', 'aria-live': 'polite' } });
    document.body.appendChild(toastHost);
  }
  if (replace && lastToast) dismiss(lastToast);
  const el = h('div', { class: ['toast', dark && 'is-dark'], text: message });
  toastHost.appendChild(el);
  lastToast = el;
  const timer = setTimeout(() => dismiss(el), ms);
  el.addEventListener('click', () => { clearTimeout(timer); dismiss(el); });
  return el;
}

function dismiss(el) {
  if (!el || el.classList.contains('is-leaving')) return;
  el.classList.add('is-leaving');
  setTimeout(() => el.remove(), 260);
  if (lastToast === el) lastToast = null;
}

/** Remove any visible toast (e.g. when the screen changes). */
export function clearToasts() {
  if (toastHost) for (const el of [...toastHost.children]) dismiss(el);
}

/** Position the toast stack (e.g. higher on screens without a footer). */
export function setToastOffset(px) {
  document.documentElement.style.setProperty('--footer-h', `${px}px`);
}

/* ------------------------------------------------------------------ modal */
/**
 * openModal({ content: Node, label, dismissible = true, sheet = true, onClose, className, closeLabel })
 * closeLabel: the close button's accessible name in the page language (default 'Close').
 * Returns { root, modal, close(result) , closed: Promise }.
 */
export function openModal({ content, label = '', dismissible = true, sheet = true, onClose, className = '', showClose = true, closeLabel = 'Close' } = {}) {
  const previouslyFocused = document.activeElement;
  const modal = h('div', { class: ['modal', className], attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': label || null } });
  const root = h('div', { class: ['modal-root', sheet && 'is-sheet'] }, modal);
  if (dismissible && showClose) {
    const x = h('button', { class: 'modal-close', type: 'button', attrs: { 'aria-label': closeLabel || 'Close' } }, icon('close'));
    x.addEventListener('click', () => close());
    modal.appendChild(x);
  }
  if (content) modal.appendChild(content);
  document.body.appendChild(root);
  document.documentElement.classList.add('has-modal');

  let resolveClosed;
  const closed = new Promise((r) => { resolveClosed = r; });
  let isClosed = false;

  function onKey(e) {
    if (e.key === 'Escape' && dismissible) { e.stopPropagation(); close(); }
    if (e.key === 'Tab') trapFocus(e, modal);
  }
  function onBackdrop(e) {
    if (e.target === root && dismissible) close();
  }
  function close(result) {
    if (isClosed) return;
    isClosed = true;
    document.removeEventListener('keydown', onKey, true);
    root.removeEventListener('click', onBackdrop);
    root.classList.add('is-leaving');
    setTimeout(() => {
      root.remove();
      if (!document.querySelector('.modal-root')) document.documentElement.classList.remove('has-modal');
    }, 220);
    if (previouslyFocused && previouslyFocused.focus) {
      try { previouslyFocused.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    if (onClose) onClose(result);
    resolveClosed(result);
  }
  document.addEventListener('keydown', onKey, true);
  root.addEventListener('click', onBackdrop);
  requestAnimationFrame(() => {
    const first = modal.querySelector('[autofocus], input, textarea, button:not(.modal-close), [href], [tabindex]:not([tabindex="-1"])');
    if (first) first.focus({ preventScroll: true });
  });
  return { root, modal, close, closed };
}

function trapFocus(e, container) {
  const nodes = Array.from(container.querySelectorAll('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'))
    .filter((n) => n.offsetParent !== null || n === document.activeElement);
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

/* ------------------------------------------------------------------ buttons */
export function setBusy(btn, busy) {
  if (!btn) return;
  btn.classList.toggle('is-loading', !!busy);
  btn.setAttribute('aria-busy', busy ? 'true' : 'false');
  if (busy) btn.dataset.wasDisabled = btn.disabled ? '1' : '';
  btn.disabled = busy ? true : btn.dataset.wasDisabled === '1';
}

/** A primary/secondary button with a trailing or leading icon and an i18n-bound label node. */
export function iconButton({ variant = 'primary', label, iconName = 'arrowRight', iconFirst = false, type = 'button', className = '' }) {
  const text = h('span', { class: 'btn-label', text: label || '' });
  const ico = iconName ? icon(iconName, 'btn-icon') : null;
  const btn = h('button', { class: ['btn', `btn-${variant}`, className], type }, iconFirst ? [ico, text] : [text, ico]);
  btn.labelNode = text;
  return btn;
}
