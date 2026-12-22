/**
 * Scene "xsanta": Santa arrives in the centre with a large gift bag and stands on a snowy rise.
 * Wrapped presents around him hold the reasons the sender wrote. Tap a present to read its reason.
 * When every reason has been read, Continue leads to the photo slideshow.
 *
 * Santa is drawn in code as three stacked SVG layers that share one viewBox (360 x 460): his body and
 * sack, the arm he waves with, and his head. Only the arm moves, as a transform of its own layer, so the
 * soft shading (a few blur filters) is painted once and never again while he waves.
 *
 * When it can, the scene shows a short rendered clip of Santa instead (/video/christmas/santa.mp4, see
 * ../plate.js): it plays once as he arrives, then holds its last frame with a slow, subtle idle. The clip
 * sits in his box, a soft elliptical mask melting its background into the scene's and fading out the
 * presents it has on the ground, so ours stay the only ones to tap. The drawn Santa is the fallback, used
 * when the clip is not ready in time, fails, or cannot play. Under reduced motion only its last frame shows.
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate, clamp, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { WRAPS, giftBody, giftLid } from '../../art/santa.js';
import { videoPlate, warmPlate } from '../plate.js';

register({
  en: {
    'xsanta.title': 'Santa is here!',
    'xsanta.open': 'Tap the presents to open them',
    'xsanta.done': 'Every gift is open',
    'xsanta.empty': 'Santa brought his gifts for you',
    'xsanta.gift': 'Open present {n}',
    'xsanta.next': 'Keep going ✨',
    'xsanta.art': 'Santa standing with a large gift bag',
  },
  hi: {
    'xsanta.title': 'सांता आ गए!',
    'xsanta.open': 'तोहफ़े खोलने के लिए उन पर टैप कीजिए',
    'xsanta.done': 'सारे तोहफ़े खुल गए',
    'xsanta.empty': 'सांता आपके लिए तोहफ़े लाए हैं',
    'xsanta.gift': 'तोहफ़ा {n} खोलिए',
    'xsanta.next': 'आगे चलिए ✨',
    'xsanta.art': 'बड़े तोहफ़ों के थैले के साथ खड़े सांता',
  },
});

/* ================================================================== drawing helpers */
const VIEW = { w: 360, h: 460 };
/** Where his boots meet the snow, as a share of the art's height. */
const FEET = 445 / 460;
/** The right edge of his sack, as a share of the art's width (his body is centred at 0.5). */
const ART_RIGHT = 354 / 360;
const DEVANAGARI = /[\u0900-\u097F]/;

const r1 = (v) => Math.round(v * 10) / 10;
const stops = (list) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a == null ? '' : ` stop-opacity="${a}"`}/>`).join('');
const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const S = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const E = (cx, cy, rx, ry, fill, more = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${more}/>`;
const C = (cx, cy, r, fill, more = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${more}/>`;

/** Small deterministic random numbers, so the art is the same every time. */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
function smooth(pts, closed = true) {
  const n = pts.length;
  const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

const quad = (a, b, c, t) => [
  (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0],
  (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1],
];

/**
 * A plush fur roll along the quadratic curve a-b-c, `thick` across: a chain of overlapping puffs, so its
 * edges have soft lumps and its ends are round. Each puff remembers which way the key light (upper left) is.
 */
function furRoll(a, b, c, thick, seed, { gap = 0.42, swell = 0.16 } = {}) {
  const rnd = prng(seed);
  let len = 0;
  let prev = a;
  for (let i = 1; i <= 20; i++) { const p = quad(a, b, c, i / 20); len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  const n = Math.max(1, Math.round(len / (thick * gap)));
  const puffs = [];
  const mid = [];
  const L = [-0.45, -0.89];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = quad(a, b, c, t);
    const q = quad(a, b, c, Math.min(1, t + 0.01));
    const o = quad(a, b, c, Math.max(0, t - 0.01));
    const l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
    let nx = -(q[1] - o[1]) / l;
    let ny = (q[0] - o[0]) / l;
    if (nx * L[0] + ny * L[1] < 0) { nx = -nx; ny = -ny; }
    const end = i === 0 || i === n ? 0.9 : 1;
    const r = (thick / 2) * end * (1 - swell / 2 + rnd() * swell);
    const j = (rnd() - 0.5) * thick * 0.08;
    puffs.push([r1(p[0] + nx * j), r1(p[1] + ny * j), r1(r)]);
    mid.push([p[0], p[1], nx, ny]);
  }
  return { puffs, mid, thick };
}

/** A ball of fur (the pom-pom): puffs round a centre. */
function furBall(cx, cy, R, seed) {
  const rnd = prng(seed);
  const puffs = [[cx, cy, r1(R * 0.72)]];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.3;
    puffs.push([r1(cx + Math.cos(a) * R * 0.52), r1(cy + Math.sin(a) * R * 0.52), r1(R * (0.42 + rnd() * 0.1))]);
  }
  return { puffs, mid: puffs.map(([x, y]) => [x, y, -0.45, -0.89]), thick: R, ball: [cx, cy, R] };
}

/* ================================================================== Santa's outlines (viewBox 360 x 460) */
const COAT = 'M158 158C140 160 124 166 112 178C96 194 84 220 78 250C73 274 72 296 74 314C110 326 150 332 180 332C210 332 250 326 286 314C288 296 287 274 282 250C276 220 264 194 248 178C236 166 220 160 202 158Z';
const SKIRT = 'M80 300C110 312 150 318 180 318C210 318 250 312 280 300C282 322 282 350 278 374C248 388 212 394 180 394C148 394 112 388 82 374C78 350 78 322 80 300Z';
const SACK = 'M266 296C246 312 234 344 236 382C238 420 262 446 296 446C332 446 354 420 354 384C354 346 340 314 322 296C306 290 282 290 266 296Z';
/* its locks end in soft, rounded curls (three points each), with rounded valleys between them */
const BEARD = smooth([[134, 106], [125, 128], [121, 154], [123, 182], [128, 206], [134, 226],
  [139, 239], [144, 246.5], [150, 246], [153, 242],
  [155.5, 252], [160.5, 260], [166.5, 258.5], [170, 251.5],
  [173.5, 262.5], [180, 269.5], [186.5, 262.5],
  [190, 251.5], [193.5, 258.5], [199.5, 260], [204.5, 252],
  [207, 242], [210, 246], [216, 246.5], [221, 239],
  [226, 226], [232, 206], [237, 182], [239, 154], [235, 128], [226, 106], [214, 128], [198, 142], [180, 146], [162, 142], [146, 128]]);
/** Soft grooves between the beard's locks: S-curves rising from each notch of its lower edge. */
const BEARD_GROOVES = 'M152 241C149 230 152 220 149 208M171 253C167 240 172 228 168 214C166 206 168 198 170 192'
  + 'M189 253C193 240 188 228 192 214C194 206 192 198 190 192M208 241C211 230 208 220 211 208'
  + 'M136 224C133 212 136 200 134 190M224 224C227 212 224 200 226 190';
/** The lit side of each lock, from its curled tip upwards. */
const BEARD_LOCKS = 'M141 236C138 226 141 214 139 202M158 254C154 242 159 228 156 214C155 206 156 198 158 190'
  + 'M177 262C173 248 179 234 176 220C175 210 176 200 178 190M196 254C199 242 195 228 198 214C199 206 198 198 197 190'
  + 'M214 236C217 226 214 214 216 202';
const BEARD_STRANDS = 'M144 228C142 220 144 212 143 204M162 244C159 234 163 224 161 214M181 254C178 244 182 234 180 224'
  + 'M199 244C201 234 198 224 200 214M216 228C218 220 216 212 217 204';
/** Each lock ends in a little curl. */
const BEARD_CURLS = 'M138 240C140 246 146 248 149 244M156 257C158 263 164 265 167 260M175 267C177 273 183 275 186 270'
  + 'M194 257C196 263 202 265 205 260M212 240C214 246 220 248 223 244';
const HAT = 'M132 98C126 64 146 34 180 28C212 24 240 40 254 64C262 78 268 94 268 108C260 100 250 90 240 84C238 90 234 94 230 98Z';
const FACE = 'M136 108C136 90 156 82 180 82C204 82 224 90 224 108C226 128 220 146 206 154C198 158 190 160 180 160C170 160 162 158 154 154C140 146 134 128 136 108Z';
const ARM_L = 'M128 180C112 178 96 184 84 194C78 186 74 174 72 162L36 168C38 188 42 208 48 222C54 234 66 240 80 238C96 236 112 230 126 224C134 210 134 194 128 180Z';
const ARM_R = 'M234 178C256 178 276 196 288 218C296 232 300 248 300 264L268 268C266 258 262 248 258 242C250 232 240 226 230 222C224 208 226 192 234 178Z';
const BOOT = 'M127 412H173C177 423 179 435 177 443Q176 448 170 448H104C91 448 85 440 89 430C93 420 109 415 127 415Z';
/** The waving arm turns about his shoulder (as a share of the art's box, for CSS). */
export const SHOULDER = { x: 122 / VIEW.w, y: 204 / VIEW.h };
/**
 * The waving arm's own layer covers only the arm (in the art's units), so the box that turns while he
 * waves stays small and never pokes past the screen edge on a narrow phone.
 */
const ARM_BOX = { x: 0, y: 96, w: 160, h: 156 };
/** The top corner of the buckle, where a glint twinkles. */
export const BUCKLE = { x: 163 / VIEW.w, y: 301 / VIEW.h };

/* ------------------------------------------------------------------ the sack, with presents peeking out */
function sack({ u }) {
  const box = (x, y, a, w, hh, paper, ribbon, bow) => `<g transform="translate(${x} ${y}) rotate(${a})">
      ${P(`M${-w / 2} 0H${w / 2}V${hh}H${-w / 2}Z`, paper)}${P(`M${-w / 2} 0H${w / 2}V${hh}H${-w / 2}Z`, u('pShade'))}
      ${P(`M${-w / 2 - 2} -6L${-w / 2 + 4} -11H${w / 2 + 3}L${w / 2 + 2} 0H${-w / 2 - 2}Z`, paper)}${P(`M${-w / 2 - 2} -6L${-w / 2 + 4} -11H${w / 2 + 3}L${w / 2 + 2} 0H${-w / 2 - 2}Z`, u('pTop'))}
      ${P(`M-3.4 0H3.4V${hh}H-3.4Z`, ribbon)}${P('M-1.8 -11H4.6L3.4 0H-3.4Z', ribbon)}${P(`M-3.4 0H3.4V${hh}H-3.4Z`, '#000', ' opacity=".12"')}
      ${bow ? `<g transform="translate(1.5 -9)">${P('M0 0C-3 -9 -15 -13 -15 -5C-15 1 -5 1 0 0ZM0 0C3 -9 15 -13 15 -5C15 1 5 1 0 0Z', ribbon)}${P('M0 0C-3 -7 -11 -9 -11.5 -5C-11 -2 -5 -1 0 0Z', '#000', ' opacity=".16"')}${S('M-12 -6C-10 -9 -6 -9 -3 -6', '#fff', 1.2, ' opacity=".6"')}${E(0, 0, 3.4, 3, ribbon)}${E(-1, -1, 1.2, 0.9, '#fff', ' opacity=".6"')}</g>` : ''}
    </g>`;
  return `<g>
    ${P(SACK, u('sackG'))}
    <g clip-path="${u('csack')}">
      ${P(SACK, u('weave'))}
      <g filter="${u('soft')}">
        ${S('M266 318C258 346 258 384 268 432M292 306C290 340 294 392 298 440M322 308C334 336 344 374 342 416', '#6e3f1a', 7, ' opacity=".42"')}
        ${S('M277 314C270 346 272 388 282 436M306 306C308 340 314 390 316 440', '#f6dcb0', 7, ' opacity=".32"')}
        ${P('M300 330C312 326 326 330 332 340C334 356 330 372 320 380C310 382 300 376 296 364C294 350 294 338 300 330Z', '#f4d9ad', ' opacity=".3"')}
        ${S('M296 366C304 378 316 382 326 376', '#6e3f1a', 4, ' opacity=".35"')}
        ${E(296, 446, 72, 20, '#3a1a08', ' opacity=".55"')}
        ${E(286, 302, 44, 11, '#5a3214', ' opacity=".5"')}
        ${S('M343 318C353 344 356 384 347 420', '#ffc965', 5, ' opacity=".45"')}
      </g>
      <g filter="${u('softer')}">${S('M246 300C236 336 236 392 252 440', '#2a0a0a', 22, ' opacity=".6"')}</g>
      <g filter="${u('fine')}">${S('M340 314C351 340 354 380 348 414', '#ffd9a0', 1.6, ' opacity=".5"')}</g>
    </g>
    ${P('M276 298C266 284 254 268 248 248C264 246 282 244 296 244C312 244 328 246 342 250C336 268 328 284 318 298Z', u('collar'))}
    ${E(295, 248, 48, 9.5, u('sackIn'))}
    ${box(277, 236, -13, 29, 24, u('pGreen'), '#f4cc68', true)}
    ${box(317, 228, 12, 31, 30, u('pRed'), '#fff1d6', true)}
    ${box(298, 246, 2, 24, 12, u('pGold'), '#b51f32', false)}
    ${P('M248 248C254 262 266 262 272 256C278 266 290 266 296 258C304 266 316 266 322 258C330 264 340 262 342 250C338 268 328 284 318 298C302 294 290 294 276 298C266 284 254 268 248 248Z', u('collar'))}${P('M248 248C254 262 266 262 272 256C278 266 290 266 296 258C304 266 316 266 322 258C330 264 340 262 342 250C338 268 328 284 318 298C302 294 290 294 276 298C266 284 254 268 248 248Z', u('weave'))}
    ${S('M252 258C262 266 270 266 274 262M300 262C306 268 316 268 320 263', '#fff4da', 1.8, ' opacity=".7"')}
    ${S('M262 276C268 284 272 290 276 296M330 270C326 280 322 290 318 296', '#7a4a22', 2.2, ' opacity=".35"')}
    ${S('M270 298C286 306 304 306 322 298', u('cord'), 7.5)}
    ${S('M270 298C286 306 304 306 322 298', '#6e420c', 7.5, ' stroke-dasharray="1.4 3.6" opacity=".5" stroke-linecap="butt"')}
    ${S('M272 296C288 303 304 303 320 296', '#fff6d8', 1.4, ' opacity=".7"')}
    ${S('M310 304C314 316 314 328 310 340M314 303C322 312 326 322 325 334', u('cord'), 3.8)}
    ${E(310, 343, 3.6, 4.6, u('cord'))}${E(325, 337, 3.6, 4.6, u('cord'))}
  </g>`;
}

/* ------------------------------------------------------------------ legs and glossy boots */
function legs({ u, fur }) {
  const boot = (flip) => `<g${flip ? ' transform="translate(360 0) scale(-1 1)"' : ''}>
      ${P('M134 384H170V414H134Z', u('leg'))}
      ${P(BOOT, u('boot'))}
      <g clip-path="${u('cboot')}">
        <g filter="${u('soft')}">
          ${E(112, 428, 16, 7, '#8a6a7a', ' opacity=".55"')}
          ${E(150, 420, 22, 5, '#b51f32', ' opacity=".4"')}
          ${S('M168 418C174 426 176 436 174 444', '#ffcf8a', 3, ' opacity=".35"')}
        </g>
        <g filter="${u('fine')}">
          ${S('M98 434C101 427 109 423 119 422', '#ffffff', 2.8, ' opacity=".9"')}
          ${S('M131 419C143 417 156 418 165 421', '#ffffff', 1.8, ' opacity=".3"')}
        </g>
        ${E(105, 426, 2.2, 1.4, '#ffffff', ' opacity=".95"')}
        ${P('M84 441.5H180V452H84Z', '#0a0507')}
        ${S('M92 441.5H177', '#7a6470', 1.2, ' opacity=".85"')}
      </g>
    </g>`;
  const cuffs = [furRoll([124, 409], [150, 412], [176, 409], 16, 17), furRoll([184, 409], [210, 412], [236, 409], 16, 31)];
  return `<g>${boot(false)}${boot(true)}${cuffs.map(fur).join('')}
    <g filter="${u('soft')}">${E(180, 391, 60, 8, '#1e020a', ' opacity=".7"')}</g></g>`;
}

/* ------------------------------------------------------------------ velvet coat: the belly, the skirt, belt and buckle */
function coat({ u, fur }) {
  const hem = furRoll([80, 371], [180, 403], [280, 371], 26, 5);
  const strip = furRoll([180, 246], [181, 310], [180, 378], 23, 9, { gap: 0.5 });
  const BELT_TOP = 'M70 290C110 302 150 308 180 308C210 308 250 302 290 290';
  const BELT_BOT = 'M70 314C110 326 150 332 180 332C210 332 250 326 290 314';
  return `<g>
    ${P(SKIRT, u('skirt'))}
    <g clip-path="${u('cskirt')}">
      <g filter="${u('softer')}">
        ${E(124, 336, 26, 20, '#ff8f8a', ' opacity=".42"')}
        ${E(180, 318, 110, 10, '#2a030d', ' opacity=".6"')}
        ${S('M268 318C274 336 276 354 274 372', '#ffc965', 7, ' opacity=".5"')}
      </g>
      <g filter="${u('soft')}">
        ${S('M108 326C110 340 110 352 106 364M140 330C142 344 142 356 140 368M222 330C220 344 220 356 222 368M252 326C250 340 250 352 254 364', '#4e0717', 3, ' opacity=".28"')}
        ${S('M114 328C117 342 117 354 114 364M228 330C226 344 226 356 228 366', '#ff8d88', 2.6, ' opacity=".3"')}
      </g>
    </g>
    ${P(COAT, u('suit'))}
    <g clip-path="${u('ccoat')}">
      <g filter="${u('softer')}">
        ${P('M98 226C88 246 86 270 92 290C100 296 112 292 118 282C120 262 118 242 112 228C108 220 102 220 98 226Z', '#ff9a92', ' opacity=".55"')}
        ${E(240, 256, 16, 24, '#ff7f80', ' opacity=".14"')}
        ${P('M136 246C150 262 166 272 180 276C194 272 210 262 224 246C214 262 198 280 180 282C162 280 146 262 136 246Z', '#2a030d', ' opacity=".45"')}
        ${E(180, 300, 110, 12, '#2a030d', ' opacity=".5"')}
        ${S('M266 196C282 226 290 262 288 300', '#ffc965', 8, ' opacity=".55"')}
        ${S('M94 196C80 226 74 262 74 300', '#ffcf8a', 5, ' opacity=".28"')}
        ${E(124, 190, 22, 18, '#3a0512', ' opacity=".45"')}${E(236, 190, 22, 18, '#3a0512', ' opacity=".45"')}
      </g>
      <g filter="${u('fine')}">
        ${S('M262 192C278 220 286 258 286 300', '#ffe0a0', 2, ' opacity=".75"')}
        ${S('M104 190C90 214 80 246 77 282', '#ffd9a8', 1.6, ' opacity=".3"')}
      </g>
    </g>
    <g filter="${u('fine')}">${S('M276 322C280 340 280 358 277 372', '#ffe0a0', 1.8, ' opacity=".65"')}</g>
    ${fur(strip)}
    ${P(`${BELT_TOP}C292 298 292 306 290 314C250 326 210 332 180 332C150 332 110 326 70 314C68 306 68 298 70 290Z`, u('belt'))}
    <g filter="${u('fine')}">${S('M74 293C112 305 150 311 180 311C210 311 248 305 286 293', '#a8949f', 1.6, ' opacity=".85"')}${S('M88 306C118 315 148 319 168 320', '#ffffff', 3, ' opacity=".16"')}${S('M287 296C290 302 290 308 288 313', '#ffc965', 2, ' opacity=".7"')}</g>
    ${S(BELT_BOT, '#000', 2, ' opacity=".45"')}
    <g transform="translate(180 320)">
      <g filter="${u('fine')}">${P('M-27 -14C-27 -18 -24 -20 -20 -20H20C24 -20 27 -18 27 -14V14C27 18 24 20 20 20H-20C-24 20 -27 18 -27 14Z', '#0b0306', ' opacity=".6"')}</g>
      ${P('M-27 -17C-27 -21 -24 -23 -20 -23H20C24 -23 27 -21 27 -17V11C27 15 24 17 20 17H-20C-24 17 -27 15 -27 11Z', u('gold'))}
      ${P('M-19 -15H19V9H-19Z', u('goldIn'))}
      ${P('M-16 -12H16V6H-16Z', u('belt'))}
      ${S('M-16 -11.4H16', '#8c7884', 1, ' opacity=".9"')}
      ${P('M-6 -4.5H20V0.5H-6Z', u('gold'))}
      ${S('M-25 -18C-24 -21 -22 -21.5 -19 -21.5H18', '#fffbe8', 1.6, ' opacity=".95"')}
      ${S('M25 -10V10C25 13 23 15 20 15H-14', '#6e4208', 1.4, ' opacity=".6"')}
      ${E(-17, -19, 8, 3.4, u('glint'))}
    </g>
    ${fur(hem)}
  </g>`;
}

/* ------------------------------------------------------------------ arms and gloves */
function wavingArm({ u, fur }) {
  const finger = (x, y, a, len, w) => `<g transform="translate(${x} ${y}) rotate(${a})">
      ${P(`M${-w / 2} 0V${-len + w / 2}A${w / 2} ${w / 2} 0 0 1 ${w / 2} ${-len + w / 2}V0Z`, u('glove'))}
      ${S(`M${w / 2 - 1.3} ${-len + w * 0.7}V-1`, '#b4a3c4', 1.2, ' opacity=".7"')}
      ${S(`M${-w / 2 + 1.5} ${-len + w * 0.8}V${-len + w * 1.7}`, '#ffffff', 1.3, ' opacity=".95"')}
    </g>`;
  // an open, gloved hand seen from the palm, fingers up (drawn about the wrist)
  const glove = `<g transform="translate(52 160) rotate(-14)">
      ${finger(-10.5, -20, -16, 15, 7.6)}${finger(-3.8, -23, -6, 19, 8)}${finger(3.6, -23, 4, 20, 8)}${finger(10.4, -20, 14, 16.5, 7.6)}
      ${P('M-14.5 2C-16 -8 -16 -18 -13 -24C-6 -27 6 -27 13 -24C16 -16 16 -6 13 2Z', u('glove'))}
      ${P('M11 -8C15 -13 20 -20 25 -23C29 -25 32 -21 30 -17C27 -11 21 -4 14 0Z', u('gloveR'))}
      ${S('M-7 -19C-5 -13 0 -9 7 -9', '#b4a3c4', 1.3, ' opacity=".75"')}
      ${S('M-12 -18C-12 -10 -11 -4 -9 1', '#ffffff', 1.4, ' opacity=".8"')}
    </g>`;
  return `<g>
    ${P(ARM_L, u('sleeve'))}
    <g clip-path="${u('carmL')}"><g filter="${u('soft')}">
      ${S('M58 198C58 212 66 224 82 230', '#ff7a7c', 8, ' opacity=".45"')}
      ${S('M84 198C88 204 92 208 98 210M82 214C88 216 94 216 100 214', '#4e0717', 3, ' opacity=".55"')}
      ${E(124, 206, 14, 30, '#2a030d', ' opacity=".7"')}
      ${E(54, 178, 22, 9, '#2a030d', ' opacity=".5"')}
      ${S('M40 172C42 196 50 220 64 234', '#ffd28a', 4, ' opacity=".55"')}
    </g></g>
    ${glove}${fur(furRoll([32, 171], [54, 166], [76, 158], 18, 41))}
  </g>`;
}

function holdingArm({ u, fur }) {
  // the gloved fist round the sack's gathered collar: four curled fingers, the thumb over them (about the wrist)
  const fingers = [[6, 23.5], [13.2, 24.5], [20.4, 22.5], [27.2, 18.5]];
  const finger = ([y, len]) => P(`M-9 ${y - 3.7}H${r1(-9 + len - 3.7)}A3.7 3.7 0 0 1 ${r1(-9 + len - 3.7)} ${r1(y + 3.7)}H-9Z`, u('finger'));
  const creases = fingers.slice(0, 3).map(([y, len]) => `M-7 ${r1(y + 3.7)}H${r1(-9 + len - 4.2)}`).join('');
  const tips = fingers.map(([y, len]) => `M${r1(-9 + len - 2.6)} ${r1(y - 2.2)}C${r1(-9 + len - 1)} ${r1(y - 1)} ${r1(-9 + len - 0.8)} ${r1(y + 1)} ${r1(-9 + len - 2)} ${r1(y + 2.4)}`).join('');
  return `<g>
    ${P(ARM_R, u('sleeve'))}
    <g clip-path="${u('carmR')}"><g filter="${u('soft')}">
      ${E(232, 206, 14, 34, '#2a030d', ' opacity=".75"')}
      ${S('M262 236C268 240 276 240 282 236', '#4e0717', 3, ' opacity=".55"')}
      ${S('M246 186C266 192 284 212 294 240', '#ffc965', 6, ' opacity=".7"')}
      ${S('M252 196C262 204 270 216 274 230', '#ff7a7c', 6, ' opacity=".3"')}
    </g></g>
    <g filter="${u('soft')}">${E(292, 296, 18, 6, '#3a1a08', ' opacity=".55"')}</g>
    <g transform="translate(285 264)">
      ${P('M-17 -2C-21 8 -21 22 -15 31C-11 36 -4 37 1 35L4 -2Z', u('glove'))}
      ${fingers.map(finger).join('')}
      <g filter="${u('fine')}">
        ${S(creases, '#8f7ca6', 1.5, ' opacity=".8"')}
        ${S(tips, '#ffffff', 1.3, ' opacity=".9"')}
        ${S('M-14 4C-16 12 -16 22 -12 29', '#ffffff', 2.2, ' opacity=".75"')}
        ${S('M17 6C18 14 17 22 13 28', '#ffc965', 1.4, ' opacity=".55"')}
      </g>
      ${P('M-17 3C-13 -1 -2 -2 8 1C11.5 2 12.5 5 10.5 7C6 9 -4 8 -12 10C-16.5 11 -19 7 -17 3Z', u('gloveR'))}
      <g filter="${u('fine')}">${S('M-12 3C-6 1 2 1 8 3', '#ffffff', 1.4, ' opacity=".9"')}${S('M-14 9.5C-8 8.5 0 8 7 7.5', '#9d8bb0', 1.1, ' opacity=".7"')}</g>
    </g>
    ${fur(furRoll([266, 262], [285, 267], [304, 260], 17, 47))}
  </g>`;
}

/* ------------------------------------------------------------------ head: face, beard, moustache, hat */
function eye(x, y, right, u) {
  return `<g transform="translate(${x} ${y}) scale(${right ? -1 : 1} 1)">
    ${P('M-8 1.4C-6.2 -6 5.8 -6.6 8 0C5.2 4.8 -5 5.4 -8 1.4Z', '#fff9f4')}
    ${C(0.6, -0.4, 5, u('iris'))}${C(0.6, -0.4, 2.3, '#0e0606')}
    ${C(-1.4, -2.4, 1.8, '#ffffff')}${C(2.8, 1.4, 0.8, '#ffffff', ' opacity=".8"')}
    ${P('M-9 1.2C-7 -7.4 6.2 -8.2 9 -1.4C6 -5.4 -5.6 -5.4 -9 1.2Z', '#3a1f18')}
    ${P('M-8.6 3.2C-4 7 4.6 6.8 8.6 1.8C4.8 4.8 -3.8 5.2 -8.6 3.2Z', '#e8a088')}
    ${S('M9.2 -1.8C10.8 -1.2 11.8 0 12.2 1.6M9.6 1.4C10.8 2.2 11.4 3.2 11.6 4.4', '#c98068', 0.9, ' opacity=".7"')}
  </g>`;
}

function head({ u, fur }) {
  return `<g>
    ${P('M126 100C114 108 112 126 120 138C126 148 138 146 141 136C145 122 141 108 133 100Z', u('puff'))}
    ${P('M234 100C246 108 248 126 240 138C234 148 222 146 219 136C215 122 219 108 227 100Z', u('puff'))}
    ${P(FACE, u('skin'))}
    <g clip-path="${u('cface')}">
      <g filter="${u('soft')}">${E(180, 106, 50, 9, '#7a2a2a', ' opacity=".45"')}</g>
      ${E(151, 134, 18, 14, u('apple'))}${E(209, 134, 18, 14, u('apple'))}
    </g>
    ${P(BEARD, u('beardG'))}
    <g clip-path="${u('cbeard')}">
      <g filter="${u('soft')}">
        ${E(180, 150, 62, 16, '#8a76a3', ' opacity=".55"')}
        ${E(174, 196, 30, 36, '#ffffff', ' opacity=".45"')}
        ${S(BEARD_GROOVES, '#8f7aa8', 4.5, ' opacity=".38"')}
        ${S(BEARD_LOCKS, '#ffffff', 6, ' opacity=".85"')}
        ${S('M127 150C124 178 128 204 138 228M233 150C236 178 232 204 222 228', '#a993bd', 7, ' opacity=".5"')}
        ${S('M234 156C238 182 234 210 222 234', '#ffd08a', 3.5, ' opacity=".55"')}
        ${E(180, 268, 40, 8, '#8f7aa8', ' opacity=".35"')}
      </g>
      <g filter="${u('fine')}">${S(BEARD_STRANDS, '#ffffff', 1.3, ' opacity=".85"')}${S(BEARD_GROOVES, '#a491b8', 1.1, ' opacity=".36"')}${S(BEARD_CURLS, '#ffffff', 2, ' opacity=".9"')}${S(BEARD_CURLS.replace(/M(\d+) (\d+)/g, (m, x, y) => `M${+x + 1} ${+y + 3}`), '#9d89b5', 1.2, ' opacity=".55"')}</g>
    </g>
    ${P('M168 154C170 165 190 165 192 154C186 157 174 157 168 154Z', '#6a1424')}
    ${P('M172 159.5C176 163 184 163 188 159.5C184 164 176 164 172 159.5Z', '#d8606a')}
    <g filter="${u('soft')}">${E(180, 156, 34, 7, '#6e5a86', ' opacity=".5"')}</g>
    ${P('M180 139C172 133 160 131 150 134C140 137 132 143 126 145C120 146 116 143 116 139C112 145 116 155 126 158C140 163 160 161 172 155C177 152 180 149 180 145Z', u('stache'))}
    ${P('M180 139C188 133 200 131 210 134C220 137 228 143 234 145C240 146 244 143 244 139C248 145 244 155 234 158C220 163 200 161 188 155C183 152 180 149 180 145Z', u('stache'))}
    <g filter="${u('fine')}">
      ${S('M174 142C164 141 150 143 138 150M176 148C164 151 148 155 134 156M186 142C196 141 210 143 222 150M184 148C196 151 212 155 226 156', '#b3a5c4', 1.4, ' opacity=".75"')}
      ${S('M168 137C158 136 147 139 138 144M192 137C202 136 213 139 222 144', '#ffffff', 2, ' opacity=".95"')}
    </g>
    <g filter="${u('fine')}">${E(181, 142, 10, 3.4, '#5e4a75', ' opacity=".55"')}</g>
    ${E(180, 132, 12, 10.5, u('nose'))}${E(175.5, 127.5, 4.4, 3.1, u('spec'))}
    ${eye(160, 119, false, u)}${eye(200, 119, true, u)}
    ${P('M143 112C147 104 158 101 168 104C173 105 175 109 173 111C164 109 154 110 146 116C143 116 142 114 143 112Z', u('stache'))}
    ${P('M217 112C213 104 202 101 192 104C187 105 185 109 187 111C196 109 206 110 214 116C217 116 218 114 217 112Z', u('stache'))}
    ${S('M150 108C156 105 162 105 168 106M210 108C204 105 198 105 192 106', '#ffffff', 1.4, ' opacity=".9"')}
    ${P(HAT, u('hatG'))}
    <g clip-path="${u('chat')}">
      <g filter="${u('soft')}">
        ${S('M198 36C222 42 242 58 254 80', '#ff9c92', 6, ' opacity=".45"')}
        ${S('M224 90C232 78 242 74 254 76', '#3e0512', 6, ' opacity=".6"')}
        ${S('M246 54C258 70 266 88 266 106', '#ffc965', 5, ' opacity=".75"')}
        ${S('M150 48C166 34 186 30 204 32', '#ffc965', 4, ' opacity=".4"')}
        ${E(180, 96, 54, 10, '#2a030d', ' opacity=".7"')}
      </g>
      <g filter="${u('fine')}">${S('M200 36C220 42 238 56 250 74', '#ffc2b6', 1.6, ' opacity=".6"')}</g>
    </g>
    ${fur(furRoll([121, 95], [180, 108], [239, 95], 24, 13))}
    ${fur(furBall(268, 113, 15, 77))}
  </g>`;
}

/**
 * Santa in three layers (body and sack, the waving arm, the head), each an SVG over the same 360 x 460 box.
 * `id` starts every id, because ids are shared by the whole document. The first layer holds all the defs.
 */
export function santaLayers(id) {
  const u = (n) => `url(#${id}-${n})`;
  const lg = (n, at, list) => `<linearGradient id="${id}-${n}" ${at}>${stops(list)}</linearGradient>`;
  const rg = (n, at, list) => `<radialGradient id="${id}-${n}" ${at}>${stops(list)}</radialGradient>`;
  const clip = (n, d) => `<clipPath id="${id}-c${n}"><path d="${d}"/></clipPath>`;
  const blur = (n, sd) => `<filter id="${id}-${n}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${sd}"/></filter>`;
  const more = [];
  let rolls = 0;
  /** A fur roll: its puffs in one soft white, then light and lavender shade painted inside them. */
  const fur = (roll) => {
    const k = `f${rolls++}`;
    const { puffs, mid, thick, ball } = roll;
    const circles = puffs.map(([x, y, r]) => C(x, y, r, '#f1e8e9')).join('');
    more.push(`<clipPath id="${id}-${k}">${circles}</clipPath>`);
    const off = (f) => smooth(mid.map(([x, y, nx, ny]) => [x + nx * thick * f, y + ny * thick * f]), false);
    let lumps = '';
    puffs.forEach(([x, y, r], i) => {
      const [, , nx, ny] = mid[i];
      lumps += E(r1(x + nx * r * 0.35 - ny * r * 0.1), r1(y + ny * r * 0.35 + nx * r * 0.1), r1(r * 0.55), r1(r * 0.42), '#ffffff', ' opacity=".95"');
      lumps += E(r1(x - nx * r * 0.62), r1(y - ny * r * 0.62), r1(r * 0.5), r1(r * 0.3), '#9c82a2', ' opacity=".35"');
    });
    const shade = ball
      ? `${C(r1(ball[0] + ball[2] * 0.42), r1(ball[1] + ball[2] * 0.5), r1(ball[2] * 0.9), '#8f7397', ' opacity=".55"')}${C(r1(ball[0] - ball[2] * 0.35), r1(ball[1] - ball[2] * 0.38), r1(ball[2] * 0.55), '#ffffff', ' opacity=".8"')}`
      : `${S(off(-0.48), '#8f7397', r1(thick * 0.36), ' opacity=".62"')}${S(off(-0.2), '#c9b4c8', r1(thick * 0.3), ' opacity=".4"')}${S(off(0.18), '#ffffff', r1(thick * 0.3), ' opacity=".7"')}`;
    return `<g>${circles}</g><g clip-path="${u(k)}"><g filter="${u(thick >= 20 ? 'soft' : 'fine')}">${shade}${lumps}</g></g>`;
  };
  const ctx = { u, fur };
  const body = `${E(196, 445, 166, 13, u('floor'))}${sack(ctx)}${legs(ctx)}${coat(ctx)}${holdingArm(ctx)}`;
  const arm = wavingArm(ctx);
  const top = head(ctx);
  const defs = [
    blur('soft', 2.6), blur('softer', 5.5), blur('fine', 1),
    // velvet: lit from the upper left, deep wine in the turns
    rg('suit', 'cx=".34" cy=".26" r=".95" fx=".3" fy=".2"', [[0, '#ee5058'], [0.2, '#d8293b'], [0.5, '#b51c31'], [0.78, '#860f28'], [1, '#4e0717']]),
    rg('skirt', 'cx=".3" cy=".1" r="1"', [[0, '#e94550'], [0.35, '#c62236'], [0.75, '#8e1129'], [1, '#56081a']]),
    rg('sleeve', 'cx=".4" cy=".3" r=".85"', [[0, '#e5404c'], [0.4, '#c22235'], [0.8, '#8c112a'], [1, '#5a0a1c']]),
    rg('hatG', 'cx=".3" cy=".3" r=".9"', [[0, '#f4585f'], [0.3, '#d6283a'], [0.65, '#a5162d'], [1, '#5c0a1c']]),
    lg('leg', 'x1="0" y1="0" x2="1" y2="0"', [[0, '#3c0410'], [0.3, '#8e1227'], [0.55, '#a8192e'], [1, '#43050f']]),
    // fur, beard and gloves: warm white with lavender shade
    rg('puff', 'cx=".38" cy=".32" r=".72"', [[0, '#ffffff'], [0.45, '#f7f1ee'], [0.8, '#ddcfd8'], [1, '#b49cb0']]),
    rg('beardG', 'cx=".42" cy=".14" r="1" fy=".05"', [[0, '#ffffff'], [0.42, '#f6f2f3'], [0.75, '#e0d6e2'], [1, '#b9a8c6']]),
    lg('stache', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#ffffff'], [0.45, '#f7f3f5'], [1, '#cfc2d8']]),
    lg('glove', 'x1="0" y1="0" x2="1" y2="1"', [[0, '#ffffff'], [0.5, '#f3eef2'], [1, '#c9bcd3']]),
    lg('gloveR', 'x1="1" y1="0" x2="0" y2="1"', [[0, '#ffffff'], [0.5, '#f3eef2'], [1, '#c9bcd3']]),
    lg('finger', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#ffffff'], [0.55, '#f1ecf1'], [1, '#bcadc9']]),
    // face
    rg('skin', 'cx=".42" cy=".42" r=".7"', [[0, '#ffe9da'], [0.5, '#fdcaa9'], [0.85, '#eda585'], [1, '#da8f72']]),
    rg('apple', '', [[0, '#ff9585', 0.8], [0.55, '#ffa392', 0.38], [1, '#ffa392', 0]]),
    rg('nose', 'cx=".36" cy=".3" r=".8"', [[0, '#ffd8c8'], [0.28, '#fca592'], [0.68, '#e3725f'], [1, '#b74b44']]),
    rg('iris', 'cx=".45" cy=".42" r=".58"', [[0, '#9a7258'], [0.5, '#53332a'], [1, '#1a0d0b']]),
    // leather, gold, the cloth sack
    lg('belt', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#5d4852'], [0.16, '#2e2128'], [0.6, '#140c10'], [1, '#080406']]),
    rg('boot', 'cx=".22" cy=".28" r=".9"', [[0, '#7a6270'], [0.18, '#3d2b35'], [0.55, '#191015'], [1, '#060304']]),
    lg('gold', 'x1="0" y1="0" x2="1" y2="1"', [[0, '#fff6d6'], [0.2, '#f9d97c'], [0.45, '#c88f2d'], [0.62, '#f3cf74'], [0.8, '#b0761f'], [1, '#7a4a0e']]),
    lg('goldIn', 'x1="1" y1="1" x2="0" y2="0"', [[0, '#fff3c6'], [0.4, '#e9b650'], [1, '#7f4f10']]),
    lg('cord', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#fff1bf'], [0.4, '#eebd55'], [1, '#8f5c14']]),
    rg('sackG', 'cx=".28" cy=".3" r=".95"', [[0, '#f3dcb0'], [0.32, '#deb47c'], [0.68, '#b5824c'], [1, '#6e4222']]),
    `<pattern id="${id}-weave" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><path d="M0 .75H3M.75 0V3" stroke="#6e4222" stroke-width=".55" opacity=".16"/><path d="M0 2.25H3M2.25 0V3" stroke="#fff3da" stroke-width=".45" opacity=".12"/></pattern>`,
    lg('collar', 'x1="0" y1="0" x2="1" y2="0"', [[0, '#d9b077'], [0.35, '#f8e3bb'], [0.7, '#d3a56b'], [1, '#8c5b2e']]),
    lg('sackIn', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#2e180b'], [1, '#5e3a1d']]),
    // light
    rg('spec', '', [[0, '#ffffff', 0.95], [0.45, '#ffffff', 0.35], [1, '#ffffff', 0]]),
    rg('floor', '', [[0, '#12010a', 0.75], [0.5, '#12010a', 0.38], [1, '#12010a', 0]]),
    rg('glint', '', [[0, '#fffbe8', 1], [0.25, '#ffe9a8', 0.7], [1, '#ffcf6e', 0]]),
    // the presents in the sack
    lg('pGreen', 'x1="0" y1="0" x2="1" y2="0"', [[0, '#2f8a5e'], [0.6, '#1d6447'], [1, '#0c3626']]),
    lg('pRed', 'x1="0" y1="0" x2="1" y2="0"', [[0, '#e8424f'], [0.6, '#b51f32'], [1, '#6a0b1d']]),
    lg('pGold', 'x1="0" y1="0" x2="1" y2="0"', [[0, '#ffe7a6'], [0.6, '#e2aa44'], [1, '#93601a']]),
    lg('pTop', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#ffffff', 0.42], [1, '#ffffff', 0.14]]),
    lg('pShade', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#000', 0.4], [0.3, '#000', 0], [1, '#000', 0.25]]),
    clip('coat', COAT), clip('skirt', SKIRT), clip('sack', SACK), clip('beard', BEARD), clip('hat', HAT),
    clip('armL', ARM_L), clip('armR', ARM_R), clip('face', FACE), clip('boot', BOOT),
    ...more,
  ].join('');
  const svg = (inner, cls) => `<svg class="xs-santa__layer ${cls}" viewBox="0 0 ${VIEW.w} ${VIEW.h}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const armSvg = `<svg class="xs-santa__layer is-arm" viewBox="${ARM_BOX.x} ${ARM_BOX.y} ${ARM_BOX.w} ${ARM_BOX.h}" aria-hidden="true" focusable="false">${arm}</svg>`;
  return { body: svg(`<defs>${defs}</defs>${body}`, 'is-body'), arm: armSvg, head: svg(top, 'is-head') };
}

/* ================================================================== layout */
/** The narrowest column of notes beside the presents (wide screens). */
const SIDE_NOTE = 150;

/** Landscape: Santa centred, the presents in a row on the snow, alternating left and right of him. */
function wideRow(w, H, count, santaH, size) {
  const santaW = santaH * (VIEW.w / VIEW.h);
  const santa = { x: (w - santaW) / 2, y: Math.max(0, (H - santaH) / 2), w: santaW, h: santaH };
  const foot = santa.y + santaH * FEET;
  // beside his boots on the left, in front of the sack on the right, then further out
  const left0 = santa.x + santaW * (88 / VIEW.w) - size - 4;
  const right0 = santa.x + santaW * 0.9;
  const gifts = [];
  for (let i = 0; i < count; i++) {
    const k = Math.floor(i / 2);
    gifts.push({ x: i % 2 === 0 ? left0 - k * (size + 8) : right0 + k * (size + 8), y: foot - size * 0.96, w: size, h: size });
  }
  const minX = Math.min(santa.x + santaW * 0.08, ...gifts.map((g) => g.x));
  const maxX = Math.max(santa.x + santaW * 0.985, ...gifts.map((g) => g.x + g.w));
  // the middle of the screen that Santa and the presents need, the same on both sides of the centre
  const half = Math.max(w / 2 - minX, maxX - w / 2) + 12;
  return { santa, gifts, foot, side: w / 2 - half, mid: half * 2 };
}

/**
 * Places for Santa and the presents, in pixels inside the stage area (w x h), for n presents.
 * Santa stays centred and stands on the snow; the presents sit on the snow beside him and, on a portrait
 * screen, in a row in front of him.
 *   reserve  height kept free at the bottom for the opened notes (portrait)
 *   front    keep room for the row in front of him (false once every present is open)
 *   columns  keep a column for notes on each side (landscape, once a note is showing)
 * Returns { santa, gifts, foot, landscape, side, mid }: foot is the y of the snow line under his boots; on
 * wide screens mid is the width Santa and the presents need in the centre and side what is left on either side
 * of it for a column of notes.
 */
export function arrangeSanta(w, h, n, { reserve = 0, front = true, columns = false } = {}) {
  const count = Math.max(0, Math.min(5, n));
  const landscape = w > h * 1.25;
  const aspect = VIEW.w / VIEW.h;
  if (landscape) {
    const H = Math.max(80, h);
    let santaH = Math.min(H * 0.97, 470);
    let size = clamp(Math.min(H * 0.3, santaH * aspect * 0.42), 34, 84);
    // once every present is open, the row is gone and Santa may use its room
    const row = front ? count : 0;
    const need = columns ? clamp(w * 0.2, SIDE_NOTE, 220) : 4;
    let plan = wideRow(w, H, row, santaH, size);
    while (santaH > 90 && plan.side < need) {
      santaH *= 0.95;
      size = Math.max(34, size * 0.96);
      plan = wideRow(w, H, row, santaH, size);
    }
    for (const g of plan.gifts) {
      g.x = clamp(g.x, 2, Math.max(2, w - g.w - 2));
      g.y = clamp(g.y, 2, Math.max(2, h - g.h - 2));
    }
    return { ...plan, side: Math.max(0, plan.side), landscape };
  }

  const H = Math.max(120, h - reserve);
  const size = clamp(Math.min(w * 0.22, H * 0.15), 44, 100);
  const inFront = count === 1 ? 1 : Math.max(0, count - 2);
  const frontRoom = inFront && front ? size + 6 : 0;
  // as tall as the room allows on a tall phone, while his sack (the art's right edge) stays on screen
  const fitH = ((w / 2 - 8) / (ART_RIGHT - 0.5)) / aspect;
  const santaH = Math.max(60, Math.min((H - frontRoom) * 0.94, w * 1.2, fitH, 480));
  const santaW = santaH * aspect;
  const groupH = santaH * FEET + frontRoom;
  const santa = { x: (w - santaW) / 2, y: Math.max(0, (H - groupH) / 2 - H * 0.02), w: santaW, h: santaH };
  const foot = santa.y + santaH * FEET;
  const gifts = [];
  if (count >= 2) {
    // on the snow beside his boots, and in front of the sack
    gifts.push({ x: santa.x + santaW * (90 / VIEW.w) - size, y: foot - size * 0.96, w: size, h: size });
    gifts.push({ x: santa.x + santaW * 0.86, y: foot - size * 0.96, w: size, h: size });
  }
  if (inFront && front) {
    const gap = Math.min(14, size * 0.16);
    const rowW = inFront * size + (inFront - 1) * gap;
    for (let i = 0; i < inFront; i++) gifts.push({ x: (w - rowW) / 2 + i * (size + gap), y: foot + 4, w: size, h: size });
  }
  for (const g of gifts) {
    g.x = clamp(g.x, 2, Math.max(2, w - g.w - 2));
    g.y = clamp(g.y, 2, Math.max(2, h - g.h - 2));
  }
  return { santa, gifts, foot, landscape, side: 0, mid: w };
}

/* ================================================================== the rendered clip */
const CLIP = {
  // The version changes when the clip files change, so a browser holding the earlier files for a day fetches these.
  src: '/video/christmas/santa.mp4?v=3',
  start: '/video/christmas/santa-start.webp?v=3',
  end: '/video/christmas/santa-end.webp?v=3',
};
/** How long the clip (or, under reduced motion, its still) may take to be ready before the drawn Santa is used. */
const CLIP_WAIT = 2500;

/**
 * The plate that shows the clip's Santa in his box, or null when the drawn Santa should show instead.
 * Under reduced motion it is only the clip's last frame, as a still (no video is loaded).
 */
async function santaPlate(reduced) {
  if (reduced) {
    const img = h('img', { attrs: { src: CLIP.end, alt: '', draggable: 'false', decoding: 'async' } });
    const el = h('div', { class: 'vplate xs-plate', attrs: { 'aria-hidden': 'true' } }, img);
    const ok = await Promise.race([
      img.decode().then(() => true, () => false),
      new Promise((r) => setTimeout(() => r(false), CLIP_WAIT)),
    ]);
    return ok ? { el, play: async () => true, showEnd() {}, dispose() {} } : null;
  }
  const plate = videoPlate({ src: CLIP.src, poster: CLIP.start, end: CLIP.end, cls: 'xs-plate' });
  if (await plate.ready(CLIP_WAIT)) return plate;
  plate.dispose();
  return null;
}

/* ================================================================== the scene */
/** Santa's markup, built ahead in idle time while the scene before plays (see preload), used once. */
let ready = null;
const newId = () => `xs${Math.random().toString(36).slice(2, 7)}`;
function takeSanta() {
  const made = ready || { uid: newId() };
  ready = null;
  return { uid: made.uid, art: made.art || santaLayers(made.uid) };
}

export default {
  id: 'xsanta',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    if (typeof window === 'undefined') return;
    // the clip (or under reduced motion its last frame) downloads while the earlier scenes play
    try {
      if (prefersReducedMotion()) new Image().src = CLIP.end;
      else {
        warmPlate(CLIP.src);
        for (const src of [CLIP.start, CLIP.end]) new Image().src = src;
      }
    } catch { /* best effort */ }
    if (ready) return;
    const build = () => {
      const uid = newId();
      try { ready = { uid, art: santaLayers(uid) }; } catch { ready = null; }
    };
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(build, { timeout: 2500 });
      ctx.cleanup(() => window.cancelIdleCallback(handle));
    } else {
      const handle = setTimeout(build, 400);
      ctx.cleanup(() => clearTimeout(handle));
    }
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const { uid, art } = takeSanta();
    const reasons = (ctx.gift.reasons || []).map((r) => String(r || '').trim()).filter(Boolean).slice(0, WRAPS.length);
    const decorative = reasons.length === 0;
    const giftCount = decorative ? 3 : reasons.length;

    const title = h('h2', { class: 'xs-title' });
    const prompt = h('p', { class: 'xs-prompt', attrs: { 'aria-live': 'polite' } });
    const head = h('header', { class: 'xs-head' }, title, prompt);

    const arm = h('div', { class: 'xs-santa__arm' }, fromHTML(art.arm));
    const pct = (v) => `${(v * 100).toFixed(2)}%`;
    Object.assign(arm.style, {
      left: pct(ARM_BOX.x / VIEW.w),
      top: pct(ARM_BOX.y / VIEW.h),
      width: pct(ARM_BOX.w / VIEW.w),
      height: pct(ARM_BOX.h / VIEW.h),
      transformOrigin: `${pct((SHOULDER.x * VIEW.w - ARM_BOX.x) / ARM_BOX.w)} ${pct((SHOULDER.y * VIEW.h - ARM_BOX.y) / ARM_BOX.h)}`,
    });
    const fig = h('div', { class: 'xs-santa__fig' }, fromHTML(art.body), arm, fromHTML(art.head));
    const glint = h('span', { class: 'xs-glint', attrs: { 'aria-hidden': 'true' } });
    glint.style.left = `${(BUCKLE.x * 100).toFixed(1)}%`;
    glint.style.top = `${(BUCKLE.y * 100).toFixed(1)}%`;
    const santa = h('div', { class: 'xs-santa', attrs: { role: 'img' } }, fig, glint);

    // warm key light behind him, a pool of light on the snow, and a few restrained twinkles
    const halo = h('div', { class: 'xs-halo', attrs: { 'aria-hidden': 'true' } },
      h('span', { class: 'xs-glow' }), h('span', { class: 'xs-pool' }));
    const SPARKS = [[-6, 18, 0.9], [104, 10, 0.7], [16, -2, 0.55], [98, 54, 0.8], [-10, 58, 0.6], [84, -6, 1]];
    SPARKS.forEach(([x, y, s], i) => {
      const spark = h('span', { class: 'xs-spark' });
      spark.style.left = `${x}%`;
      spark.style.top = `${y}%`;
      spark.style.setProperty('--s', String(s));
      spark.style.setProperty('--delay', `${(-i * 0.93).toFixed(2)}s`);
      halo.append(spark);
    });

    const list = h('ul', { class: 'xs-gifts', attrs: { role: 'list' } });
    const notes = h('ul', { class: 'xs-notes', attrs: { role: 'list', 'aria-live': 'polite' } });
    const area = h('div', { class: 'xs-area' }, halo, santa, list, notes);
    const snow = h('div', { class: 'xs-snow', attrs: { 'aria-hidden': 'true' } },
      h('span', { class: 'xs-drift is-left' }), h('span', { class: 'xs-drift is-right' }), h('span', { class: 'xs-drift is-main' }),
      h('span', { class: 'xs-drift is-front' }));
    // a gentle snowfall behind him: the film's shared snow falls behind this scene's own sky, so it brings its own
    const fall = h('div', { class: 'xs-fall', attrs: { 'aria-hidden': 'true' } });
    const rnd = prng(1225);
    for (let i = 0; i < 36; i++) {
      const flake = h('span', { class: 'xs-flake' });
      const d = 10 + rnd() * 10;
      flake.style.left = `${(rnd() * 100).toFixed(1)}%`;
      flake.style.setProperty('--y', `${(4 + rnd() * 90).toFixed(1)}%`);
      flake.style.setProperty('--r', `${(2.4 + rnd() * 3.2).toFixed(1)}px`);
      flake.style.setProperty('--a', (0.5 + rnd() * 0.45).toFixed(2));
      flake.style.setProperty('--sway', `${Math.round(5 + rnd() * 12)}px`);
      flake.style.animationDuration = `${d.toFixed(1)}s`;
      flake.style.animationDelay = `${(-rnd() * d).toFixed(1)}s`;
      fall.append(flake);
    }
    stage.append(h('div', { class: 'xs-bg', attrs: { 'aria-hidden': 'true' } }), fall, snow, head, area);

    let allOpened = false;
    const items = Array.from({ length: giftCount }, (_, i) => {
      const body = h('span', { class: 'xs-gift__part' }, fromHTML(giftBody(`${uid}-g${i}`, i)));
      const lid = h('span', { class: 'xs-gift__part is-lid' }, fromHTML(giftLid(`${uid}-g${i}`, i)));
      const btn = h('button', { class: 'xs-gift-btn', type: 'button' }, h('span', { class: 'xs-gift', attrs: { 'aria-hidden': 'true' } }, body, lid));
      if (decorative) {
        btn.disabled = true;
        btn.tabIndex = -1;
      }
      const note = h('li', { class: 'xs-note' });
      if (!decorative) {
        const text = h('span', { class: ['xs-note__text', DEVANAGARI.test(reasons[i]) && 'is-deva'] });
        text.textContent = reasons[i];
        note.append(h('span', { class: 'xs-note__sheet' }, text));
        for (const [name, value] of Object.entries(WRAPS[i].note)) note.style.setProperty(name, value);
      }
      const cell = h('li', { class: 'xs-cell' }, btn);
      list.append(cell);
      notes.append(note);
      return { i, btn, cell, note, body, lid, open: false };
    });

    const render = () => {
      title.textContent = ctx.t('xsanta.title');
      prompt.textContent = ctx.t(decorative ? 'xsanta.empty' : allOpened ? 'xsanta.done' : 'xsanta.open');
      santa.setAttribute('aria-label', ctx.t('xsanta.art'));
      items.forEach((it) => it.btn.setAttribute('aria-label', decorative ? ctx.t('xsanta.art') : ctx.t('xsanta.gift', { n: it.i + 1 })));
    };
    render();
    ctx.onLang(render);

    let last = null;
    let lastFoot = null;
    const place = (el, b) => Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
    /** Lays everything out. glide: Santa and the snow move to their new places smoothly (notes took room). */
    function layout(glide = false) {
      const w = area.clientWidth;
      const hgt = area.clientHeight;
      if (!w || !hgt) return;
      const landscape = w > hgt * 1.25;
      stage.classList.toggle('is-wide', landscape);
      const shown = !!notes.querySelector('.xs-note.is-on');
      const plan = arrangeSanta(w, hgt, giftCount, {
        reserve: !landscape && shown ? notes.offsetHeight + 10 : 0,
        front: !allOpened,
        columns: landscape && shown,
      });
      const prev = last;
      last = plan.santa;
      place(santa, plan.santa);
      place(halo, plan.santa);
      plan.gifts.forEach((g, i) => place(items[i].cell, g));
      // the snow rises to his boots; wide screens put the notes in columns beside the presents
      const foot = Math.round(area.offsetTop + plan.foot);
      stage.style.setProperty('--xs-foot', `${foot}px`);
      notes.style.setProperty('--xs-side', `${Math.max(SIDE_NOTE, Math.floor(plan.side))}px`);
      notes.style.setProperty('--xs-mid', `${Math.ceil(plan.mid)}px`);
      if (glide && prev && !reduced && Math.abs(prev.w - plan.santa.w) + Math.abs(prev.y - plan.santa.y) > 1) {
        const k = prev.w / plan.santa.w;
        const ease = { duration: 560, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' };
        const move = [{ transform: `translate(${prev.x - plan.santa.x}px, ${prev.y - plan.santa.y}px) scale(${k})` }, { transform: 'none' }];
        animate(santa, move, ease);
        animate(halo, move, ease);
        if (lastFoot != null && lastFoot !== foot) animate(snow, [{ transform: `translateY(${lastFoot - foot}px)` }, { transform: 'none' }], ease);
      }
      lastFoot = foot;
    }
    layout();
    const ro = new ResizeObserver(() => layout());
    ro.observe(area);
    ro.observe(notes);
    ctx.cleanup(() => ro.disconnect());

    // the rendered Santa, when its clip is ready in time; otherwise the drawn one stays. He and his presents
    // are hidden till then, so they arrive together (shown during the wait, the presents would vanish and drop in again)
    area.style.visibility = 'hidden';
    const plate = await santaPlate(reduced);
    // an abort during the wait may already have run the cleanups: dispose it here, not in one of them
    if (signal.aborted) {
      if (plate) plate.dispose();
      throw abortError();
    }
    // a finished scene stays on screen under the next one as it fades in: the end still covers the
    // stopped video, so Santa doesn't snap back to the clip's first frame (its poster) during the hand-off
    if (plate) ctx.cleanup(() => { plate.showEnd(0); plate.dispose(); });
    area.style.visibility = '';
    if (plate) {
      santa.prepend(plate.el);
      stage.classList.add('has-clip');
      // played once as he arrives, then its last frame holds with a slow idle (a still if it could not play).
      // At the end the still (the same frame) goes up at once over the video, so it is already painted when
      // the video is stopped at the hand-off and the clip's poster (its first frame) can't show through.
      plate.play().then((ok) => {
        if (signal.aborted) return;
        plate.showEnd(ok ? 0 : 400);
        santa.classList.add('is-holding');
      }, () => {});
    }

    if (!reduced) {
      animate(santa, [
        { opacity: 0, transform: 'translateY(46px) scale(0.84)' },
        { opacity: 1, transform: 'translateY(-6px) scale(1.01)', offset: 0.7 },
        { opacity: 1, transform: 'none' },
      ], { duration: 1100, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      animate(halo, [{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 1, transform: 'none' }], { duration: 1400, easing: 'ease-out' });
      items.forEach((it, i) => animate(it.cell, [
        { opacity: 0, transform: 'translateY(-36px) scale(0.6)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 650, delay: 600 + i * 130, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)' }));
    }
    try { ctx.audio.sfx('jingle'); } catch { /* optional */ }
    await ctx.sleep(reduced ? 300 : 800 + items.length * 130);
    stage.classList.add('is-settled');

    if (!decorative) {
      let opened = 0;
      let resolveAll;
      const all = new Promise((r) => { resolveAll = r; });
      const openGift = (it) => {
        if (it.open) return;
        it.open = true;
        opened++;
        it.btn.disabled = true;
        it.cell.classList.add('is-open');
        if (!reduced) {
          // the lid pops off, the box sinks into the snow
          animate(it.lid, [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(-8%, -46%) rotate(-16deg)', opacity: 1, offset: 0.55 },
            { transform: 'translate(-14%, -70%) rotate(-24deg)', opacity: 0 },
          ], { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
          animate(it.body, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(10%) scale(0.86)', opacity: 0 }], { duration: 460, delay: 160, easing: 'ease-in' });
        }
        it.note.classList.add('is-on');
        // on a phone the odd note out sits centred under the others
        const on = items.filter((x) => x.note.classList.contains('is-on'));
        items.forEach((x) => x.note.classList.toggle('is-solo', on.length % 2 === 1 && x === on[on.length - 1]));
        try {
          ctx.audio.sfx('pop', { pitch: 0.92 + opened * 0.07 });
          ctx.audio.sfx('paper');
        } catch { /* optional */ }
        vibrate(10);
        const r = it.btn.getBoundingClientRect();
        if (!reduced) ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.top + r.height * 0.4, count: 10, radius: 40, colors: ['#FFF0D9', '#E8B85B', '#ffffff'] });
        // once all are open, the room kept for the row in front of him goes back to Santa
        if (opened === items.length) allOpened = true;
        layout(true);
        if (allOpened) {
          render();
          resolveAll();
        }
      };
      for (const it of items) {
        ctx.listen(it.btn, 'click', () => openGift(it));
      }
      ctx.listen(document, 'keydown', (e) => {
        if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
        if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) return;
        const next = items.find((it) => !it.open);
        if (!next) return;
        e.preventDefault();
        openGift(next);
      });
      await new Promise((resolve, reject) => {
        if (signal.aborted) { reject(abortError()); return; }
        const onAbort = () => reject(abortError());
        signal.addEventListener('abort', onAbort, { once: true });
        all.then(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        });
      });
      await ctx.sleep(reduced ? 200 : 500);
    } else {
      await ctx.sleep(reduced ? 600 : 1400);
    }

    await ctx.continueButton({ label: () => ctx.t('xsanta.next') });
  },
};
