/**
 * The only script on the server-rendered marketing pages. Everything on those pages works
 * without it; it adds analytics (when GA4 is configured), a hidden owner-admin gate, a little
 * movement, and keeps a ?coupon= code from the address for the pay sheet.
 */
import { initAnalytics, track } from './core/analytics.js';
import { initAdminGate } from './admin-gate.js';
import { captureCouponParam } from './core/coupon-link.js';

// First, so the code leaves the address bar before analytics reads the page URL.
captureCouponParam();

const body = document.body;
const pageType = body.classList.contains('is-home') ? 'home'
  : body.classList.contains('is-article') ? 'article'
    : body.classList.contains('is-blog') ? 'blog'
      : body.classList.contains('is-landing') ? 'landing'
        : body.classList.contains('is-404') ? 'not_found' : 'other';

initAnalytics({ pageType });
if (pageType === 'article') track('blog_article_view', { link_path: location.pathname.slice(0, 60) });
initAdminGate();

// Clicks on calls to action: <a data-track="cta_click" data-cta="hero">.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('[data-track]');
  if (!a) return;
  track(a.getAttribute('data-track'), { cta_location: a.getAttribute('data-cta') || 'unknown', link_path: (a.getAttribute('href') || '').split('?')[0].slice(0, 60) });
}, { capture: true });

// The phone menu closes when one of its links is followed: some of them lead to this same page.
const menu = document.getElementById('site-nav');
if (menu && menu.hidePopover) {
  const shut = () => menu.matches(':popover-open') && menu.hidePopover();
  menu.addEventListener('click', (e) => e.target.closest('a') && shut());
  // and when the window grows wide enough for the menu's own row (80em, as in site.css): a tablet that is turned.
  matchMedia('(min-width: 80em)').addEventListener('change', (e) => e.matches && shut());
}

// On phones the button at the bottom of the screen comes once the opening's own button (or, on a page
// without one, the opening) has scrolled away, and leaves again while another of the page's buttons is in view.
const sticky = document.querySelector('.sticky-cta');
if (sticky && 'IntersectionObserver' in window) {
  sticky.classList.add('is-away');
  const inView = new Set();
  const watch = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)));
    sticky.classList.toggle('is-away', inView.size > 0);
  });
  if (!document.querySelector('.hero .btn')) document.querySelectorAll('.hero').forEach((el) => watch.observe(el));
  document.querySelectorAll('main .btn').forEach((el) => watch.observe(el));
}

/* ------------------------------------------------------------------ motion (none when reduced motion is asked for) */
// The card rises out of its envelope, the record slides out of its sleeve and the gift tag swings to
// rest, once each, when they are first seen. Anything already on the screen is left as it is.
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const open = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach(({ target }) => {
    open.unobserve(target);
    target.classList.add('is-opening');
    target.classList.remove('is-shut');
    setTimeout(() => target.classList.remove('is-opening'), 1000);
  }), { rootMargin: '0px 0px -22% 0px' });
  document.querySelectorAll('.product, .recap-card').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add('is-shut');
    open.observe(el);
  });
}
