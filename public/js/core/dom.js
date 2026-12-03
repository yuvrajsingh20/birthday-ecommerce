/**
 * Small DOM + gesture helpers shared by the builder and the gift experience.
 * Nothing here ever inserts user text as HTML: h() and setText() use textContent.
 */

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * h('button', { class: 'btn', type: 'button', text: 'Hi', on: { click }, dataset: { x: 1 },
 *              style: { opacity: 0 }, attrs: { 'aria-label': '...' } }, ...children)
 * Children may be nodes, strings (become text nodes), arrays, null/false (skipped).
 */
export function h(tag, props = {}, ...children) {
  const isSvg = props && props.svg;
  const el = isSvg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false || k === 'svg') continue;
    if (k === 'class' || k === 'className') el.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
    else if (k === 'text') el.textContent = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'dataset') for (const [dk, dv] of Object.entries(v)) el.dataset[dk] = dv;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'attrs') for (const [ak, av] of Object.entries(v)) { if (av != null && av !== false) el.setAttribute(ak, av === true ? '' : av); }
    else if (k in el && !isSvg && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function setText(el, text) {
  if (el) el.textContent = text == null ? '' : String(text);
}

/**
 * Parse trusted markup (our own SVG art and icons ONLY — never user input) into a node.
 */
export function fromHTML(markup) {
  const tpl = document.createElement('template');
  tpl.innerHTML = markup.trim();
  return tpl.content.childElementCount === 1 ? tpl.content.firstElementChild : tpl.content;
}

export function on(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  return () => target.removeEventListener(type, fn, opts);
}

export function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function rand(min, max) { return min + Math.random() * (max - min); }
export function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
export function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t) => { const c1 = 1.70158; const c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isTouchDevice() {
  return (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
}

/** Sleep that rejects with an AbortError when the signal aborts (so scenes can be torn down). */
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(abortError());
    const id = setTimeout(() => { cleanup(); resolve(); }, ms);
    const onAbort = () => { clearTimeout(id); cleanup(); reject(abortError()); };
    const cleanup = () => signal && signal.removeEventListener('abort', onAbort);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function abortError() {
  try { return new DOMException('Aborted', 'AbortError'); } catch { const e = new Error('Aborted'); e.name = 'AbortError'; return e; }
}
export const isAbort = (err) => err && err.name === 'AbortError';

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
export const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/**
 * Web Animations wrapper. Resolves when finished (or immediately-ish under reduced motion).
 * Keeps the end state (fill: 'forwards' by default) and commits it if supported.
 */
export function animate(el, keyframes, options = {}) {
  if (!el || !el.animate) return Promise.resolve(null);
  const opts = typeof options === 'number' ? { duration: options } : { ...options };
  if (opts.fill == null) opts.fill = 'forwards';
  if (opts.easing == null) opts.easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
  if (prefersReducedMotion() && !opts.essential) {
    opts.duration = Math.min(opts.duration || 0, 1);
    opts.delay = 0;
    if (opts.iterations === Infinity) opts.iterations = 1;
  }
  delete opts.essential;
  const a = el.animate(keyframes, opts);
  return a.finished.then(() => {
    try { if (opts.fill === 'forwards' && a.commitStyles && el.isConnected) { a.commitStyles(); a.cancel(); } } catch { /* ignore */ }
    return a;
  }).catch(() => a);
}

/** Resolve on the next event of `type` on `el` (optionally filtered). */
export function once(el, type, { signal, filter } = {}) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(abortError());
    const handler = (e) => {
      if (filter && !filter(e)) return;
      cleanup();
      resolve(e);
    };
    const onAbort = () => { cleanup(); reject(abortError()); };
    const cleanup = () => {
      el.removeEventListener(type, handler);
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    el.addEventListener(type, handler);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Resolve on a tap/click/Enter/Space on `el`. */
export function waitForTap(el, { signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(abortError());
    const done = (e) => { cleanup(); resolve(e); };
    const onKey = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(e); } };
    const onAbort = () => { cleanup(); reject(abortError()); };
    const cleanup = () => {
      el.removeEventListener('click', done);
      el.removeEventListener('keydown', onKey);
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    el.addEventListener('click', done);
    el.addEventListener('keydown', onKey);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Press-and-hold gesture. Calls onProgress(0..1) every frame while held; resolves once the
 * hold lasted `ms`. Releasing early calls onCancel and the gesture re-arms.
 * Keyboard: holding Space/Enter works too.
 */
export function holdGesture(el, { ms = 1200, onStart, onProgress, onCancel, signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(abortError());
    let startedAt = 0;
    let raf = 0;
    let activePointer = null;
    const tick = () => {
      const p = Math.min(1, (performance.now() - startedAt) / ms);
      if (onProgress) onProgress(p);
      if (p >= 1) { finish(); return; }
      raf = requestAnimationFrame(tick);
    };
    const begin = (e) => {
      if (startedAt) return;
      if (e && e.pointerId != null) {
        activePointer = e.pointerId;
        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      if (e && e.cancelable) e.preventDefault();
      startedAt = performance.now();
      if (onStart) onStart();
      raf = requestAnimationFrame(tick);
    };
    const end = (e) => {
      if (!startedAt) return;
      if (e && e.pointerId != null && activePointer != null && e.pointerId !== activePointer) return;
      cancelAnimationFrame(raf);
      startedAt = 0;
      activePointer = null;
      if (onProgress) onProgress(0);
      if (onCancel) onCancel();
    };
    const keydown = (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); begin(); } };
    const keyup = (e) => { if (e.key === ' ' || e.key === 'Enter') end(); };
    const noMenu = (e) => e.preventDefault();
    const finish = () => { cleanup(); resolve(); };
    const onAbort = () => { cleanup(); reject(abortError()); };
    const cleanup = () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerdown', begin);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.removeEventListener('pointerleave', end);
      el.removeEventListener('keydown', keydown);
      el.removeEventListener('keyup', keyup);
      el.removeEventListener('contextmenu', noMenu);
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    el.addEventListener('pointerdown', begin);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
    el.addEventListener('keydown', keydown);
    el.addEventListener('keyup', keyup);
    el.addEventListener('contextmenu', noMenu);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function vibrate(pattern) {
  try {
    // Browsers refuse (and log) vibration before the first tap on the page.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch { /* ignore */ }
}

export function uid(len = 12) {
  const alphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

export function debounce(fn, ms) {
  let id = 0;
  let pending = null; // args of the call that is waiting, if any
  const d = (...args) => {
    clearTimeout(id);
    pending = args;
    id = setTimeout(() => { pending = null; fn(...args); }, ms);
  };
  /** Run the waiting call now (no-op when nothing is waiting). */
  d.flush = () => {
    clearTimeout(id);
    if (!pending) return;
    const args = pending;
    pending = null;
    fn(...args);
  };
  d.cancel = () => { clearTimeout(id); pending = null; };
  return d;
}

/** Count user-perceived characters (emoji count as one), used for all length limits. */
export function charLength(str) {
  if (!str) return 0;
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    let n = 0;
    for (const _ of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str)) n++;
    return n;
  }
  return Array.from(str).length;
}

/** Trim to at most `max` user-perceived characters. */
export function clipChars(str, max) {
  if (!str) return '';
  if (charLength(str) <= max) return str;
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    let out = '';
    let n = 0;
    for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str)) {
      if (n++ >= max) break;
      out += segment;
    }
    return out;
  }
  return Array.from(str).slice(0, max).join('');
}

/** Turn Devanagari (०-९) and other common native digits into ASCII 0-9 (Hindi keyboards type them). */
export function toAsciiDigits(str) {
  return String(str || '')
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** Collapse runs of whitespace, trim. Used for names. */
export function cleanName(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall back */ }
  const ta = h('textarea', { style: { position: 'fixed', top: '-1000px', opacity: '0' }, attrs: { readonly: true } });
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}
