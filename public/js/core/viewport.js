/**
 * The on-screen keyboard, as the page can see it. Phones mostly overlay the keyboard on the page
 * (Chrome's "resizes-visual" default, iOS), so fixed bottom UI would hide under it. This keeps:
 *   --kb on <html>       the keyboard's height in px (0 when closed)
 *   html.kb-open         while a text field has focus AND the visual viewport is < 75% of the window
 *   onKeyboard(fn)       fn(open, heightPx) on every change; returns off()
 * Self-starting when imported.
 */
const listeners = new Set();
let open = false;
let height = 0;
let focused = false;

function measure() {
  const vv = window.visualViewport;
  const inner = window.innerHeight || 0;
  const vh = vv ? vv.height : inner;
  const top = vv ? vv.offsetTop : 0;
  const kb = Math.max(0, Math.round(inner - vh - top));
  const nextOpen = focused && vv ? vh < inner * 0.75 : false;
  const nextHeight = nextOpen ? kb : 0;
  if (nextOpen === open && nextHeight === height) return;
  open = nextOpen;
  height = nextHeight;
  document.documentElement.style.setProperty('--kb', `${height}px`);
  document.documentElement.classList.toggle('kb-open', open);
  for (const fn of [...listeners]) { try { fn(open, height); } catch (err) { console.error(err); } }
}

const isField = (el) => el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]), textarea, [contenteditable="true"]');

if (typeof window !== 'undefined' && !window.__bdViewport) {
  window.__bdViewport = true;
  document.addEventListener('focusin', (e) => { focused = isField(e.target); requestAnimationFrame(measure); });
  document.addEventListener('focusout', () => { focused = false; setTimeout(measure, 120); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', measure);
    window.visualViewport.addEventListener('scroll', measure);
  }
  window.addEventListener('resize', measure);
  document.documentElement.style.setProperty('--kb', '0px');
}

export function onKeyboard(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function keyboard() {
  return { open, height };
}
