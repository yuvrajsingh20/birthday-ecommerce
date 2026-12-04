/**
 * The only script on the server-rendered marketing pages. Everything on those pages works
 * without it; it adds analytics (when GA4 is configured) and a hidden owner-admin gate.
 */
import { initAnalytics, track } from './core/analytics.js';
import { initAdminGate } from './admin-panel.js';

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
