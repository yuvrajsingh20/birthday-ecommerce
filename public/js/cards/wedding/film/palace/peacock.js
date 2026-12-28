/**
 * A peacock that stands and looks to the right, its long train hanging down behind it.
 *
 *   peacock(colour)   the markup, 124 x 188; its feet stand at (92, 128)
 */
import { between } from '../moves.js';
import { darker, lighter, mix, petal, put, r, times } from './svg.js';

const TEAL = '#1d6f7c';
const NAVY = '#123a56';
const GREEN = '#6b8a48';
const BRONZE = '#9a5f2a';
const CREAM = '#f6e6c4';

/** The line the train follows from the back to its end: p = 0..1 gives its place, its direction and its width. */
const CURVE = [[62, 82], [32, 84], [6, 108], [11, 158]];
const at = (p) => [0, 1].map((k) => (1 - p) ** 3 * CURVE[0][k] + 3 * (1 - p) ** 2 * p * CURVE[1][k] + 3 * (1 - p) * p * p * CURVE[2][k] + p ** 3 * CURVE[3][k]);
const turnAt = (p) => { const [a, b] = [at(Math.max(0, p - 0.02)), at(Math.min(1, p + 0.02))]; return Math.atan2(b[0] - a[0], a[1] - b[1]); };
const wideAt = (p) => 7 + 9.5 * Math.sin(Math.PI * 0.62 * p);
const beside = (p, side) => { const [[x, y], a] = [at(p), turnAt(p)]; return [r(x + Math.cos(a) * side), r(y + Math.sin(a) * side)]; };

/** The end of a long feather with its eye. It points up. */
function feather(c, i) {
  const tone = mix(GREEN, i % 3 ? '#a3a04c' : '#3f7560', between(i, 0.15, 0.6, 5));
  const barbs = times(6, (k) => `M0 ${r(-1 - k * 2.1)}l2.8 -2.9M0 ${r(-1 - k * 2.1)}l-2.8 -2.9`);
  return `<path d="${petal(16, 10.4)}" fill="${darker(tone, 0.34)}"/><path d="${petal(15.2, 9.2)}" fill="${tone}"/><path d="${barbs}" stroke="${lighter(tone, 0.4)}" stroke-width=".4" stroke-linecap="round" opacity=".8"/>
    <g transform="translate(0 -10)"><ellipse rx="3" ry="3.6" fill="${lighter(c.gold, 0.3)}"/><ellipse cy=".2" rx="2.4" ry="2.9" fill="${BRONZE}"/><ellipse cy=".4" rx="1.95" ry="2.3" fill="#3aa6a8"/><path d="M0 -1C1.1 -1.3 1.5 -.1 1.2 .9C.9 1.8 .4 2.2 0 2.3C-.4 2.2 -.9 1.8 -1.2 .9C-1.5 -.1 -1.1 -1.3 0 -1Z" fill="${NAVY}"/></g>`;
}

function train(c) {
  const edge = [...Array.from({ length: 13 }, (_, i) => beside(i / 12, -wideAt(i / 12))), ...Array.from({ length: 13 }, (_, i) => beside(1 - i / 12, wideAt(1 - i / 12)))];
  const flow = times(9, (k) => `M${Array.from({ length: 13 }, (_, i) => beside(i / 12, ((k - 4) / 4.4) * wideAt(i / 12)).join(' ')).join('L')}`);
  const rows = times(13, (row) => {
    const p = 1 - row * 0.07;
    const n = 4 + (row % 2);
    return times(n, (i) => {
      const side = ((i / (n - 1)) * 2 - 1) * (wideAt(p) - (row % 2 ? 1 : 3));
      return put(...beside(p - 0.045 * (side / wideAt(p)) ** 2, side), feather(c, row * 5 + i), { turn: (turnAt(p) * 180) / Math.PI + side * 0.9, k: 0.6 + p * 0.42 });
    });
  });
  return `<path d="M${edge.map((point) => point.join(' ')).join('L')}Z" fill="${darker(GREEN, 0.4)}"/><path d="${flow}" fill="none" stroke="#a3a04c" stroke-width=".7"/>${rows}`;
}

const WING = 'M90 66C82 60 68 64 58 74C51 82 47 90 39 97C54 100 75 97 85.6 87C92 80.6 94 71 90 66Z';
const BODY = 'M84.8 13.4C88.6 11.6 92.4 13.4 93.2 16.4L100.6 19L93.4 21C92.4 24 89.8 26.6 88.6 31C87 38 90.6 45 95.6 53C102 63.6 100 80 89 88.6C78 96.6 62 96 54 86C57 76 65.6 69.6 70.6 61.6C76 53 78.8 42 78.4 31C78 24.6 79.2 16 84.8 13.4Z';

export function peacock(c) {
  const scales = times(10, (j) => times(12, (i) => `M${r(48 + i * 4.6 + (j % 2) * 2.3)} ${r(47 + j * 4.4)}q2.3 3.6 4.6 0`));
  const crest = [-46, -28, -10, 8, 26].map((turn) => put(85.4, 14, `<path d="M0 0V-10" stroke="${TEAL}" stroke-width=".7"/><path d="${petal(4.4, 3.4)}" transform="translate(0 -9)" fill="${TEAL}"/><circle cy="-11.4" r=".9" fill="${lighter(c.gold, 0.4)}"/>`, { turn })).join('');
  const bars = times(10, (i) => `<path d="M${r(93 - i * 4.6)} ${r(60 + i * 1.9)}q-1.6 8 -7 ${r(17 + i)}" fill="none" stroke="#6b4a34" stroke-width="1.5"/>`);
  const leg = (x, y, back) => `M${x} ${y}L${x - 1.6} ${y + 14}L${x + 1} 118M${x + 1} 117.6l5 2.2M${x + 1} 117.6l1.4 3M${x + 1} 117.6l${back} 2`;
  return `<defs><linearGradient id="silk" x1="0" x2="1" y1="0" y2=".25"><stop offset="0" stop-color="#4fb0b4"/><stop offset=".42" stop-color="${TEAL}"/><stop offset="1" stop-color="${NAVY}"/></linearGradient><clipPath id="coat"><path d="${BODY}"/></clipPath><clipPath id="fold"><path d="${WING}"/></clipPath></defs>
    <g transform="translate(14 9)">${train(c)}
    <path d="${leg(77, 91, -3.4)}${leg(86, 90, -3.4)}" fill="none" stroke="#8a6a4c" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M71.6 88C72 96 74 100.6 76.6 103C79.6 100 82 96 82 90ZM81.6 88C83 96 84.4 99.6 86.4 101.6C89 98.4 90.6 94 90.6 87Z" fill="${mix(CREAM, BRONZE, 0.4)}"/>
    ${crest}<path d="${BODY}" fill="url(#silk)"/><g clip-path="url(#coat)"><path d="${scales}" fill="none" stroke="#7cc9c6" stroke-width=".5" opacity=".6"/><path d="M79 22C80 40 77 54 69 65" fill="none" stroke="#a8e0d8" stroke-width="2.4" stroke-linecap="round" opacity=".5"/><path d="M99 56C102 74 94 90 78 94" fill="none" stroke="${NAVY}" stroke-width="5" opacity=".4"/></g>
    <path d="M64 86C54 92 44 97 32 103C48 105 66 101 78 93Z" fill="${BRONZE}"/><path d="M60 92C52 97 44 100 37 102.4M69 92.6C60 98 50 101 43 103" stroke="${darker(BRONZE, 0.4)}" stroke-width=".6" fill="none"/><path d="${WING}" fill="${CREAM}"/><g clip-path="url(#fold)">${bars}</g><path d="M90 66C82 60 68 64 58 74C51 82 47 90 39 97" fill="none" stroke="#fff8e6" stroke-width="1"/>
    <path d="M86.4 16C88.4 14.8 91 15.6 91.8 17.2C90 17 88.2 17 86.6 17.8ZM86.6 20.4C88 22 90.4 21.8 91.6 20.6C90.2 19.8 88.2 19.6 86.6 20.4Z" fill="${CREAM}"/><circle cx="89.1" cy="18.7" r="1.25" fill="#1a1210"/><circle cx="88.7" cy="18.3" r=".42" fill="#fff"/><path d="M93.2 16.4L100.6 19L93.4 21C93 19.4 93 17.8 93.2 16.4Z" fill="#a08c76"/><path d="M93.4 19L100.6 19L93.4 21Z" fill="#6d5a4a"/></g>`;
}
