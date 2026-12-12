/**
 * Footer © → the owner admin at /secret. Kept apart from admin-panel.js so the public pages, which
 * all load this through site.js, never download the admin's code.
 */
export const ADMIN_PATH = '/secret';

/** Footer © → dedicated admin page (keeps PII off the marketing modal). */
export function initAdminGate() {
  document.addEventListener('click', (e) => {
    const gate = e.target.closest && e.target.closest('[data-admin-gate]');
    if (!gate) return;
    e.preventDefault();
    location.assign(ADMIN_PATH);
  });
}
