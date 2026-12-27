/**
 * Our own drawings for a recap without photos yet: a couple's year in small SVG pictures.
 *   SAMPLE_MOMENTS, SAMPLE_ROLL  what a buyer sees in the maker's preview before adding photos
 *   HEART_PRINTS                 quiet prints for a recipient when a moment has no photo
 * Each is { url, w, h } with a data: address, like an uploaded photo.
 */

/* ------------------------------------------------------------------ a small drawing kit */
const attrs = (more) => Object.entries(more).map(([k, v]) => ` ${k}="${v}"`).join('');
const disc = (x, y, r, fill, more = {}) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${attrs(more)}/>`;
const oval = (x, y, rx, ry, fill, more = {}) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${attrs(more)}/>`;
const box = (x, y, w, h, fill, r = 0, more = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${attrs(more)}/>`;
const shape = (d, fill, more = {}) => `<path d="${d}" fill="${fill}"${attrs(more)}/>`;
const line = (d, colour, width, more = {}) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${attrs(more)}/>`;
const group = (more, ...inside) => `<g${attrs(more)}>${inside.join('')}</g>`;
const many = (list, draw) => list.map((item, i) => draw(item, i)).join('');

/** fill="url(#id)": colours from top to bottom, or from left to right with across. */
const shade = (id, colours, across = false) => `<linearGradient id="${id}" x1="0" y1="0" x2="${across ? 1 : 0}" y2="${across ? 0 : 1}">${many(colours, (c, i) => `<stop offset="${i / (colours.length - 1)}" stop-color="${c}"/>`)}</linearGradient>`;
/** A soft light: the colour in the middle, nothing at the rim. */
const light = (id, colour, strength = 1) => `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${strength}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`;

function picture(w, h, ...inside) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inside.join('')}</svg>`;
  // Only what a data: address cannot hold is escaped, which keeps these a third smaller.
  const safe = svg.replace(/"/g, "'").replace(/[%#<>]/g, (c) => encodeURIComponent(c));
  return { url: `data:image/svg+xml,${safe}`, w, h };
}

/** Out-of-focus lights: [x, y, radius, colour, opacity]. */
const blur = (list) => many(list, ([x, y, r, colour, o]) => disc(x, y, r, colour, { opacity: o }));
const steam = (x, y, tall, o = 0.5) => line(`M${x} ${y}c-14-${tall * 0.2} 14-${tall * 0.3} 0-${tall * 0.55}s10-${tall * 0.25} 0-${tall * 0.45}`, '#fff6ea', 7, { opacity: o });
const heart = (x, y, size, fill, more = {}) => `<path transform="translate(${x} ${y}) scale(${size / 100})" d="M0 42C-26 20-50 4-50-18-50-34-38-44-25-44-14-44-5-38 0-28 5-38 14-44 25-44 38-44 50-34 50-18 50 4 26 20 0 42z" fill="${fill}"${attrs(more)}/>`;

/* ------------------------------------------------------------------ the three moments */
/** A café table by the window, two cups on it. */
function cafe() {
  const cup = (x, y, colour, dark, side) => [
    oval(x, y + 66, 104, 31, '#3a1420', { opacity: 0.25 }),
    oval(x, y + 58, 96, 28, '#fff3e2'),
    oval(x, y + 55, 70, 18, '#e8cfb8'),
    line(`M${x + side * 56} ${y - 2}c${side * 44}-10 ${side * 46} 38 ${side * 6} 38`, colour, 13),
    shape(`M${x - 66} ${y - 18}c0 44 20 78 42 78h48c22 0 42-34 42-78z`, colour),
    shape(`M${x + 20} ${y + 60}h4c22 0 42-34 42-78h-26c0 40-4 66-20 78z`, dark, { opacity: 0.35 }),
    oval(x, y - 18, 66, 19, '#fff8ee'),
    oval(x, y - 16, 57, 14, '#a5623a'),
    oval(x, y - 15, 44, 10, '#d9a06a'),
    `<g transform="translate(${x} ${y - 15}) scale(1 .42)">${heart(0, 0, 38, '#fff3e0')}</g>`,
  ].join('');
  return picture(600, 800,
    shade('wall', ['#3b1525', '#6a2933', '#8a4238']),
    shade('dusk', ['#2f2447', '#7a3b5e', '#e58d62']),
    shade('wood', ['#e2a670', '#b26a43']),
    light('lamp', '#ffc98f', 0.9),
    box(0, 0, 600, 800, 'url(#wall)'),
    shape('M70 500V210C70 90 170 40 300 40s230 50 230 170v290z', '#2b0f1b'),
    shape('M84 500V212C84 104 178 56 300 56s216 48 216 156v288z', 'url(#dusk)'),
    blur([[130, 330, 34, '#ffb36b', 0.55], [190, 250, 22, '#ff8f7d', 0.5], [232, 372, 28, '#ffd28a', 0.6], [168, 432, 40, '#ff9d6e', 0.4], [262, 205, 16, '#ffe0a8', 0.6], [360, 300, 26, '#ffc07a', 0.5], [418, 236, 18, '#ff9aa0', 0.55], [452, 348, 38, '#ffb876', 0.5], [392, 408, 24, '#ffe3b0', 0.6], [486, 420, 26, '#ff8f7d', 0.45], [330, 440, 34, '#ffc98c', 0.4]]),
    line('M300 50v450M84 282h432', '#2b0f1b', 12),
    box(48, 492, 504, 26, '#54202b', 6),
    line('M300 0v112', '#1f0a13', 6),
    disc(300, 200, 270, 'url(#lamp)', { opacity: 0.6 }),
    shape('M222 176c0-46 34-72 78-72s78 26 78 72z', '#c9583f'),
    shape('M300 104c44 0 78 26 78 72h-40c0-40-14-66-38-72z', '#8f3530', { opacity: 0.6 }),
    oval(300, 177, 78, 12, '#ffe9b8'),
    oval(300, 712, 330, 146, '#6d3526'),
    oval(300, 690, 330, 146, 'url(#wood)'),
    oval(300, 650, 230, 78, '#f7cf98', { opacity: 0.4 }),
    // the rose between them
    line('M302 610c-4-40 6-70 0-112', '#4f6b4a', 6),
    shape('M302 552c-30-4-40-24-40-38 24 0 38 14 40 38zM304 534c24-6 34-22 34-36-20 2-32 14-34 36z', '#6f8f61'),
    disc(302, 484, 27, '#d8505a'),
    line('M290 492c2 12 24 12 26-2-2-14-22-12-20 0 2 6 10 6 12 0M282 478c4-16 34-20 40-2', '#a83044', 5),
    shape('M278 572h48l-6 66c-1 8-35 8-36 0z', '#e9f0ea', { opacity: 0.55 }),
    line('M286 584l4 48', '#fff', 4, { opacity: 0.8 }),
    steam(150, 556, 120), steam(182, 550, 150, 0.4), steam(424, 566, 130), steam(456, 572, 110, 0.4),
    cup(166, 616, '#fbe9d3', '#b98663', -1),
    cup(438, 634, '#cf6a62', '#7e2c38', 1),
    // a spoon and a biscuit
    group({ transform: 'rotate(-14 300 744)' }, oval(300, 750, 62, 18, '#5a2a22', { opacity: 0.3 }), oval(300, 742, 60, 18, '#fff3e2'), oval(286, 734, 26, 13, '#d9934f'), oval(314, 736, 26, 13, '#c47f41'), many([276, 288, 300, 312, 324], (x) => disc(x, 733, 2.4, '#6b3524'))),
    box(0, 0, 600, 800, 'url(#lamp)', 0, { opacity: 0.12 }));
}

/** A road over the hills, and a small yellow car on it. */
function road() {
  const cypress = (x, y, k) => shape(`M${x} ${y - 130 * k}c${16 * k} ${40 * k} ${20 * k} ${80 * k} ${10 * k} ${130 * k}h${-20 * k}c${-10 * k}-${50 * k} ${-6 * k}-${90 * k} ${10 * k}-${130 * k}z`, '#253733');
  return picture(600, 800,
    shade('sky', ['#4f2a5e', '#a3405f', '#ea7858', '#ffc680', '#ffe0a3']),
    shade('far', ['#c0626f', '#90456a']),
    shade('mid', ['#8a4467', '#553052']),
    shade('near', ['#6d5b4f', '#3a4c41', '#24363a']),
    shade('way', ['#ffc995', '#b5737a', '#6b4a61', '#4a3850']),
    light('sun', '#fff3c4', 0.95),
    box(0, 0, 600, 560, 'url(#sky)'),
    disc(330, 392, 300, 'url(#sun)', { opacity: 0.8 }),
    disc(330, 392, 58, '#fff4cf'),
    group({ fill: '#ffd3a6', opacity: 0.55 },
      '<path d="M30 236c22-26 54-22 66-10 18-24 60-20 70 6 22-6 42 4 46 18H14c0-8 6-14 16-14zM372 158c18-22 48-18 60-4 20-18 50-8 56 12 24-4 44 6 50 20H352c0-14 8-24 20-28zM440 318c14-16 36-14 46-4 14-12 38-6 44 8 18-2 32 6 36 16H420c0-12 8-18 20-20z"/>'),
    line('M196 176q12-12 22 0 10-12 22 0M252 212q9-9 17 0 8-9 17 0M160 226q8-8 15 0 7-8 15 0M286 160q7-7 13 0 6-7 13 0', '#4c2443', 4),
    shape('M0 452c60-40 116-62 176-26 52-46 96-22 150 12 66-54 160-46 274 8v354H0z', 'url(#far)'),
    shape('M0 520c92-60 178-56 262-18 88-46 210-58 338 6v292H0z', 'url(#mid)'),
    line('M0 520c92-60 178-56 262-18 88-46 210-58 338 6', '#ffb784', 3, { opacity: 0.55 }),
    shape('M0 604c92-56 188-112 318-108 116 4 204 34 282 76v228H0z', 'url(#near)'),
    line('M0 604c92-56 188-112 318-108 116 4 204 34 282 76', '#ffc48a', 4, { opacity: 0.6 }),
    // the road, wide in front and thin at the sun
    shape('M96 800c96-66 318-86 322-156 4-58-202-56-200-104 2-36 102-32 108-46h22c-4 24-88 22-80 48 12 42 268 32 262 112-4 62-50 104-84 146z', 'url(#way)'),
    line('M270 800c66-62 200-80 204-150', '#ffe9c4', 9, { 'stroke-dasharray': '34 30' }),
    line('M472 632c-16-54-226-44-230-92', '#ffe9c4', 5, { 'stroke-dasharray': '18 17' }),
    line('M243 530c8-24 84-18 94-36', '#ffe9c4', 2.5, { 'stroke-dasharray': '7 8' }),
    // the car, seen from behind, bags on the roof
    group({ transform: 'translate(446 606)' },
      oval(4, 62, 56, 12, '#20182b', { opacity: 0.45 }),
      box(-42, 40, 18, 24, '#1f1a29', 7), box(26, 40, 18, 24, '#1f1a29', 7),
      box(-24, -44, 30, 22, '#b2463f', 5), box(9, -38, 22, 16, '#5b8f8a', 4), line('M-32-20h64', '#5a3340', 4),
      shape('M-34 12l8-26c2-6 6-8 12-8h28c6 0 10 2 12 8l8 26z', '#e8a83e'),
      shape('M-25 9l6-18c1-4 4-5 8-5h22c4 0 7 1 8 5l6 18z', '#ffdfa6'),
      box(-46, 8, 92, 44, '#f6bf55', 14), box(-46, 34, 92, 18, '#d99335', 9),
      box(-41, 17, 17, 11, '#e0473f', 4), box(24, 17, 17, 11, '#e0473f', 4), box(-14, 24, 28, 11, '#fff2d9', 3)),
    cypress(548, 590, 1), cypress(576, 604, 0.75), cypress(520, 578, 0.6), cypress(44, 590, 0.8), cypress(70, 578, 1.05), cypress(100, 566, 0.6),
    // flowers at the side of the road
    line('M36 800q4-60-10-96M78 800q-2-50 12-84M132 800q4-30-6-62M548 800q-6-60 8-106M506 800q2-40-10-70M584 800q0-40-6-66', '#6f8a5d', 5),
    many([[26, 700, 15], [92, 712, 13], [126, 734, 11], [557, 690, 15], [495, 726, 12], [578, 730, 11]], ([x, y, r]) => disc(x, y, r, '#f0685c') + disc(x, y, r * 0.38, '#ffd98f')),
    many([[56, 752], [104, 770], [530, 744], [470, 776], [14, 762]], ([x, y]) => disc(x, y, 6, '#ffe2b0')));
}

/** A lazy Sunday: the cat has the best place on the sofa, the blanket is sliding off. */
function sofa() {
  return picture(600, 800,
    shade('wall', ['#f8e2cc', '#efc6a8']),
    shade('floor', ['#cf9468', '#a9683f']),
    shade('seat', ['#6fa59d', '#4f8581']),
    shade('wool', ['#f5c469', '#df9a3b']),
    shade('fur', ['#f3b266', '#dc8c42']),
    light('sun', '#fff4dd', 0.9),
    box(0, 0, 600, 800, 'url(#wall)'),
    // the window's light on the wall
    group({ transform: 'skewY(-9)' }, box(46, 104, 92, 122, '#fffaf0', 4, { opacity: 0.75 }), box(150, 104, 92, 122, '#fffaf0', 4, { opacity: 0.75 }), box(46, 238, 92, 122, '#fffaf0', 4, { opacity: 0.6 }), box(150, 238, 92, 122, '#fffaf0', 4, { opacity: 0.6 })),
    // two frames
    group({ transform: 'rotate(-2 400 170)' }, box(334, 82, 134, 168, '#a4603d', 5), box(346, 94, 110, 144, '#fff6e9', 2), heart(401, 168, 62, '#d9665f')),
    box(492, 128, 84, 104, '#7c4a35', 5), box(501, 137, 66, 86, '#f9cf9c', 2), disc(540, 170, 13, '#fff3d0'), shape('M501 223v-26c18-18 36-10 46 2 8-8 14-8 20-4v28z', '#7f9d78'),
    box(0, 654, 600, 146, 'url(#floor)'),
    line('M0 690h600M0 736h600M110 654v36M396 654v36M240 690v46M520 690v46', '#8d5434', 3, { opacity: 0.35 }),
    oval(300, 744, 292, 50, '#f7e3cf'), oval(300, 744, 246, 38, '#e39a8e'), oval(300, 744, 200, 27, '#f7e3cf'),
    // the sofa
    oval(300, 692, 270, 22, '#4a2419', { opacity: 0.35 }),
    box(66, 640, 22, 52, '#6b3b27', 6), box(512, 640, 22, 52, '#6b3b27', 6),
    box(56, 356, 488, 260, '#43736f', 70),
    box(84, 380, 210, 200, 'url(#seat)', 42), box(306, 380, 210, 200, 'url(#seat)', 42),
    box(60, 590, 480, 74, '#3d6b68', 22),
    box(84, 548, 432, 78, 'url(#seat)', 28), line('M300 556v62', '#3d6b68', 5, { opacity: 0.6 }),
    box(18, 462, 88, 204, '#4a7e7a', 42), box(494, 462, 88, 204, '#4a7e7a', 42),
    oval(62, 500, 34, 30, '#79b0a7', { opacity: 0.7 }), oval(538, 500, 34, 30, '#79b0a7', { opacity: 0.7 }),
    group({ transform: 'rotate(-14 168 486)' }, box(112, 430, 116, 110, '#ea9a90', 26), line('M136 448v74M160 442v86M184 442v86M206 448v74', '#fbe3d6', 6)),
    group({ transform: 'rotate(10 452 470)' }, box(398, 418, 108, 104, '#fbe6cd', 26), heart(452, 470, 44, '#df7f78')),
    // the blanket, down to the rug
    shape('M322 556c40-30 128-34 162-6 8 40-2 74 6 110 4 24 0 44 4 62-50 8-100 8-146 0-6-22 0-42-4-64-6-36-8-70-22-102z', 'url(#wool)'),
    line('M340 612c52 10 100 10 146-2M345 640c50 10 96 10 142 0M348 694c50 8 96 8 142 0', '#fff1d6', 9),
    line('M392 560c8 50 0 100 8 166M446 556c6 54-2 110 4 168', '#c47f2c', 4, { opacity: 0.45 }),
    line('M352 724v14M368 726v14M384 727v14M400 728v14M416 728v14M432 728v14M448 727v14M464 726v14M480 724v14', '#eeb14f', 5),
    // the cat, asleep
    oval(312, 588, 120, 12, '#2f5452', { opacity: 0.5 }),
    oval(326, 544, 96, 48, 'url(#fur)'),
    line('M300 500q8 14 4 28M326 496q8 16 4 32M352 498q8 14 4 30M378 508q6 10 4 22', '#c06f2c', 8),
    oval(384, 556, 42, 34, '#e79a4e'),
    line('M402 582c-40 16-92 14-128 2', '#d5833a', 20), line('M286 588l-12-4', '#ffe3bf', 19),
    shape('M212 536l2-34 26 16zM288 532l-6-34-24 18z', '#e79a4e'), shape('M219 528l1-15 12 8zM281 525l-3-15-11 8z', '#f0a59a'),
    oval(250, 550, 43, 35, '#f3b266'),
    line('M250 516v14M238 519l2 11M262 519l-2 11', '#c06f2c', 6),
    oval(250, 566, 22, 14, '#ffe9cc'), shape('M245 558h10l-5 6z', '#d9665f'),
    line('M225 550q8 8 16 0M259 550q8 8 16 0M250 564v5q-5 5-10 1M250 569q5 5 10 1', '#7a3d22', 3.5),
    // two mugs on the rug
    many([[112, '#d9665f', '#fff1dc'], [182, '#fff1dc', '#d9665f']], ([x, c, d]) => oval(x + 20, 762, 32, 7, '#4a2419', { opacity: 0.3 }) + line(`M${x + 38} 728c18-4 18 24 0 20`, c, 7) + box(x, 716, 40, 46, c, 9) + box(x, 732, 40, 9, d) + oval(x + 20, 718, 20, 6, '#7d4326')),
    steam(132, 706, 58, 0.7), steam(202, 706, 58, 0.7),
    disc(130, 210, 420, 'url(#sun)', { opacity: 0.35 }));
}

/* ------------------------------------------------------------------ the film roll */
/** A string of little lamps along a curve. */
const lamps = (d, gap, size) => line(d, '#2a1730', 2) + line(d, '#ffb45e', size * 3.2, { 'stroke-dasharray': `0 ${gap}`, opacity: 0.28 }) + line(d, '#ffedba', size, { 'stroke-dasharray': `0 ${gap}` });

/** Lit windows on a wall that runs away from us. The corners go clockwise from the top left one. */
function windows([a, b, c, d], cols, rows, dark) {
  const at = (u, v) => [0, 1].map((k) => Math.round((a[k] + (b[k] - a[k]) * u) * (1 - v) + (d[k] + (c[k] - d[k]) * u) * v)).join(' ');
  const paths = { on: '', off: '' };
  for (let i = 0; i < cols * rows; i += 1) {
    const u = ((i % cols) + 0.24) / cols;
    const v = (Math.floor(i / cols) + 0.2) / rows;
    const [wide, tall] = [0.52 / cols, 0.58 / rows];
    paths[dark.includes(i) ? 'off' : 'on'] += `M${at(u, v)}L${at(u + wide, v)}L${at(u + wide, v + tall)}L${at(u, v + tall)}z`;
  }
  return shape(paths.on, '#ffc873') + shape(paths.off, '#5c3560');
}

/** Two people from behind, hand in hand. */
const couple = (x, y, k, his = '#d98f3c', hers = '#d9525f') => group({ transform: `translate(${x} ${y}) scale(${k})` },
  line('M-34-44l-2 42M-14-44l2 42', '#1d1428', 11), line('M24-40l-1 38M40-40l1 38', '#1d1428', 8),
  shape('M-26-112c-16 0-22 8-23 22l-3 50h52l-3-50c-1-14-7-22-23-22z', his), line('M-6-96l12 38', his, 12),
  shape('M31-96c-12 0-17 7-19 20l-8 40h54l-8-40c-2-13-7-20-19-20z', hers), line('M16-84l-9 26', hers, 9),
  disc(-25, -126, 15, '#2a1a26'), box(17, -127, 30, 50, '#4b2230', 13), disc(6, -57, 6, '#e9b493'));

/** The old street, under the lights. */
function street() {
  const left = [[0, 30], [270, 214], [270, 452], [0, 548]];
  const right = [[800, 0], [520, 214], [520, 452], [800, 556]];
  return picture(800, 600,
    shade('sky', ['#1d1a3d', '#553064', '#c25d6b', '#f3a56f']),
    shade('road', ['#a85a62', '#4d2c52', '#231a3b']),
    shade('wall', ['#4a2b58', '#2c1b40']),
    light('sun', '#ffd59a', 0.9),
    box(0, 0, 800, 470, 'url(#sky)'), disc(395, 440, 230, 'url(#sun)'),
    shape('M262 452V306l26-24 26 24v-42h44v58h30v-26h36v-30l22-20 22 20v52h26v-26h40v160z', '#7a4164'),
    many([[283, 328], [283, 360], [329, 288], [329, 320], [329, 352], [399, 328], [441, 298], [441, 330], [495, 328], [495, 360]], ([x, y]) => box(x, y, 10, 14, '#ffc873')),
    shape(`M${left.map((q) => q.join(' ')).join('L')}z`, 'url(#wall)'), shape(`M${right.map((q) => q.join(' ')).join('L')}z`, 'url(#wall)'),
    windows([[0, 60], [270, 226], [270, 392], [0, 420]], 5, 4, [2, 5, 11, 13, 19]), windows([[520, 226], [800, 36], [800, 420], [520, 392]], 5, 4, [1, 8, 10, 17]),
    shape('M0 432l270-34v18L0 470zM800 432l-280-34v18l280 54z', '#d95d5a'),
    shape('M0 472l270-56v36L0 548zM800 472l-280-56v36l280 104z', '#ffcf82'),
    line('M56 460v68M112 449v62M168 438v52M222 428v44M744 460v76M686 448v66M630 436v54M574 426v44', '#3a2145', 7),
    shape('M270 452h250l280 104v44H0v-52z', 'url(#road)'),
    many([[70, 566, 60], [190, 516, 40], [640, 522, 44], [742, 574, 60], [396, 492, 64]], ([x, y, w]) => line(`M${x - w} ${y}h${w * 2}M${x - w * 0.6} ${y + 11}h${w * 1.3}M${x - w * 0.3} ${y + 21}h${w * 0.5}`, '#ffca86', 5, { opacity: 0.32 })),
    lamps('M20 60Q400 250 790 34', 34, 9), lamps('M96 118Q400 270 706 90', 27, 7), lamps('M170 170Q396 290 628 148', 21, 5.5), lamps('M226 206Q396 300 566 188', 16, 4),
    oval(396, 566, 60, 9, '#160f26', { opacity: 0.5 }), couple(396, 564, 1.15));
}

/** Two glasses of chai on the sill, rain outside. */
function chai() {
  const glass = (x, y) => [
    oval(x, y + 6, 64, 12, '#3f1f1c', { opacity: 0.35 }),
    shape(`M${x - 52} ${y - 150}h104l-14 142c-1 12-75 12-76 0z`, '#f6efe2', { opacity: 0.45 }),
    shape(`M${x - 48} ${y - 118}h96l-11 104c-1 11-73 11-74 0z`, 'url(#tea)'),
    oval(x, y - 118, 48, 9, '#e8b27c'),
    line(`M${x - 28} ${y - 108}l7 94M${x - 9} ${y - 106}l3 98M${x + 10} ${y - 106}l-2 98M${x + 29} ${y - 108}l-7 94`, '#fff', 4, { opacity: 0.32 }),
    line(`M${x - 41} ${y - 138}l9 108`, '#fff', 6, { opacity: 0.6 }),
    oval(x, y - 150, 52, 10, 'none', { stroke: '#fff', 'stroke-width': 4, opacity: 0.8 }),
    steam(x - 12, y - 166, 90, 0.75), steam(x + 16, y - 170, 120, 0.55),
  ].join('');
  const drops = [[96, 120, 7], [180, 80, 5], [150, 220, 8], [238, 180, 5], [300, 96, 7], [352, 230, 6], [452, 110, 8], [520, 190, 5], [566, 86, 6], [620, 236, 8], [690, 140, 6], [716, 246, 5], [410, 296, 6], [262, 310, 6], [664, 326, 7], [108, 330, 6]];
  return picture(800, 600,
    shade('out', ['#54787c', '#7fa49b', '#c3cba4']),
    shade('wood', ['#c4814f', '#8d5233']),
    shade('tea', ['#d18a4e', '#a35a30']),
    box(0, 0, 800, 600, 'url(#out)'),
    shape('M0 330c70-60 130-40 180-10 60-70 160-60 220 0 80-50 170-40 220 14 50-40 120-40 180-6v200H0z', '#5f8a73', { opacity: 0.75 }),
    blur([[120, 190, 40, '#ffe2a0', 0.4], [250, 260, 28, '#ffc58a', 0.5], [330, 160, 22, '#fff0c4', 0.45], [470, 230, 44, '#ffd08a', 0.4], [560, 300, 26, '#ff9f7c', 0.45], [650, 180, 34, '#ffe6b0', 0.4], [716, 280, 24, '#ffb98a', 0.5]]),
    line('M60 60l-14 46M140 140l-14 46M214 30l-14 46M286 210l-14 46M372 70l-14 46M428 180l-14 46M500 40l-14 46M590 150l-14 46M664 60l-14 46M742 190l-14 46M90 250l-14 46M344 330l-14 46M520 340l-14 46M700 350l-14 46', '#fff', 3, { opacity: 0.45 }),
    many(drops, ([x, y, r]) => shape(`M${x} ${y - r * 1.8}c${r} ${r} ${r} ${r * 2.4} 0 ${r * 2.6}s-${r}-${r * 1.6} 0-${r * 2.6}z`, '#f4fbf6', { opacity: 0.7 })),
    box(0, 0, 800, 34, '#7d4a33'), box(0, 0, 34, 470, '#7d4a33'), box(766, 0, 34, 470, '#7d4a33'), box(388, 0, 26, 470, '#8f573b'),
    box(0, 452, 800, 148, 'url(#wood)'), box(0, 452, 800, 16, '#dda06b'),
    line('M60 520h180M330 560h240M610 506h150M20 574h120', '#74402a', 4, { opacity: 0.4 }),
    oval(596, 540, 124, 27, '#4a2219', { opacity: 0.35 }), oval(596, 532, 122, 26, '#dfe3dc'), oval(596, 529, 98, 18, '#c3cbc4'),
    many([[560, 518, -8], [606, 512, 6], [640, 522, -4]], ([x, y, r]) => group({ transform: `rotate(${r} ${x} ${y})` }, box(x - 40, y - 12, 80, 25, '#c88642', 6), box(x - 40, y - 15, 80, 22, '#eeb972', 6), many([-24, -8, 8, 24], (dx) => disc(x + dx, y - 4, 2.6, '#b87434')))),
    glass(230, 536), glass(366, 552),
    shape('M800 330c-70 10-104 54-108 122 30-34 62-44 108-46zM800 250c-40 6-66 30-74 62 26-14 50-16 74-12z', '#3f7358'), line('M692 452c18-44 50-74 108-92', '#8fc09a', 4, { opacity: 0.7 }));
}

/** The beach from above: an umbrella, two towels, one line of footprints. */
function beach() {
  const wedge = (i) => { const p = (k) => `${Math.round(118 * Math.cos((k * Math.PI) / 4 + 0.2))} ${Math.round(118 * Math.sin((k * Math.PI) / 4 + 0.2))}`; return `M0 0L${p(i)}A118 118 0 0 1 ${p(i + 1)}z`; };
  const towel = (x, y, colour, stripe) => group({ transform: `translate(${x} ${y}) rotate(-16)` }, box(6, 9, 96, 206, '#9c6a3f', 8, { opacity: 0.3 }), box(0, 0, 96, 206, colour, 8), box(0, 26, 96, 14, stripe), box(0, 50, 96, 8, stripe), box(0, 148, 96, 8, stripe), box(0, 166, 96, 14, stripe), line('M6 0v-9M22 0v-9M38 0v-9M54 0v-9M70 0v-9M88 0v-9M6 206v9M22 206v9M38 206v9M54 206v9M70 206v9M88 206v9', colour, 4));
  return picture(800, 600,
    shade('sand', ['#f9dfb4', '#efc78f']), shade('sea', ['#1c7f8e', '#36a9ab', '#7fd3c8']),
    box(0, 0, 800, 600, 'url(#sand)'),
    shape('M0 262c120 40 210-10 330 6s170-50 280-40 130-40 190-30V0H0z', '#dcae76'),
    shape('M0 232c120 40 210-10 330 6s170-50 280-40 130-40 190-30V0H0z', '#fffaf0'),
    shape('M0 214c110 38 214-14 330 2s170-46 280-38 130-42 190-32V0H0z', 'url(#sea)'),
    line('M0 168c100 34 220-18 330-4s180-40 280-34 130-34 190-26', '#fffaf0', 9, { opacity: 0.75 }),
    line('M20 104c90 26 170-14 260-6M420 84c80-6 150-24 250-20M120 48c60 12 110-6 170-2M520 32c60-4 100-10 160-8', '#d9f5ee', 6, { opacity: 0.55 }),
    many([[60, 420], [130, 560], [250, 470], [700, 560], [742, 330], [520, 300], [300, 330], [620, 590]], ([x, y]) => disc(x, y, 4, '#d9a769')),
    // footprints from the water
    many([[620, 262, 20], [652, 286, 24], [632, 320, 16], [664, 346, 22], [640, 380, 14], [672, 408, 20]], ([x, y, r]) => group({ transform: `rotate(${r} ${x} ${y})`, opacity: 0.55 }, oval(x, y, 8, 15, '#c99255'), disc(x, y - 21, 4.5, '#c99255'))),
    towel(356, 366, '#f3b04c', '#fff4de'), towel(476, 334, '#4a9c9c', '#fff4de'),
    // a hat and a book on them
    group({ transform: 'translate(560 420)' }, oval(3, 6, 42, 40, '#235a5c', { opacity: 0.35 }), disc(0, 0, 40, '#f0cf94'), disc(0, 0, 25, '#d9525f'), disc(0, 0, 19, '#e9c283')),
    group({ transform: 'rotate(-28 440 520)' }, box(410, 494, 60, 44, '#b14a50', 4), box(414, 498, 25, 36, '#fff6e6', 2), box(441, 498, 25, 36, '#fff6e6', 2), line('M418 508h16M418 516h16M418 524h12M445 508h16M445 516h16', '#c9b79c', 2)),
    // the umbrella
    disc(236, 436, 118, '#8f5f36', { opacity: 0.3 }),
    group({ transform: 'translate(214 406)' }, many([0, 1, 2, 3, 4, 5, 6, 7], (i) => shape(wedge(i), i % 2 ? '#fff4de' : '#e5605a')), shape(wedge(1) + wedge(2) + wedge(3) + wedge(0), '#7c2f3a', { opacity: 0.1 }), disc(0, 0, 9, '#fffaf0')),
    // a starfish and a shell
    shape('M92 500l8 20 21 1-16 14 6 21-19-12-18 12 5-21-17-14 22-1z', '#ea8a63'), shape('M706 470c22-6 36 10 34 30-22 8-40-4-34-30z', '#fbe3d3'), line('M710 474l24 22M720 472l16 18M708 484l18 16', '#e0a58c', 2.5));
}

/** The loud front row: every hand is up. */
function concert() {
  const arm = (x, y, k, lean) => `M${x} 620c${lean} -${60 * k} ${lean * 1.4}-${120 * k} ${lean} -${Math.round((620 - y) * 0.95)}`;
  const people = (list, colour, width) => line(list.map(([x, y, lean]) => arm(x, y, 1, lean)).join(''), colour, width) + many(list, ([x, y, lean]) => disc(x + lean, y + 14, width * 0.62, colour));
  return picture(800, 600,
    shade('hall', ['#170d33', '#4a1a5e', '#c23f6d', '#ff9d6b']),
    shade('beam', ['#fff2c9', '#ff8fb0']),
    light('sun', '#fff0c0', 1),
    box(0, 0, 800, 600, 'url(#hall)'),
    group({ fill: 'url(#beam)', opacity: 0.2 }, '<path d="M90 0L-90 420h260zM250 0l-70 460h250zM400 0L270 470h260zM550 0l-180 460h250zM710 0l-80 420h260z"/>'),
    disc(400, 400, 330, 'url(#sun)', { opacity: 0.9 }), disc(400, 398, 78, '#fff6da'),
    box(0, 0, 800, 26, '#120a28'), many([90, 250, 400, 550, 710], (x) => box(x - 20, 14, 40, 30, '#120a28', 6) + oval(x, 45, 15, 5, '#fff2c9')),
    many([[60, 150, 20], [140, 250, 70], [210, 120, 40], [300, 200, 10], [352, 96, 60], [470, 150, 30], [520, 250, 80], [610, 110, 15], [676, 220, 50], [744, 130, 75], [420, 240, 45], [90, 330, 30], [720, 320, 12], [590, 330, 55]], ([x, y, r], i) => box(x, y, 12, 7, ['#ffd76e', '#ff8fa6', '#8fe0dc', '#fff2dc'][i % 4], 2, { transform: `rotate(${r} ${x} ${y})` })),
    // the back rows
    many([40, 104, 170, 232, 300, 500, 566, 630, 700, 764], (x, i) => disc(x, 470 + (i % 3) * 9, 25, '#6e2358') + box(x - 36, 486 + (i % 3) * 9, 72, 130, '#6e2358', 30)),
    people([[70, 380, 12], [140, 352, -14], [262, 384, 10], [540, 372, -10], [660, 350, 14], [738, 384, -12]], '#6e2358', 17),
    // two hands that make a heart in front of the light
    line('M296 620c6-90 20-146 62-196M504 620c-6-90-20-146-62-196', '#2c0f36', 34),
    line('M358 424c-22-40-8-76 18-78 12-1 21 8 24 20 3-12 12-21 24-20 26 2 40 38 18 78', '#2c0f36', 22),
    line('M360 430c14 14 28 24 40 32 12-8 26-18 40-32', '#2c0f36', 19),
    // the front row
    many([[-6, 0], [84, 18], [182, 4], [404, 40], [612, 6], [712, 20], [800, 2]], ([x, d]) => disc(x, 534 + d, 37, '#160a26') + box(x - 56, 562 + d, 112, 90, '#160a26', 44)),
    people([[24, 402, -10], [134, 440, 12], [232, 420, -8], [566, 424, 8], [664, 402, -12], [768, 430, 10]], '#160a26', 24),
    group({ transform: 'rotate(8 676 392)' }, box(640, 366, 34, 58, '#160a26', 6), box(644, 371, 26, 46, '#ffd9a0', 2)),
    line('M124 446l-10-34M132 440l-2-38M142 442l8-34M556 430l-10-34M578 428l8-36', '#160a26', 9));
}

/** A birthday cake with five candles, just before the wish. */
function cake() {
  const candle = (x, y, colour) => disc(x, y - 66, 44, 'url(#lit)') + box(x - 6, y - 44, 12, 48, colour, 4) + line(`M${x - 5} ${y - 30}l10-7M${x - 5} ${y - 14}l10-7`, '#fff', 3, { opacity: 0.8 }) + shape(`M${x} ${y - 78}c12 14 11 28 0 30-11-2-12-16 0-30z`, '#ffb23e') + shape(`M${x} ${y - 66}c6 8 5 15 0 16-5-1-6-8 0-16z`, '#fff6d2');
  const berry = (x, y) => shape(`M${x} ${y + 20}c-14-6-20-18-15-27 4-6 26-6 30 0 5 9-1 21-15 27z`, '#dd4450') + shape(`M${x - 13} ${y - 10}l7 7 6-9 6 9 7-7-3 10h-20z`, '#5f8f57') + line(`M${x - 6} ${y + 2}v.1M${x + 6} ${y + 3}v.1M${x} ${y + 10}v.1`, '#ffd9a8', 2.5);
  return picture(800, 600,
    shade('room', ['#3b1530', '#7a2f45', '#b4544c']), shade('cream', ['#fff4e6', '#f3cdb4']), shade('pink', ['#f2a0a2', '#d6707c']),
    light('lit', '#ffe29a', 0.75),
    box(0, 0, 800, 600, 'url(#room)'),
    blur([[80, 240, 34, '#ffb36b', 0.3], [170, 330, 22, '#ffd59a', 0.35], [700, 220, 40, '#ff9f86', 0.3], [620, 320, 24, '#ffd59a', 0.35], [740, 360, 28, '#ffb36b', 0.3], [120, 160, 16, '#ffd59a', 0.3]]),
    line('M0 40Q200 130 400 78T800 44', '#ffe6cf', 4),
    many([[40, 58, '#f3b04c', 10], [120, 86, '#fff1dc', 8], [204, 98, '#e5605a', 2], [292, 94, '#7fb3a8', -6], [380, 82, '#f3b04c', -9], [470, 66, '#fff1dc', -8], [560, 58, '#e5605a', -3], [648, 54, '#7fb3a8', 0], [736, 48, '#f3b04c', 3]], ([x, y, c, r]) => shape(`M${x - 28} ${y}h56l-28 56z`, c, { transform: `rotate(${r} ${x} ${y})` })),
    disc(400, 220, 320, 'url(#lit)', { opacity: 0.55 }),
    box(0, 500, 800, 100, '#f6dfc8'), line('M0 502h800', '#fff4e6', 6), many([40, 120, 200, 280, 360, 440, 520, 600, 680, 760], (x) => shape(`M${x - 40} 560h80v40h-80z`, '#e9a59d', { opacity: 0.45 })),
    oval(400, 536, 218, 22, '#8a4a42', { opacity: 0.35 }), shape('M352 500h96l22 34H330z', '#e8d9cc'), oval(400, 498, 226, 24, '#fffaf2'), oval(400, 494, 206, 18, '#eadccd'),
    // two layers
    shape('M226 372h348v112c0 26-348 26-348 0z', 'url(#pink)'), oval(400, 372, 174, 24, '#f9bdb9'),
    line('M226 470c24 18 40 18 58 6 18 16 40 16 58 4 18 14 40 14 58 0 18 14 40 14 58 0 18 12 40 12 58-4 18 12 34 12 58-6', '#fff4e6', 13),
    shape('M282 254h236v114c0 20-236 20-236 0z', 'url(#cream)'), oval(400, 254, 118, 18, '#7a3a33'),
    shape('M282 254h236v44c0 14-20 14-20 0 0-10-18-8-18 4v30c0 13-22 13-22 0v-20c0-10-20-10-20 0v10c0 14-24 14-24 0v-6c0-10-20-10-20 2v34c0 13-24 13-24 0v-36c0-10-18-10-18 0v14c0 13-24 13-24 0v-28c0-12-22-10-22 0 0 12-24 10-24-6z', '#7a3a33'),
    many([252, 300, 500, 548], (x, i) => berry(x, 366 + (i % 3 ? 10 : 0))),
    candle(320, 252, '#e5605a'), candle(360, 244, '#f3b04c'), candle(400, 248, '#7fb3a8'), candle(440, 244, '#e5605a'), candle(480, 252, '#f3b04c'),
    // plates for two
    oval(136, 556, 88, 20, '#fffaf2'), oval(136, 553, 64, 12, '#f2b9b1'), oval(664, 556, 88, 20, '#fffaf2'), oval(664, 553, 64, 12, '#f2b9b1'), line('M250 566l66-10M484 556l66 10', '#d9c6b4', 7));
}

/** The view from a slow train, and two cups on the little table. */
function train() {
  const palm = (x, y, k) => group({ transform: `translate(${x} ${y}) scale(${k})` }, line('M0 0q8-60-2-116', '#6b4a3c', 9), line('M-2-116q-34-26-62 2M-2-116q-20-40-54-34M-2-116q6-42 40-42M-2-116q34-24 58 6M-2-116q26 0 40 34', '#4a7a58', 9));
  const cup = (x) => oval(x, 556, 36, 8, '#5c2f22', { opacity: 0.35 }) + shape(`M${x - 30} 474h60l-8 76c-1 8-43 8-44 0z`, '#fff1dc') + shape(`M${x - 28} 494h56l-4 34h-48z`, '#e0705f') + oval(x, 474, 30, 7, '#fffaf2') + oval(x, 475, 25, 5, '#a8683c');
  return picture(800, 600,
    shade('side', ['#2f6468', '#234c55']), shade('sky', ['#7fb9c0', '#f6d9ae', '#ffb988']), shade('field', ['#c9c069', '#7fa35c']), shade('wood', ['#d3935d', '#a9683f']),
    light('sun', '#fff3c8', 1),
    '<clipPath id="pane"><rect x="104" y="58" width="592" height="372" rx="44"/></clipPath>',
    box(0, 0, 800, 600, 'url(#side)'), box(0, 446, 800, 154, '#1d4049'),
    box(74, 28, 652, 432, '#e9e2d2', 66), box(90, 44, 620, 400, '#b9b8ac', 54),
    group({ 'clip-path': 'url(#pane)' },
      box(100, 50, 600, 300, 'url(#sky)'), disc(520, 218, 170, 'url(#sun)'), disc(520, 218, 36, '#fff8e0'),
      '<path d="M150 150c14-20 44-16 54-4 16-16 44-6 48 12h36c10 0 10 14 0 14H140c-14 0-10-20 10-22zM330 104c10-14 32-12 40-2 12-10 32-4 36 8h24c8 0 8 10 0 10H322c-10 0-6-14 8-16z" fill="#fff6e6" opacity=".8"/>',
      shape('M90 268c70-60 130-50 190-14 60-54 150-54 210-8 70-40 150-30 220 16v60H90z', '#8a9f8f'),
      shape('M90 290c120-24 230-20 330-6s200 6 290-10v170H90z', 'url(#field)'),
      line('M90 330c200-26 400-10 620-20M90 366c200-20 400-2 620-12M90 404c220-14 420 4 620-6', '#5f8a4c', 7, { opacity: 0.55 }),
      shape('M236 268l34-24 34 24v28h-68z', '#fff1dc'), shape('M228 270l42-32 42 32-8 6-34-26-34 26z', '#c9553f'), box(262, 276, 14, 20, '#7a3a33'),
      palm(196, 316, 0.75), palm(410, 330, 0.95), palm(452, 322, 0.6), palm(640, 344, 1.15),
      line('M100 118q200 34 330 0t290 6M100 134q200 34 330 0t290 6', '#54433f', 2), line('M348 440V96M322 110h52', '#54433f', 7),
      shape('M110 58h70L90 330V58zM250 58h40L130 440H90z', '#fff', { opacity: 0.16 })),
    // the curtain
    shape('M0 0h150c-10 120-22 260-84 372-14 26-40 36-66 40z', '#e2a544'), line('M34 0c4 140-6 260-22 394M76 0c0 130-14 240-44 360M116 0c-4 100-16 200-50 300', '#b97a28', 5, { opacity: 0.55 }), box(0, 316, 100, 20, '#c9553f', 8, { transform: 'rotate(-14 50 326)' }),
    box(180, 540, 620, 60, 'url(#wood)', 14), box(180, 540, 620, 14, '#e7b27c', 7),
    cup(330), cup(430), steam(322, 462, 90, 0.7), steam(438, 462, 110, 0.55),
    // a book left open and one pair of earphones for two
    group({ transform: 'rotate(-5 600 540)' }, shape('M500 532c34-16 68-14 98 2 30-16 64-18 98-2v20c-34-14-68-12-98 4-30-16-64-18-98-4z', '#7a3a33'), shape('M506 524c32-14 64-12 92 4 28-16 60-18 92-4v18c-32-12-64-10-92 6-28-16-60-18-92-6z', '#fff6e6'), line('M598 530v16M520 528q32-8 62 4M614 532q30-12 62-4', '#d8c3a6', 3)),
    line('M236 566q30 20 60 0t54 12q40 20 90-8', '#fffaf2', 4), disc(234, 564, 8, '#fffaf2'), disc(442, 570, 8, '#fffaf2'));
}

/** A kite day: everybody is on the rooftops. */
function kite() {
  const cloud = (x, y, k, o) => shape('M-92 26c-26 0-30-34-2-38 4-30 44-40 62-18 18-26 62-18 66 14 28-8 46 14 34 32-4 8-12 10-22 10z', '#fffaf0', { transform: `translate(${x} ${y}) scale(${k})`, opacity: o });
  const small = (x, y, k, r, a, b) => group({ transform: `translate(${x} ${y}) rotate(${r}) scale(${k})` }, shape('M0-34L28 0 0 38-28 0z', a), shape('M0-34L28 0H-28z', b), line('M0 38l-7 14h14z', a, 3));
  const bow = (x, y, r, c) => shape('M0 0l-17-10v20zM0 0l17-10v20z', c, { transform: `translate(${x} ${y}) rotate(${r})` });
  return picture(600, 800,
    shade('sky', ['#4fa9b8', '#9ed3c4', '#ffe0ae', '#ffbd86']), light('sun', '#fff6d8', 1),
    box(0, 0, 600, 800, 'url(#sky)'), disc(470, 540, 260, 'url(#sun)'), disc(470, 540, 44, '#fffbea'),
    cloud(120, 150, 1.1, 0.9), cloud(500, 96, 0.8, 0.75), cloud(520, 372, 1, 0.7), cloud(76, 420, 0.75, 0.6),
    small(96, 268, 0.7, -16, '#7a3b7c', '#f3b04c'), small(500, 232, 0.85, 18, '#2f7f86', '#fff1dc'), small(422, 420, 0.45, -8, '#d9525f', '#f3b04c'), small(112, 536, 0.38, 12, '#d9525f', '#fff1dc'),
    // the string, the big kite and its tail
    line('M270 312C300 430 384 500 367 588', '#fffaf0', 2.5),
    line('M238 406c40 30 30 70-6 84s-58 40-28 74', '#c9553f', 4), bow(264, 440, 70, '#f3b04c'), bow(230, 490, 160, '#2f7f86'), bow(196, 536, 60, '#d9525f'),
    group({ transform: 'translate(270 276) rotate(14)' },
      shape('M0-150L112-8H0z', '#e0604f'), shape('M0-150L-112-8H0z', '#f0785f'), shape('M-112-8L0 134V-8z', '#f3b04c'), shape('M112-8L0 134V-8z', '#e2992f'),
      shape('M0-150L30-111-30-111zM0 134l28-35h-56z', '#fff1dc'), heart(0, -8, 74, '#fff6e6'), line('M0-150V134M-112-8Q0-34 112-8', '#7a3b2c', 3, { opacity: 0.55 })),
    // the rooftops
    shape('M0 640h70v-26h84v40h60v-22h92v36h70v-46h96v30h60v-20h68v168H0z', '#c98a72', { opacity: 0.75 }),
    many([[92, 636], [124, 636], [246, 650], [276, 650], [396, 648], [428, 648], [552, 652]], ([x, y]) => box(x, y, 14, 20, '#ffe0a6', 7)),
    box(0, 700, 600, 100, '#a9503f'), box(0, 690, 600, 16, '#e08a66', 3), many([30, 90, 150, 210, 270, 330, 390, 450, 510, 570], (x) => box(x - 16, 724, 32, 76, '#8b3c35', 14)),
    // a tulsi pot and a line of washing
    line('M424 690v-96M586 690v-96M424 600q82 22 162 0', '#6b2f2c', 5), shape('M446 606h36v44q-18-10-36 0z', '#fff1dc'), shape('M494 610h34v36q-17 10-34 0z', '#2f7f86'), shape('M540 607h30v46q-15-10-30 0z', '#f3b04c'),
    disc(60, 636, 24, '#4f8a5b'), disc(38, 650, 18, '#5f9c66'), disc(82, 650, 18, '#5f9c66'), shape('M30 656h60l-10 36H40z', '#d9705a'),
    couple(306, 694, 0.92, '#2f7f86', '#d9525f'), line('M345 624L364 594', '#d9525f', 8), disc(367, 588, 5.5, '#e9b493'));
}

/** A picnic seen from above. */
function picnic() {
  const berry = (x, y, r) => group({ transform: `translate(${x} ${y}) rotate(${r})` }, shape('M0 16c-12-6-16-16-12-23 4-5 20-5 24 0 4 7 0 17-12 23z', '#dd4450'), shape('M-10-9l5 5 5-7 5 7 5-5-3 8H-7z', '#4f8a4c'));
  const drink = (x, y) => disc(x + 5, y + 7, 35, '#7a2f35', { opacity: 0.25 }) + disc(x, y, 34, '#fffaf0') + disc(x, y, 28, '#f8dd7c') + disc(x - 5, y + 3, 15, '#fbeeb0') + line(`M${x - 5} ${y - 12}v30M${x - 20} ${y + 3}h30M${x - 16} ${y - 8}l22 22M${x + 6} ${y - 8}l-22 22`, '#f2c94c', 2.5) + line(`M${x + 4} ${y - 4}l32-40`, '#e0705f', 7) + shape(`M${x + 8} ${y + 16}c4-12 16-14 22-10-4 10-14 14-22 10z`, '#5f9c66');
  const daisy = (x, y, k) => `<use href="#daisy" transform="translate(${x} ${y}) scale(${k})"/>`;
  const melon = (x, y, r) => group({ transform: `translate(${x} ${y}) rotate(${r})` }, shape('M-66 0a66 66 0 0 0 132 0z', '#4f8a4c'), shape('M-59 0a59 59 0 0 0 118 0z', '#f4f0cf'), shape('M-53 0a53 53 0 0 0 106 0z', '#e8565c'), line('M-32 12v5M-12 24v5M10 14v5M30 20v5M-2 40v4', '#3a1a22', 5));
  return picture(800, 600,
    shade('grass', ['#8fb86a', '#6f9f58']), shade('straw', ['#d79a55', '#b9763b']),
    '<pattern id="check" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#fff6e8"/><path d="M0 0h30v60H0z" fill="#e2605c" opacity=".4"/><path d="M0 0h60v30H0z" fill="#e2605c" opacity=".4"/></pattern>',
    '<defs>', group({ id: 'daisy' }, many([0, 72, 144, 216, 288], (r) => oval(0, -11, 6, 10, '#fffaf0', { transform: `rotate(${r})` })), disc(0, 0, 6, '#f3b04c')), '</defs>',
    box(0, 0, 800, 600, 'url(#grass)'),
    line('M40 60l6-18 6 18M150 30l6-18 6 18M700 50l6-18 6 18M764 180l6-18 6 18M20 330l6-18 6 18M44 560l6-18 6 18M760 420l6-18 6 18M690 580l6-18 6 18M330 26l6-16 6 16', '#54803f', 4),
    daisy(72, 150, 1), daisy(110, 176, 0.75), daisy(742, 296, 1), daisy(770, 330, 0.7), daisy(560, 28, 0.85), daisy(28, 452, 0.9), daisy(738, 540, 1),
    // the blanket
    group({ transform: 'rotate(-7 400 310)' }, box(112, 72, 592, 486, '#3f6a35', 8, { opacity: 0.35 }), box(104, 60, 592, 486, 'url(#check)', 8), box(114, 70, 572, 466, 'none', 4, { stroke: '#fffaf0', 'stroke-width': 5, 'stroke-dasharray': '14 9' })),
    // the basket
    group({ transform: 'rotate(-14 250 210)' }, box(152, 128, 208, 150, '#7a2f35', 26, { opacity: 0.25 }), box(144, 116, 208, 150, 'url(#straw)', 24), line('M158 146h180M158 176h180M158 206h180M158 236h180', '#8f5527', 5, { opacity: 0.5 }), line('M184 122v138M216 120v142M248 120v142M280 120v142M312 122v138', '#e9b878', 5, { opacity: 0.6 }),
      shape('M144 150c36-16 78 6 104 0s70-20 104-2v-10a22 22 0 0 0-22-22H168a24 24 0 0 0-24 24z', '#fff6e8'), line('M156 134q40-10 88 0t96-6', '#e2605c', 5), line('M176 192c0-108 144-108 144 0', '#8f5527', 13)),
    // two plates of fruit, two glasses
    disc(520, 208, 86, '#7a2f35', { opacity: 0.22 }), disc(514, 200, 84, '#fffaf0'), disc(514, 200, 64, '#f1e4d2'), melon(498, 172, -16), melon(534, 214, 160),
    disc(356, 428, 72, '#7a2f35', { opacity: 0.22 }), disc(350, 420, 70, '#fffaf0'), disc(350, 420, 52, '#f1e4d2'), berry(330, 402, -20), berry(362, 398, 24), berry(346, 430, 4), berry(376, 432, -34), berry(318, 432, 40),
    drink(566, 388), drink(484, 424),
    // a book, a hat and a flower chain
    group({ transform: 'rotate(18 200 420)' }, box(146, 374, 118, 88, '#7a2f35', 4, { opacity: 0.3 }), box(140, 366, 118, 88, '#2f7f86', 5), box(146, 371, 51, 78, '#fff6e6', 2), box(201, 371, 51, 78, '#fff6e6', 2), line('M154 384h34M154 396h34M154 408h28M154 420h34M210 384h34M210 396h30M210 408h34', '#cdbb9f', 3), heart(227, 430, 18, '#e2605c')),
    disc(650, 494, 62, '#3f6a35', { opacity: 0.3 }), disc(644, 484, 60, '#f0cf94'), disc(644, 484, 50, 'none', { stroke: '#dcb06c', 'stroke-width': 3 }), disc(644, 484, 36, '#2f7f86'), disc(644, 484, 28, '#e6bd7c'));
}

/** Sunday breakfast went a little wrong. */
function kitchen() {
  const jar = (x, h, c) => box(x, 128 - h, 46, h, '#e8f0e6', 8, { opacity: 0.85 }) + box(x + 5, 128 - h * 0.66, 36, h * 0.62, c, 5) + box(x - 2, 120 - h, 50, 13, '#8f5533', 4);
  const egg = (x, y, r, c) => oval(x + 5, y + 20, 22, 6, '#8f5533', { opacity: 0.3 }) + group({ transform: `translate(${x} ${y}) rotate(${r}) scale(1.25)` }, shape('M0-21c11 0 17 15 17 24a17 16 0 0 1-34 0c0-9 6-24 17-24z', c), shape('M-9-2c0-7 4-12 7-13', 'none', { stroke: '#fff', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.7 }));
  return picture(800, 600,
    shade('top', ['#f0cfa2', '#d9a56f']), shade('bowl', ['#3f8f93', '#256a72']), light('morning', '#fff4c8', 0.9),
    '<pattern id="tile" width="80" height="50" patternUnits="userSpaceOnUse"><rect width="80" height="50" fill="#cfe0cf"/><path d="M0 1h80M0 26h80M1 0v25M41 25v25" stroke="#eef5e8" stroke-width="3"/></pattern>',
    box(0, 0, 800, 600, 'url(#tile)'),
    // the window over the counter
    box(470, 24, 250, 236, '#fff6e6', 10), box(486, 40, 218, 204, '#a9d8d6', 4), shape('M486 200q60-50 112-20t106-24v88H486z', '#8fb86a'), disc(650, 90, 26, '#fff3c0'), line('M595 40v204M486 140h218', '#fff6e6', 10),
    shape('M462 16h266v44q-22 20-44 0-22 20-45 0-22 20-44 0-22 20-45 0-22 20-44 0-22 20-44 0z', '#e2605c'), disc(600, 160, 360, 'url(#morning)', { opacity: 0.6 }),
    // the shelf
    box(56, 128, 330, 14, '#a9683f', 4), line('M92 142v22M350 142v22', '#8f5533', 8), jar(76, 70, '#c9553f'), jar(138, 86, '#f3b04c'), jar(200, 62, '#8a5a3c'), shape('M270 128c-6-30 4-42 26-42s32 12 26 42z', '#d9705a'), line('M296 86c-4-24-22-30-34-28M296 86c2-28 18-36 32-34M296 86v-34', '#5f9c66', 8),
    group({ transform: 'translate(104 0)' }, line('M80 190h240', '#8f5533', 6), line('M112 190v76', '#54606a', 7), oval(112, 278, 16, 21, '#54606a'), line('M172 190v44', '#a9683f', 8), box(158, 232, 28, 52, '#a9683f', 7), line('M232 190v56M222 246v36M232 246v36M242 246v36M222 246h20', '#54606a', 5), shape('M276 206h48v54q-24 14-48 0z', '#f3b04c'), line('M288 206l12-16 12 16', '#f3b04c', 4), heart(300, 234, 22, '#fff6e6')),
    // the counter and the toaster with its burnt toast
    box(0, 372, 800, 228, 'url(#top)'), box(0, 372, 800, 14, '#fae3bf'),
    oval(116, 414, 104, 12, '#8f5533', { opacity: 0.3 }), line('M88 262q-12-18 2-32t0-30M140 254q-12-18 2-32t0-26', '#7d7f78', 6, { opacity: 0.45 }),
    box(52, 274, 58, 66, '#4a2a22', 14), box(60, 282, 42, 60, '#66392b', 10), box(120, 280, 58, 60, '#4a2a22', 14), box(128, 288, 42, 54, '#66392b', 10),
    box(24, 324, 184, 88, '#e2605c', 24), box(24, 324, 184, 20, '#f08a7d', 10), box(196, 354, 22, 12, '#7a2f35', 5), disc(176, 384, 9, '#fff1dc'), line('M46 366h90', '#c24a4a', 5),
    // the bowl, its whisk, and batter over the edge
    oval(372, 498, 150, 18, '#8f5533', { opacity: 0.35 }), line('M430 356L520 256', '#a9683f', 13), line('M440 346c-46 4-78 30-92 70M440 346c-8 40-36 68-84 80M440 346c-30 22-64 50-88 76', '#8a949a', 5),
    shape('M236 380h272c0 72-44 116-104 116h-64c-60 0-104-44-104-116z', 'url(#bowl)'), oval(372, 380, 136, 26, '#59aeb0'), oval(372, 383, 120, 19, '#fbe3ae'), line('M330 382q40-14 84 2', '#f0c987', 5), shape('M452 392c22 0 30 8 28 34-2 18-16 18-17 2-1-12-13-18-24-28z', '#fbe3ae'),
    // pancakes
    oval(646, 478, 122, 20, '#8f5533', { opacity: 0.3 }), oval(646, 468, 118, 20, '#fffaf0'), many([[640, 452], [652, 434], [642, 416], [650, 398]], ([x, y]) => box(x - 84, y - 10, 168, 22, '#c9803f', 11) + box(x - 82, y - 12, 164, 14, '#eab56c', 7)),
    shape('M590 386c20-12 100-12 120 0 6 8-4 12-8 30s-14 16-16 0-12-12-16 0-14 24-18 4-14-10-20-10-14 20-20 6-32-18-22-30z', '#8a4526'), box(630, 372, 42, 20, '#fbe08a', 5, { transform: 'rotate(-6 650 382)' }),
    // flour everywhere, with a heart drawn in it
    shape('M230 556c-20-30 60-40 120-34 70-14 190-10 232 14 40 24-10 50-90 52-70 10-170 6-206-2-30-4-46-14-56-30z', '#fffaf0', { opacity: 0.92 }), heart(410, 556, 62, '#e3b581'), disc(210, 520, 5, '#fffaf0'), disc(596, 512, 6, '#fffaf0'), disc(560, 500, 4, '#fffaf0'), disc(620, 580, 5, '#fffaf0'), disc(188, 566, 4, '#fffaf0'),
    // the eggs that made it, and the one that did not
    egg(50, 486, -10, '#e9b489'), egg(100, 498, 12, '#f7dcc0'), shape('M66 556c12-18 56-18 82-6 30 12 14 36-20 36-40 2-76-8-62-30z', '#fffaf0'), disc(104, 564, 15, '#f3a63a'), disc(99, 559, 4, '#fbd38a'), shape('M22 540l8 9 7-10 8 10 8-9c4 22-4 34-16 34s-18-12-15-34z', '#e9b489'),
    line('M664 560L772 520', '#a9683f', 11), oval(652, 565, 26, 13, '#a9683f', { transform: 'rotate(-20 652 565)' }));
}

/** The balcony at the end of the day: plants, little lights and two cups. */
function balcony() {
  const leaf = (x, y, r, k, c) => shape('M0 0c-20-22-18-56 0-78 18 22 20 56 0 78z', c, { transform: `translate(${x} ${y}) rotate(${r}) scale(${k})` });
  const fan = (x, y, k, c, d) => many([-70, -42, -14, 14, 42, 70], (r, i) => leaf(x, y, r, k, i % 2 ? c : d));
  const pot = (x, y, w, c) => shape(`M${x - w / 2} ${y}h${w}l${-w * 0.16} ${w * 0.8}h${-w * 0.68}z`, c) + box(x - w / 2 - 4, y - 6, w + 8, 16, c, 5) + box(x - w / 2 - 4, y + 7, w + 8, 4, '#5a2430', 0, { opacity: 0.35 });
  const cup = (x, c) => line(`M${x + 17} 626c16-4 16 20 0 18`, c, 6) + box(x - 18, 616, 36, 36, c, 8) + oval(x, 617, 18, 5, '#7d4326');
  return picture(600, 800,
    shade('sky', ['#2b2350', '#7b3f72', '#ec7f6c', '#ffc98a']), shade('floor', ['#b0644a', '#7d3f3c']), light('sun', '#ffe7b0', 0.95),
    box(0, 0, 600, 800, 'url(#sky)'), disc(330, 440, 240, 'url(#sun)'), disc(330, 440, 40, '#fff3d0'),
    line('M80 300q12-12 22 0 10-12 22 0M150 268q9-9 17 0 8-9 17 0M470 250q9-9 17 0 8-9 17 0', '#4b2a56', 4),
    // the city
    shape('M0 470h44v-50h50v34h36v-74h52v90h44v-40h60v60h48v-26h40v-54h54v70h40v-96h50v66h42v-24h40v190H0z', '#8d4468', { opacity: 0.8 }), shape('M0 520h70v-34h64v50h56v-30h70v40h84v-54h56v36h60v-24h70v40h70v170H0z', '#4d274f'),
    many([[18, 536], [84, 502], [108, 502], [84, 530], [208, 522], [232, 522], [360, 508], [382, 508], [360, 536], [430, 544], [478, 520], [502, 520], [556, 556]], ([x, y]) => box(x, y, 11, 15, '#ffd07f', 2)),
    // the little lights
    lamps('M0 60Q150 170 300 92T600 70', 36, 11), lamps('M0 150Q120 220 250 172T600 176', 32, 8),
    // the floor and the railing
    box(0, 676, 600, 124, 'url(#floor)'), line('M0 716h600M0 760h600M120 676v40M330 676v40M520 676v40M60 716v44M230 716v44M430 716v44', '#5f2c33', 3, { opacity: 0.5 }),
    line('M24 574v110M72 574v110M120 574v110M168 574v110M216 574v110M264 574v110M312 574v110M360 574v110M408 574v110M456 574v110M504 574v110M552 574v110', '#2c1a35', 8), box(-10, 560, 620, 18, '#3a2145', 6), box(-10, 676, 620, 12, '#2c1a35', 4),
    // plants on both sides, one that hangs
    line('M520 0v112', '#2c1a35', 3), fan(520, 176, 0.62, '#4f9a72', '#3b7f63'), line('M492 170c-24 30-10 60-26 96M548 170c26 34 8 70 24 112M520 176c-6 34 8 58-2 92', '#4f9a72', 7), many([[478, 214], [468, 250], [564, 222], [570, 262], [518, 246]], ([x, y]) => disc(x, y, 9, '#6bb488')), pot(520, 128, 70, '#f0e2cf'),
    fan(78, 640, 1.75, '#3f8a68', '#2f6f57'), pot(78, 640, 104, '#d9705a'),
    fan(196, 690, 0.8, '#7db66f', '#5f9c5c'), pot(196, 690, 62, '#fff1dc'),
    line('M552 660v-170', '#6b3b34', 8), disc(552, 470, 46, '#3f8a68'), disc(520, 500, 32, '#2f6f57'), disc(584, 500, 34, '#4f9a72'), many([[532, 452], [566, 448], [550, 482], [520, 502], [586, 496], [574, 474]], ([x, y]) => disc(x, y, 7, '#ff9f8d')), pot(552, 656, 84, '#4a7e8a'),
    // the table for two
    oval(372, 776, 100, 13, '#3d1c2a', { opacity: 0.4 }), line('M372 660v90M372 740l-46 34M372 740l46 34', '#2c1a35', 9), oval(372, 662, 118, 24, '#c98052'), oval(372, 656, 118, 24, '#f0b57c'),
    cup(318, '#e2605c'), cup(420, '#fff1dc'), steam(314, 604, 78, 0.65), steam(416, 604, 92, 0.6),
    box(352, 632, 34, 26, '#fff6e6', 6, { opacity: 0.85 }), shape('M369 612c9 10 8 20 0 22-8-2-9-12 0-22z', '#ffb23e'), disc(369, 624, 46, 'url(#sun)', { opacity: 0.6 }));
}

/* ------------------------------------------------------------------ quiet prints */
/** Cream paper with a soft shadow under whatever lies on it. */
const paper = (under, ...inside) => picture(600, 800,
  shade('paper', ['#f9f1e7', '#ecdccb']), light('glow', '#fffdf8', 1), '<filter id="soft"><feGaussianBlur stdDeviation="13"/></filter>',
  box(0, 0, 600, 800, 'url(#paper)'), disc(300, 350, 360, 'url(#glow)'),
  group({ filter: 'url(#soft)', opacity: 0.32 }, under), ...inside);

/** A heart folded from one sheet. */
function foldedHeart() {
  const corners = [[0, -22], [-14, -42], [-36, -42], [-52, -24], [-52, -4], [0, 46]];
  const half = (side, colours) => many(colours, (c, i) => shape(`M${[corners[i], corners[(i + 1) % 6], [-25, -12]].map(([x, y]) => `${x * side} ${y}`).join('L')}z`, c, { stroke: c, 'stroke-width': 0.4, 'stroke-linejoin': 'round' }));
  return paper(heart(312, 424, 336, '#8a5548'),
    group({ transform: 'translate(300 396) rotate(-6) scale(3.3)' },
      half(1, ['#d39a92', '#e6b9b1', '#dba79f', '#cf938b', '#c4847d', '#cb8d86']), half(-1, ['#e0aea6', '#f0cbc4', '#e9bfb7', '#dfb0a8', '#d39d95', '#dcaaa2'])));
}

/** Two paper hearts on one thread. */
function twoHearts() {
  const hung = (x, y, size, r, colour, stitch) => group({ transform: `rotate(${r} ${x} ${y})` }, heart(x, y, size, colour), heart(x, y + 1, size * 0.82, 'none', { stroke: stitch, 'stroke-width': 1.6, 'stroke-dasharray': '4 3.4', 'stroke-linecap': 'round' }));
  return paper(heart(222, 436, 226, '#8a5548') + heart(408, 486, 178, '#8a5548'),
    line('M0 236Q290 330 600 212', '#b79d8a', 3), line('M214 277v80M398 267v153', '#b79d8a', 3),
    hung(214, 418, 224, -5, '#dba39b', '#f7e4dc'), hung(398, 468, 176, 6, '#cbab8b', '#f5e8d8'),
    disc(214, 277, 6, '#a88a76'), disc(398, 267, 6, '#a88a76'));
}

/** A heart balloon that is just leaving. */
function balloon() {
  return paper(heart(316, 336, 316, '#8a5548'),
    line('M296 440c26 70-44 120-10 190s-20 90-6 150', '#b79d8a', 3),
    group({ transform: 'rotate(5 300 310)' }, heart(300, 310, 312, '#dba39b'), shape('M300 441l-13 22h26z', '#c98b83'), shape('M198 268c-6-36 14-62 44-64', 'none', { stroke: '#f6dcd5', 'stroke-width': 15, 'stroke-linecap': 'round', opacity: 0.85 }), disc(196, 298, 7, '#f6dcd5', { opacity: 0.85 })),
    group({ fill: '#fffdf9', opacity: 0.9 }, '<path d="M70 640c-24 0-26-32 0-36 2-32 44-44 62-20 20-14 48-2 46 24 30-4 34 32 4 32zM424 716c-20 0-22-28 0-31 2-28 38-38 54-17 17-12 41-2 39 21 26-3 29 27 3 27z"/>'));
}

export const SAMPLE_MOMENTS = [cafe(), road(), sofa()];
export const SAMPLE_ROLL = [street(), chai(), beach(), concert(), cake(), train(), kite(), picnic(), kitchen(), balcony()];
export const HEART_PRINTS = [foldedHeart(), twoHearts(), balloon()];
