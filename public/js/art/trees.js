/**
 * Tree thumbnails for the Christmas builder's tree picker (original artwork, inline SVG), drawn in
 * the same colours as the trees in the film (film/scenes/xtree.js).
 */
const LOOKS = {
  classic: { light: '#4fbd87', dark: '#14613f', edge: '#8fe0b4', bulbs: ['#ffb347', '#ffd98c'] },
  rose: { light: '#ffb3cb', dark: '#c4467a', edge: '#ffe0ea', bulbs: ['#ff5d6c', '#59d090', '#63bcff', '#ffd37a'] },
  snow: { light: '#ffffff', dark: '#a6c2d2', edge: '#ffffff', bulbs: ['#f0445a', '#ffc95c'] },
};

/** Where the bulbs hang: two swags across the tree. */
const BULBS = [[25.4, 31.6], [29.6, 33.4], [34.4, 33.4], [38.6, 31.6], [21.6, 43.2], [26.6, 45.6], [32, 46.4], [37.4, 45.6], [42.4, 43.2]];

/** 64x64 SVG markup of one tree; unknown looks fall back to the evergreen. */
export function treeThumb(look) {
  const c = LOOKS[look] || LOOKS.classic;
  const id = `tr-${LOOKS[look] ? look : 'classic'}`;
  const bulbs = BULBS.map(([x, y], i) => {
    const fill = c.bulbs[i % c.bulbs.length];
    return `<circle cx="${x}" cy="${y}" r="3" fill="${fill}" opacity="0.28"/><circle cx="${x}" cy="${y}" r="1.55" fill="${fill}"/>`;
  }).join('');
  return `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1236"/><stop offset="1" stop-color="#6d4b84"/></linearGradient>
      <linearGradient id="${id}-leaf" x1="0.2" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="${c.light}"/><stop offset="1" stop-color="${c.dark}"/></linearGradient>
    </defs>
    <rect width="64" height="64" fill="url(#${id}-sky)"/>
    <g fill="#fff" opacity="0.75"><circle cx="9" cy="14" r="0.8"/><circle cx="53" cy="11" r="0.9"/><circle cx="14" cy="33" r="0.7"/><circle cx="51" cy="28" r="0.7"/><circle cx="21" cy="7" r="0.6"/></g>
    <path d="M0 56.5Q16 51 32 53.5T64 52V64H0Z" fill="#f4ecfa"/>
    <rect x="29.6" y="49" width="4.8" height="7" rx="1" fill="#7a4a34"/>
    <path d="M32 12.5C34.4 18 38 22.5 42 25.6Q40 27 37.6 26.6C40.6 31.4 44 34.8 47.8 37.4Q45 39 42 38.4C44.6 43 47.6 46.4 51 49.2Q41.6 53.4 32 53.4T13 49.2C16.4 46.4 19.4 43 22 38.4Q19 39 16.2 37.4C20 34.8 23.4 31.4 26.4 26.6Q24 27 22 25.6C26 22.5 29.6 18 32 12.5Z" fill="url(#${id}-leaf)"/>
    <path d="M22.4 29.6Q32 36.4 41.6 29.6M18.6 41.2Q32 50.6 45.4 41.2" fill="none" stroke="${c.edge}" stroke-width="0.7" opacity="0.55"/>
    ${bulbs}
    <path d="M32 5.4l2 4.3 4.7.6-3.5 3.2.9 4.7L32 15.9l-4.1 2.3.9-4.7-3.5-3.2 4.7-.6z" fill="#ffd66b" stroke="#fff3c9" stroke-width="0.5" stroke-linejoin="round"/>
  </svg>`;
}
