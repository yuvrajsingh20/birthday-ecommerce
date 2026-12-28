/**
 * The maker's small drawings, all ours: light from the upper left, three tones for each material, no outlines.
 * Trusted markup for fromHTML() (core/dom.js); they say nothing to a screen reader, the words beside them do.
 *
 *   SIGNS[id]    one for each celebration (copy.js CELEBRATIONS), 40 x 40
 *   THINGS[id]   the three things a buyer gets: 'video', 'poster', 'link', 40 x 40
 *   MARKS[name]  'calendar', 'chevron', 'check', 'replay', 'pause', 'play': in the colour of the text, 24 x 24
 */
const art = (body) => `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">${body}</svg>`;
const line = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

/** A ball of sweet dough: its shade, itself, and the light on it. */
const laddoo = (x, y) => `<circle cx="${x}" cy="${y}" r="6.6" fill="#c9650f"/><circle cx="${x - 0.5}" cy="${y - 0.6}" r="5.9" fill="#ee9226"/><path d="M${x - 4} ${y - 2.2}a4.6 4.6 0 013.6-3" fill="none" stroke="#fcc873" stroke-width="1.7" stroke-linecap="round"/><path d="M${x + 1.6} ${y + 1.6}h.1M${x - 1.8} ${y + 2.4}h.1M${x + 2.8} ${y - 1.6}h.1" stroke="#c9650f" stroke-width="1.5" stroke-linecap="round"/>`;

export const SIGNS = Object.freeze({
  // a cone of henna, tied at the top, and the curl it has just drawn
  mehendi: art(`
    <path d="M6.5 34.5c3.4 1.9 7.6.9 8.4-1.9.7-2.6-2.9-3.8-3.9-1.6-1.2 2.9 4.3 5.6 9.5 3.4 3.4-1.4 5.7-1.3 8.7.2" fill="none" stroke="#7c3a17" stroke-width="2" stroke-linecap="round"/>
    <path d="M8.2 27.6L22.6 5.4c4.6 1 8.5 3.9 10.2 8.2z" fill="#4d7a3d"/>
    <path d="M8.2 27.6L22.6 5.4c1.6.35 3.1.9 4.4 1.7z" fill="#86ad63"/>
    <path d="M8.2 27.6l22.3-17.8c1 1.1 1.8 2.4 2.3 3.8z" fill="#33562b"/>
    <path d="M22.6 5.4l2.6-3.2c4.9 1 9 4.2 10.7 8.9l-3.1 2.5c-1.7-4.3-5.6-7.2-10.2-8.2z" fill="#c99b45"/>
    <path d="M22.6 5.4l2.6-3.2c1.8.36 3.4 1 4.9 1.9l-3 3c-1.4-.8-2.9-1.4-4.5-1.7z" fill="#efd592"/>`),
  // a brass bowl of turmeric with a mango leaf in it
  haldi: art(`
    <ellipse cx="20" cy="35.4" rx="9.5" ry="1.9" fill="#5b2a17" opacity=".18"/>
    <path d="M22.5 17.5C23 9.4 28 4.3 35.6 3.4c.5 7.5-3.8 13.3-10.8 15.6z" fill="#5c8a43"/>
    <path d="M22.5 17.5C23 9.4 28 4.3 35.6 3.4 30.4 7.6 26.4 12.4 24 18.4z" fill="#8bb364"/>
    <path d="M8 18.6c1.3-5 6.2-7.6 12-7.6s10.7 2.6 12 7.6z" fill="#e9a312"/>
    <path d="M8 18.6c1.3-5 6.2-7.6 12-7.6 1.6 0 3.1.2 4.5.55-5.6.45-9.9 2.9-11.7 7.05z" fill="#ffd35c"/>
    <path d="M5 18h30c0 8.2-4.5 13.6-9.6 15.3l1 2.3H13.6l1-2.3C9.5 31.6 5 26.2 5 18z" fill="#b98a38"/>
    <path d="M5 18h9.5c.2 7 2.2 12.6 5 15.9l-5.9-.6C9.5 31.6 5 26.2 5 18z" fill="#e4c47d"/>
    <path d="M28.6 18H35c0 8.2-4.5 13.6-9.6 15.3l-2.4.6c3.2-3.3 5.3-9 5.6-15.9z" fill="#8a6225"/>
    <path d="M4.3 16.7h31.4v2.5H4.3z" fill="#d3aa57"/><path d="M4.3 16.7h15v1.1h-15z" fill="#f6e3ae"/>`),
  // a dholak, seen from the side
  sangeet: art(`
    <ellipse cx="20.5" cy="33.8" rx="14" ry="2" fill="#5b2a17" opacity=".18"/>
    <path d="M7.5 12.5C13 8.8 27 8.8 32.5 12.5v15.6C27 31.8 13 31.8 7.5 28.1z" fill="#9c3f25"/>
    <path d="M7.5 12.5C13 8.8 27 8.8 32.5 12.5v3.7C27 12.9 13 12.9 7.5 16.2z" fill="#c96a45"/>
    <path d="M7.5 23.8c5.5 3.4 19.5 3.4 25 0v4.3C27 31.8 13 31.8 7.5 28.1z" fill="#6f2817"/>
    <path d="M9 13.2l4.6 16.4 4.7-18.8 4.3 19 4.5-18.4L31.5 28" fill="none" stroke="#f3dfb4" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M12.3 23.3l1.3 4.6 1.3-5zM20.9 23.6l1.5 5.5 1.4-5.7z" fill="#e0b254"/>
    <ellipse cx="7.3" cy="20.3" rx="4" ry="8.9" fill="#d9b06a"/><ellipse cx="6.9" cy="20.3" rx="3" ry="7.5" fill="#fbf0d8"/><ellipse cx="6.7" cy="20.3" rx="1.35" ry="3.5" fill="#4a2a20"/>
    <path d="M32.5 11.7c2.3.5 4 4.2 4 8.6s-1.7 8.1-4 8.6c-1.2-2-1.9-5-1.9-8.6s.7-6.6 1.9-8.6z" fill="#d9b06a"/><path d="M32.5 11.7c1.9.4 3.3 3 3.8 6.3l-5.5-.4c.2-2.3.8-4.3 1.7-5.9z" fill="#f0d59b"/>`),
  // laddoos on a plate: the families have said yes
  engagement: art(`
    <ellipse cx="20" cy="33.6" rx="16.5" ry="2.3" fill="#5b2a17" opacity=".16"/>
    ${laddoo(12.3, 23.2)}${laddoo(27.7, 23.2)}${laddoo(20, 24.4)}${laddoo(20, 12.8)}
    <path d="M3 27.6h34c-1.6 3.9-6.4 6-17 6s-15.4-2.1-17-6z" fill="#b98a38"/>
    <path d="M3 27.6h15.5c-1.5 2.4-1.7 4.3-1.2 6C8.3 33.2 4.4 31.1 3 27.6z" fill="#dcb866"/>
    <path d="M2.3 26.5h35.4v2H2.3z" fill="#e7ca86"/>`),
  // a cold drink with a slice of lime
  cocktail: art(`
    <ellipse cx="19" cy="35.8" rx="9.5" ry="1.8" fill="#5b2a17" opacity=".18"/>
    <path d="M22.6 4.2l5.3-1.6" stroke="#b32a46" stroke-width="2" stroke-linecap="round"/><path d="M22.6 4.2l-3 20" stroke="#b32a46" stroke-width="2" stroke-linecap="round"/>
    <path d="M8 9.5h22l-2.8 25.3a1.5 1.5 0 01-1.5 1.2H12.3a1.5 1.5 0 01-1.5-1.2z" fill="#d7e6e4" opacity=".85"/>
    <path d="M9.1 16.5h19.8l-1.9 16.2a1 1 0 01-1 .8H12a1 1 0 01-1-.8z" fill="#e58a2c"/>
    <path d="M9.1 16.5h6.6l1.2 17H12a1 1 0 01-1-.8z" fill="#f8b659"/>
    <path d="M17.5 18.3l5.6-1.2 1.2 5.6-5.6 1.2z" fill="#fbdcae"/><path d="M14.2 24.6l4.6 1-1 4.6-4.6-1z" fill="#fbdcae" opacity=".8"/>
    <path d="M10.2 11.5l1.7 19" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".8"/>
    <circle cx="29.4" cy="11.4" r="7" fill="#5f9440"/><circle cx="29.4" cy="11.4" r="5.7" fill="#e3efb4"/>
    <path d="M29.4 6.6v9.6M25.2 9l8.4 4.8M25.2 13.8L33.6 9" stroke="#8cba52" stroke-width="1.3"/>`),
  // a full plate from above
  reception: art(`
    <ellipse cx="21" cy="22.2" rx="17.2" ry="16.4" fill="#5b2a17" opacity=".16"/>
    <circle cx="20" cy="20" r="17.5" fill="#b98a38"/><path d="M20 2.5a17.5 17.5 0 00-12.4 29.9L32.4 7.6A17.4 17.4 0 0020 2.5z" fill="#e4c47d"/><circle cx="20" cy="20" r="14.9" fill="#cfa650"/>
    <circle cx="13.4" cy="12.8" r="5" fill="#8a6225"/><circle cx="13.4" cy="12.8" r="3.9" fill="#d8471f"/><path d="M10.9 11.8a3 3 0 012.4-1.8" stroke="#f79a6b" stroke-width="1.3" stroke-linecap="round" fill="none"/>
    <circle cx="25.4" cy="11.8" r="5" fill="#8a6225"/><circle cx="25.4" cy="11.8" r="3.9" fill="#f0b428"/><path d="M22.9 10.8a3 3 0 012.4-1.8" stroke="#ffe39a" stroke-width="1.3" stroke-linecap="round" fill="none"/>
    <circle cx="30" cy="22.6" r="4.4" fill="#8a6225"/><circle cx="30" cy="22.6" r="3.4" fill="#5b8a3e"/><path d="M27.9 21.7a2.6 2.6 0 012-1.5" stroke="#a5c97b" stroke-width="1.2" stroke-linecap="round" fill="none"/>
    <path d="M8 23.6c2.6-3.6 9.4-3.9 12.2-.3 2.1 2.7 1 6.9-2.6 8.2-4.7 1.7-12-2.9-9.6-7.9z" fill="#fffaf0"/><path d="M9.3 25.3c2.3-2.9 6.3-3.3 9-1.2" stroke="#eadcc0" stroke-width="1.2" stroke-linecap="round" fill="none"/>
    <path d="M21 31.3c.3-2.8 3-4.4 6.5-3.2-.5 2.7-3 4.3-6.5 3.2z" fill="#e8b777"/>`),
  // a paper lantern
  other: art(`
    <path d="M20 1.5v5" stroke="#8a6225" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M14.5 6.3h11l1 2.7h-13z" fill="#b98a38"/><path d="M14.5 6.3h5l-.3 2.7h-5.7z" fill="#e4c47d"/>
    <path d="M13.5 9h13L33 18.5 26.5 28h-13L7 18.5z" fill="#c22f4d"/>
    <path d="M13.5 9h3.9L14.7 18.5 17.4 28h-3.9L7 18.5z" fill="#e2607a"/><path d="M22.6 9h3.9L33 18.5 26.5 28h-3.9l2.7-9.5z" fill="#8f1a36"/>
    <path d="M20 12.2c3.2 2.3 3.8 4.2 3.8 6.3s-.6 4-3.8 6.3c-3.2-2.3-3.8-4.2-3.8-6.3s.6-4 3.8-6.3z" fill="#ffdf8e"/>
    <path d="M13.5 28h13l-1 2.6h-11z" fill="#b98a38"/><path d="M13.5 28h5.7l.3 2.6h-5z" fill="#e4c47d"/>
    <path d="M16.3 30.6v5M20 30.6v7.4M23.7 30.6v5" stroke="#c9963f" stroke-width="1.5" stroke-linecap="round"/>`),
});

export const THINGS = Object.freeze({
  // a phone that plays it
  video: art(`
    <path d="M12 36.7h18a2.5 2.5 0 002.5-2.5V6.5" fill="none" stroke="#5b2a17" stroke-width="2" opacity=".14"/>
    <rect x="9.5" y="2.5" width="21" height="33" rx="3.4" fill="#3a1220"/><path d="M12.9 2.5h9.6L9.5 26V5.9a3.4 3.4 0 013.4-3.4z" fill="#5f2437"/>
    <rect x="11.7" y="5.2" width="16.6" height="27.6" rx="1.4" fill="#f9eeda"/>
    <path d="M11.7 32.8V17.5c0-5.2 4.4-6.4 8.3-9.7 3.9 3.3 8.3 4.5 8.3 9.7v15.3z" fill="#b32a46"/><path d="M11.7 17.5c0-5.2 4.4-6.4 8.3-9.7 1 .85 2.1 1.55 3.2 2.25L11.7 26z" fill="#cf5068"/>
    <path d="M17 15.5l8 5.2-8 5.2z" fill="#fff6e2"/>`),
  // a printed sheet on two nails
  poster: art(`
    <path d="M9.7 8.2l23.6.4-.5 27.6-23.5-.3z" fill="#5b2a17" opacity=".15"/>
    <path d="M7.7 5.5h23.6v28.3H7.7z" fill="#fbf4e4"/><path d="M25.2 33.8l6.1-6.3v6.3z" fill="#d9c69c"/><path d="M25.2 33.8c.6-2.2.5-4.3-.3-6.1 2.3.7 4.5.6 6.4-.2z" fill="#eadcc0"/>
    <path d="M11 30V15.3c0-4.6 4.8-5.4 8.5-8.2 3.7 2.8 8.5 3.6 8.5 8.2v9.5" fill="none" stroke="#c39543" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M14.5 16.4h10M15.9 19.6h7.2" stroke="#8a1a34" stroke-width="1.7" stroke-linecap="round"/><path d="M19.5 23.2c1.7 1.1 1.7 3 0 4.5-1.7-1.5-1.7-3.4 0-4.5z" fill="#d0465f"/><path d="M19 27.7c-2.4.4-3.8-.6-4.3-2.5 2-.4 3.7.5 4.3 2.5zM20 27.7c2.4.4 3.8-.6 4.3-2.5-2-.4-3.7.5-4.3 2.5z" fill="#e58a9c"/>
    <circle cx="10" cy="7.7" r="1.5" fill="#8a6225"/><circle cx="29" cy="7.7" r="1.5" fill="#8a6225"/><circle cx="9.6" cy="7.3" r=".6" fill="#f0d59b"/><circle cx="28.6" cy="7.3" r=".6" fill="#f0d59b"/>`),
  // a letter with a wax seal
  link: art(`
    <path d="M5 12.5h32.5v21H5z" fill="#5b2a17" opacity=".15"/>
    <path d="M2.7 9.5h33v21.7h-33z" fill="#f0dcc0"/><path d="M2.7 31.2l13.6-12h5.8l13.6 12z" fill="#fbefdb"/><path d="M2.7 9.5l13.6 9.7-13.6 12z" fill="#e6cda9"/><path d="M35.7 9.5l-13.6 9.7 13.6 12z" fill="#dcc096"/>
    <path d="M2.7 9.5h33L20.6 22a2.2 2.2 0 01-2.8 0z" fill="#fff7e8"/><path d="M2.7 9.5L17.8 22a2.2 2.2 0 002.8 0L35.7 9.5" fill="none" stroke="#d5b88a" stroke-width=".9"/>
    <path d="M19.2 15.8c1.2-.7 2.3.3 3.4.7 1.2.5 1.7 1.5 1.7 2.7 0 1 .7 2-.1 3.1-.7 1-1.4 2.1-2.7 2.3-1.2.2-2.3 1-3.5.4-1.1-.6-2.5-.9-3-2.2-.4-1.1-1-2.2-.4-3.4.5-1.1.6-2.5 1.9-2.9.9-.3 1.7-.3 2.7-.7z" fill="#a01c39"/>
    <path d="M19.2 15.8c1.2-.7 2.3.3 3.4.7l-7.6 6.9c-.4-1.1-1-2.2-.4-3.4.5-1.1.6-2.5 1.9-2.9.9-.3 1.7-.3 2.7-.7z" fill="#cf4a62"/>
    <path d="M19.2 18c1.3 1.2 1.3 3 0 4.6-1.3-1.6-1.3-3.4 0-4.6z" fill="#f4c3c9"/>`),
});

export const MARKS = Object.freeze({
  calendar: line('<path d="M4 6.5h16v13.5H4zM4 10.8h16M8.3 4v4M15.7 4v4"/><path d="M8.2 14.3h.1M12 14.3h.1M15.8 14.3h.1M8.2 17.1h.1M12 17.1h.1" stroke-width="2.2"/>'),
  chevron: line('<path d="M6.5 9.5L12 15l5.5-5.5"/>'),
  check: line('<path d="M5 12.7l4.6 4.5L19 7.3"/>'),
  replay: line('<path d="M5.2 12a6.9 6.9 0 102.3-5.1"/><path d="M4.8 4.2l2.5 3-3.3 1.9"/>'),
  pause: line('<path d="M8.8 6v12M15.2 6v12" stroke-width="2.8"/>'),
  play: line('<path d="M8 5.7l10 6.3-10 6.3z" fill="currentColor"/>'),
});
