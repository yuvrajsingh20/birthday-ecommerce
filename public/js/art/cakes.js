/**
 * Cake thumbnails for the builder's cake picker (original artwork, inline SVG).
 */
export const FLAVOURS = {
  chocolate: {
    tile: ['#f1ddd2', '#fffaf7'],
    sponge: '#6e3b28',
    spongeDark: '#56291b',
    stripe: '#a4674a',
    top: '#3a1a12',
    topShine: '#5b2d20',
  },
  strawberry: {
    tile: ['#fcdbe5', '#fffafb'],
    sponge: '#f4a3b8',
    spongeDark: '#e98aa3',
    stripe: '#fff3f6',
    top: '#fffafc',
    topShine: '#ffffff',
  },
  vanilla: {
    tile: ['#fbedc4', '#fffdf6'],
    sponge: '#f2cd73',
    spongeDark: '#e7b955',
    stripe: '#fff4d4',
    top: '#fffaf0',
    topShine: '#ffffff',
  },
};

function toppings(flavour) {
  if (flavour === 'chocolate') {
    return `
      <path d="M19 29.6 l3.2-3.4 1.6 4z" fill="#2a120c"/>
      <path d="M41.5 29.4 l2.6-3.8 1.9 3.6z" fill="#2a120c"/>
      <circle cx="24" cy="31" r="0.9" fill="#f4c64e"/>
      <circle cx="37.5" cy="30.4" r="0.9" fill="#f4c64e"/>
      <circle cx="29" cy="32" r="0.8" fill="#f4c64e"/>
      <circle cx="44" cy="31.6" r="0.8" fill="#f4c64e"/>
      <circle cx="20.5" cy="32.2" r="0.7" fill="#f4c64e"/>`;
  }
  if (flavour === 'strawberry') {
    return `
      <g transform="translate(40 24.6) rotate(18)">
        <path d="M0 -3.6 C3.4 -3.6 4.2 0.2 0 5 C-4.2 0.2 -3.4 -3.6 0 -3.6z" fill="#e2405f"/>
        <path d="M-2.6 -3.4 L0 -5.6 L2.6 -3.4 L0 -2.4z" fill="#3e9b50"/>
        <circle cx="-1" cy="-0.6" r="0.35" fill="#ffd3dc"/><circle cx="1.2" cy="0.6" r="0.35" fill="#ffd3dc"/><circle cx="0" cy="2.2" r="0.35" fill="#ffd3dc"/>
      </g>
      <g transform="translate(22 26.2) rotate(-14) scale(0.8)">
        <path d="M0 -3.6 C3.4 -3.6 4.2 0.2 0 5 C-4.2 0.2 -3.4 -3.6 0 -3.6z" fill="#e2405f"/>
        <path d="M-2.6 -3.4 L0 -5.6 L2.6 -3.4 L0 -2.4z" fill="#3e9b50"/>
      </g>`;
  }
  return `
    <circle cx="41" cy="25.4" r="3.1" fill="#d42a3f"/>
    <circle cx="40" cy="24.4" r="0.9" fill="#ff9aa6"/>
    <path d="M41 22.4 q1.6 -4 4.4 -5" fill="none" stroke="#5a8f3a" stroke-width="0.9" stroke-linecap="round"/>
    <rect x="21" y="29.4" width="2.6" height="0.9" rx="0.45" fill="#ff7aa8" transform="rotate(-25 22 30)"/>
    <rect x="27" y="31.4" width="2.6" height="0.9" rx="0.45" fill="#5bc0eb" transform="rotate(20 28 32)"/>
    <rect x="33" y="30" width="2.6" height="0.9" rx="0.45" fill="#9b7bf0" transform="rotate(-10 34 30)"/>
    <rect x="45" y="30.8" width="2.6" height="0.9" rx="0.45" fill="#f6c65b" transform="rotate(30 46 31)"/>
    <rect x="18.6" y="31.8" width="2.4" height="0.9" rx="0.45" fill="#7fd18b" transform="rotate(12 19 32)"/>`;
}

/** Markup for a small cake illustration (64x64 viewBox). Trusted art only. */
export function cakeThumb(flavour) {
  const f = FLAVOURS[flavour] || FLAVOURS.chocolate;
  const id = `ck-${flavour}`;
  return `
<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}-tile" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${f.tile[0]}"/><stop offset="1" stop-color="${f.tile[1]}"/>
    </linearGradient>
    <linearGradient id="${id}-body" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${f.spongeDark}"/><stop offset="0.35" stop-color="${f.sponge}"/><stop offset="1" stop-color="${f.spongeDark}"/>
    </linearGradient>
    <radialGradient id="${id}-flame" cx="0.5" cy="0.7" r="0.6">
      <stop offset="0" stop-color="#fff6c2"/><stop offset="0.5" stop-color="#ffc23d"/><stop offset="1" stop-color="#ff7a1a"/>
    </radialGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#${id}-tile)"/>
  <ellipse cx="32" cy="52.5" rx="24" ry="4.2" fill="#3b1d14" opacity="0.08"/>
  <ellipse cx="32" cy="50.8" rx="23" ry="4" fill="#ffffff" stroke="#ead7cc" stroke-width="0.8"/>
  <path d="M12 30 H52 V46.5 C52 49 43 50.6 32 50.6 C21 50.6 12 49 12 46.5 Z" fill="url(#${id}-body)"/>
  <path d="M12 38.2 C20 39.6 44 39.6 52 38.2 V41 C44 42.4 20 42.4 12 41 Z" fill="${f.stripe}"/>
  <ellipse cx="32" cy="30" rx="20" ry="4.6" fill="${f.top}"/>
  <path d="M12 30 C12 34 14.2 35.6 15.6 33.8 C16.4 32.8 16.6 38.6 19.4 38.4 C22 38.2 21.2 33.6 23.4 33.8 C25.4 34 25 36.6 27.4 36.4 C29.6 36.2 29 33.4 31.2 33.6 C33.4 33.8 32.8 39.8 35.8 39.6 C38.6 39.4 37.6 33.4 39.8 33.6 C41.6 33.8 41.4 36 43.6 35.8 C45.8 35.6 45.4 32.8 47.4 33 C49.2 33.2 49.4 35.4 50.8 34.4 C52 33.6 52 31.6 52 30 Z" fill="${f.top}"/>
  <ellipse cx="27" cy="28.6" rx="7" ry="1.3" fill="${f.topShine}" opacity="0.35"/>
  ${toppings(flavour)}
  <rect x="30.4" y="13.5" width="3.2" height="15" rx="1.2" fill="#ffffff" stroke="#f3c6d3" stroke-width="0.6"/>
  <path d="M30.6 16.5 L33.4 15 M30.6 20 L33.4 18.5 M30.6 23.5 L33.4 22 M30.6 27 L33.4 25.5" stroke="#ff8fab" stroke-width="1" stroke-linecap="round"/>
  <path d="M32 13.5 V11.6" stroke="#4a3530" stroke-width="0.8" stroke-linecap="round"/>
  <path class="cake-flame" d="M32 4.4 C34.8 7.6 35.6 10.2 32 12.4 C28.4 10.2 29.2 7.6 32 4.4 Z" fill="url(#${id}-flame)"/>
</svg>`;
}
