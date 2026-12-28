/**
 * i18n: English + Hindi.
 *
 *   register({ en: {...}, hi: {...} })   add strings (each module registers its own bundle)
 *   t('key', { name })                    translate; {placeholders} are filled from vars.
 *                                         A string may also be a function (vars) => string,
 *                                         for plurals or grammar that depends on a value.
 *                                         On a Christmas or recap page "key@christmas" or
 *                                         "key@recap" is used where that string exists, else "key".
 *                                         A mixtape page looks for "key@mixtape", then "key@recap",
 *                                         and a card's page for "key@apology" (…), then "key@card".
 *   setLang('hi') / getLang()             switch language; persists and re-renders
 *   onLangChange(fn)                      re-render dynamic text when the language changes
 *   applyI18n(root)                       fills [data-i18n] (textContent) and
 *                                         [data-i18n-attr="placeholder:key; aria-label:key"]
 *   mountLangSwitch(el)                   the EN | हिंदी toggle
 *
 * User-entered text (names, reasons, letters) is never translated and must always be inserted
 * with textContent, never innerHTML.
 */
import { BIRTHDAY, MIXTAPE, RECAP, getOccasion, isCard } from './occasion.js';

export const LANGS = Object.freeze([
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hi', label: 'हिंदी', short: 'हिंदी' },
]);

const STORAGE_KEY = 'bd.lang';
const dict = { en: Object.create(null), hi: Object.create(null) };
const listeners = new Set();
const warned = new Set();

let current = detectLang();
document.documentElement.lang = current;

function isLang(v) {
  return v === 'en' || v === 'hi';
}

function detectLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (isLang(q)) return q;
  } catch { /* ignore */ }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch { /* storage may be blocked */ }
  const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
  return prefs.some((l) => String(l).toLowerCase().startsWith('hi')) ? 'hi' : 'en';
}

/** True if the user explicitly picked a language (or the URL forces one). */
export function hasExplicitLang() {
  try {
    if (isLang(new URLSearchParams(location.search).get('lang'))) return true;
    return isLang(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function register(bundle) {
  for (const lang of ['en', 'hi']) {
    if (bundle && bundle[lang]) Object.assign(dict[lang], bundle[lang]);
  }
}

export function has(key) {
  return key in dict.en || key in dict.hi;
}

export function getLang() {
  return current;
}

/** The string for this page's occasion when there is one, else the shared string. */
function lookup(lang, key) {
  const occasion = getOccasion();
  let own = occasion === BIRTHDAY ? null : dict[lang][`${key}@${occasion}`];
  if (own == null && occasion === MIXTAPE) own = dict[lang][`${key}@${RECAP}`];
  if (own == null && isCard()) own = dict[lang][`${key}@card`];
  return own != null ? own : dict[lang][key];
}

export function t(key, vars) {
  let s = lookup(current, key);
  if (s == null) s = lookup('en', key);
  if (s == null) {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(`[i18n] missing string: ${key}`);
    }
    return key;
  }
  if (typeof s === 'function') s = s(vars || {});
  if (vars) s = String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  return s;
}

/** Same as t() but for a specific language, e.g. building a WhatsApp message in the gift's language. */
export function tIn(lang, key, vars) {
  const prev = current;
  current = isLang(lang) ? lang : prev;
  try {
    return t(key, vars);
  } finally {
    current = prev;
  }
}

export function setLang(lang, { persist = true } = {}) {
  if (!isLang(lang)) return;
  if (persist) {
    try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
  }
  if (lang === current) return;
  current = lang;
  document.documentElement.lang = lang;
  applyI18n(document);
  for (const fn of [...listeners]) {
    try { fn(lang); } catch (err) { console.error(err); }
  }
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function readVars(el) {
  const raw = el.getAttribute('data-i18n-vars');
  if (!raw) return undefined;
  try { return JSON.parse(raw); } catch { return undefined; }
}

export function applyI18n(root = document) {
  const scope = root.querySelectorAll ? root : document;
  if (scope.matches && scope.matches('[data-i18n]')) fill(scope);
  scope.querySelectorAll('[data-i18n]').forEach(fill);
  scope.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    const vars = readVars(el);
    for (const pair of el.getAttribute('data-i18n-attr').split(';')) {
      const i = pair.indexOf(':');
      if (i < 0) continue;
      const attr = pair.slice(0, i).trim();
      const key = pair.slice(i + 1).trim();
      if (attr && key) el.setAttribute(attr, t(key, vars));
    }
  });
}

function fill(el) {
  el.textContent = t(el.getAttribute('data-i18n'), readVars(el));
}

/** Bind an element's text to a key (+ optional vars getter) and keep it updated on language change. */
export function bindText(el, key, vars) {
  const render = () => { el.textContent = t(key, typeof vars === 'function' ? vars() : vars); };
  render();
  return onLangChange(render);
}

/**
 * EN | हिंदी segmented toggle. Returns the element; its dispose() stops listening for language
 * changes (it also stops by itself once the toggle is no longer in the page).
 */
export function mountLangSwitch(container, { dark = false, onChange } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'lang-switch' + (dark ? ' is-dark' : '');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Language / भाषा');
  for (const l of LANGS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.lang = l.code;
    b.dataset.lang = l.code;
    b.textContent = l.short;
    b.title = l.label;
    b.setAttribute('aria-pressed', String(l.code === current));
    b.addEventListener('click', () => {
      setLang(l.code);
      if (onChange) onChange(l.code);
    });
    wrap.appendChild(b);
  }
  const sync = () => {
    if (!wrap.isConnected) { off(); return; } // its screen was closed (lock, film, gate)
    wrap.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === current)));
  };
  const off = onLangChange(sync);
  wrap.dispose = off;
  container.appendChild(wrap);
  return wrap;
}

/** Hindi-aware list joining: "a, b and c" / "a, b और c". */
export function joinList(items) {
  const and = current === 'hi' ? ' और ' : ' and ';
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join(', ') + and + items[items.length - 1];
}
