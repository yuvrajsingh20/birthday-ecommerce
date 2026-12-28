/**
 * The cards' small pictures in the bill and the exit reminder (builder/checkout.js), 64 × 64: a sealed
 * letter, a poster, a hot-water bottle and an invitation.
 */
const svg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;

const THUMBS = {
  apology: svg('<rect x="6" y="16" width="52" height="36" rx="3" fill="#f7cf6b"/><path d="M7 19.8l25 18.2 25-18.2" fill="none" stroke="#c98b1c" stroke-width="2" stroke-linejoin="round"/><path d="M7.4 49l17.6-16M56.6 49L39 33" fill="none" stroke="#e0aa3e" stroke-width="1.6"/><circle cx="32" cy="38" r="8.5" fill="#b3263c"/><path d="M32 42.6l-3.9-3.8a2.5 2.5 0 013.9-3.1 2.5 2.5 0 013.9 3.1z" fill="#f7d9dd"/>'),
  series: svg('<rect x="13" y="4" width="38" height="56" rx="2" fill="#17131a"/><rect x="16" y="7" width="32" height="36" fill="#c4122f"/><circle cx="27" cy="25" r="6" fill="#f6d9b8"/><circle cx="38" cy="23" r="6.4" fill="#e7b58c"/><path d="M17 43c0-7 4-11 10-11s10 4 10 11zM28 43c0-8 4-13 10-13s10 5 10 13z" fill="#2a2030"/><path d="M19 49h26M23 54h18" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>'),
  period: svg('<path d="M27 4h10v10H27z" fill="#8f1a38"/><path d="M22 13h20l-2 5h-16z" fill="#c8254f"/><path d="M24 18h16c9 3 11 9 11 18v16a8 8 0 01-8 8H21a8 8 0 01-8-8V36c0-9 2-15 11-18z" fill="#e4476d"/><path d="M19 34c0-6 2-9 6-11" fill="none" stroke="#f7a5b8" stroke-width="2.6" stroke-linecap="round"/><path d="M32 50l-8.6-8.4a5.6 5.6 0 018.6-7 5.6 5.6 0 018.6 7z" fill="#fff1f3"/>'),
  wedding: svg('<rect x="12" y="4" width="40" height="56" rx="2" fill="#7d1530"/><path d="M17 58V26c0-10 7-13 15-19 8 6 15 9 15 19v32z" fill="#fdf3e2"/><path d="M21 56V28c0-8 5-10 11-15 6 5 11 7 11 15v28" fill="none" stroke="#c9963f" stroke-width="1.6"/><g transform="translate(9 11.5) scale(.72)"><g fill="#d8718e"><path d="M31.4 41C26 42.6 21 40.6 19 35.6 24 34.8 28.6 36.6 31.4 41z"/><path d="M32.6 41C38 42.6 43 40.6 45 35.6 40 34.8 35.4 36.6 32.6 41z"/></g><g fill="#b3364f"><path d="M31.6 40.6C26 39 23.4 34.4 24.4 29 28.8 30.2 31.4 34.6 31.6 40.6z"/><path d="M32.4 40.6C38 39 40.6 34.4 39.6 29 35.2 30.2 32.6 34.6 32.4 40.6z"/></g><path d="M32 41C28.2 36.6 28.2 29.8 32 25.4 35.8 29.8 35.8 36.6 32 41z" fill="#8f1a38"/></g><path d="M26 47h12M28 51h8" stroke="#a87b32" stroke-width="1.6" stroke-linecap="round"/>'),
};

export const cardThumb = (id) => THUMBS[id] || THUMBS.apology;
