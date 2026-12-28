/**
 * The poster: garlands and small bells from above, below them the couple's text on handmade paper, and at the foot a
 * pale palace beyond a lotus pond, with a peacock on either bank.
 *
 *   posterDrawings(colour)
 *   drawPoster(ctx, env)      everything but the text
 *   POSTER_BOX                { x, y, w, h }: the text. The names' script reaches a little beyond it, and still clear of the flowers
 */
import { drawing } from '../art.js';
import { between, chance } from '../moves.js';
import { facade, tones } from './facade.js';
import { peacock } from './peacock.js';
import { blooms, darker, leaf, lighter, lobes, mix, petal, put, r, ring, rope, sag, soft, times, use } from './svg.js';

export const POSTER_BOX = Object.freeze({ x: 53, y: 65, w: 284, h: 470 });
const GREEN = '#5f7f45';
const [TOP, FOOT] = [226, 190];
const IN = 13; // the gold line is so far inside the sheet

/* ---------------------------------------------------------------- above */
const bell = (c) => `<path d="M0 -3.4V1" stroke="${c.goldDeep}" stroke-width="1"/><circle cy="1.4" r="1.9" fill="none" stroke="${c.goldDeep}" stroke-width="1"/><circle cy="19.4" r="2" fill="${c.goldDeep}"/><path d="M0 2.6C4.4 2.6 5.2 6.4 5.6 10C6 13 7.2 14.8 8.2 16.4H-8.2C-7.2 14.8 -6 13 -5.6 10C-5.2 6.4 -4.4 2.6 0 2.6Z" fill="url(#brass)"/><path d="M-8.8 16H8.8L8.2 18.4H-8.2Z" fill="${c.gold}"/><path d="M-8.8 16H8.8" stroke="${c.goldPale}" stroke-width=".7"/><path d="M-5.2 11.4H5.4M-4.6 8.8H4.7" stroke="${c.goldDeep}" stroke-width=".5" opacity=".7"/><path d="M-3.4 5C-4.2 7 -4.2 10 -5.4 13.6" fill="none" stroke="#fffaf0" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>`;

function above(c) {
  const mango = (x, y, turn, i) => put(x, y, `<path d="${leaf(19, 8)}" fill="${i % 2 ? GREEN : darker(GREEN, 0.2)}"/><path d="M0 -1V-16" stroke="${lighter(GREEN, 0.42)}" stroke-width=".5"/>`, { turn: 180 + turn });
  /** A string of flowers that hangs straight down and ends in leaves and a bell. */
  const strand = (x, long, of, salt) => `${rope(sag(x, -4, x, long, 0), { of, size: 5.2, step: 8.2, leaf: 4, salt })}${[-30, 30].map((turn) => put(x, long + 3, `<path d="${leaf(11, 5)}" fill="${GREEN}"/>`, { turn: 180 + turn })).join('')}${put(x, long + 9, bell(c))}`;
  const main = sag(34, -6, 195, 4, 21);
  const thin = sag(40, -4, 195, 10, 27);
  const half = `${times(13, (i) => { const p = 0.1 + i * 0.066; const [x, y] = thin(p); return mango(x, y - 2, (0.5 - p) * -26 + between(i, -6, 6, 3), i); })}${rope(thin, { of: ['j'], size: 7, step: 5.6, salt: 5 })}${rope(main, { of: ['m0', 'm0', 'm1', 'm0', 'm0', 'r0'], size: 6.6, step: 8.6, leaf: 3, salt: 9 })}
    ${strand(15, 182, ['m0', 'm0', 'm0', 'm1'], 13)}${strand(30, 122, ['m1', 'm0', 'm0'], 17)}${strand(45, 48, ['m0', 'm1'], 21)}`;
  const knot = put(195, 4, `${ring(9, (i) => `<path d="${leaf(21, 8)}" fill="${i % 2 ? GREEN : darker(GREEN, 0.2)}"/><path d="M0 -4V-18" stroke="${lighter(GREEN, 0.42)}" stroke-width=".5"/>`, 20)}${put(0, 19, bell(c), { k: 1.2 })}${ring(7, (i) => `<g transform="translate(0 -8.6)"><use href="#m${i % 2}"/></g>`, 0)}${use('r0', 0, 0, { k: 1.25 })}`);
  const body = `${half}<g transform="translate(390 0) scale(-1 1)">${half}</g>${knot}`;
  return drawing(390, TOP, `<defs>${blooms(c)}${soft('s', 1.8)}<linearGradient id="brass" x1="0" x2="1"><stop offset="0" stop-color="${c.goldPale}"/><stop offset=".45" stop-color="${c.gold}"/><stop offset="1" stop-color="${c.goldDeep}"/></linearGradient><filter id="dark"><feColorMatrix values="0 0 0 0 .24  0 0 0 0 .12  0 0 0 0 .06  0 0 0 1 0"/></filter></defs><g transform="translate(2.4 3.4)" opacity=".22" filter="url(#s)"><g filter="url(#dark)">${body}</g></g>${body}`);
}

/* ---------------------------------------------------------------- below */
/** The palace by day and far away: its evening tones, most of them washed out to the paper. */
function washed(c) {
  const less = { inlay: 0.2, gold: 0.1, goldPale: 0.1, goldDeep: 0.15 };
  return { ...Object.fromEntries(Object.entries(tones(c)).map(([name, tone]) => [name, mix(tone, c.paper, name in less ? less[name] : 0.42)])), dark: mix('#a8703f', c.paper, 0.2) };
}
const cypress = (x, y, h, tone) => put(x, y, `<path d="M-.8 0V-6H.8V0Z" fill="#8a6a4c"/><path d="M0 -3C${r(h * 0.17)} ${r(-h * 0.14)} ${r(h * 0.13)} ${r(-h * 0.6)} 0 ${-h}C${r(-h * 0.13)} ${r(-h * 0.6)} ${r(-h * 0.17)} ${r(-h * 0.14)} 0 -3Z" fill="${tone}"/><path d="M0 -3C${r(h * 0.17)} ${r(-h * 0.14)} ${r(h * 0.13)} ${r(-h * 0.6)} 0 ${-h}Z" fill="${darker(tone, 0.16)}"/><path d="${times(6, (i) => `M${r(-h * 0.05)} ${r(-h * (0.16 + i * 0.1))}q${r(h * 0.03)} ${r(-h * 0.03)} ${r(h * 0.02)} ${r(-h * 0.08)}`)}" stroke="${lighter(tone, 0.4)}" stroke-width=".6" fill="none"/>`);
/** A round tree: a trunk, and a crown in three tones. */
const mangoTree = (x, y, size, tone, salt) => put(x, y, `<path d="M-1.4 0C-1 -6 -1.4 -10 -4 -14M1.4 0C1 -7 2 -10 4.4 -13" stroke="${mix('#8a6a4c', tone, 0.3)}" stroke-width="2" fill="none"/>${[[0, -21, 13], [-10, -15, 9], [10, -15, 9.4], [-5, -26, 8], [6, -25, 8]].map(([a, b, radius], i) => `<path d="${lobes(9, radius, radius * 0.12, i * 17)}" transform="translate(${a} ${b})" fill="${i > 2 ? lighter(tone, 0.2) : tone}"/>`).join('')}${times(9, (i) => `<circle cx="${r(between(i, -13, 13, salt))}" cy="${r(between(i, -28, -12, salt + 1))}" r="1.3" fill="${i % 3 ? lighter(tone, 0.34) : '#e2a23c'}"/>`)}`, { k: size });

/** A lotus from the side: petals behind, petals in front, their tips in the strong flower colour. */
function lotus(size) {
  const shape = 'M0 0C6.4 -5 6 -14 0 -21C-6 -14 -6.4 -5 0 0Z';
  const row = (turns, k, id, y) => turns.map((turn) => put(turn * 0.03, y, `<path d="${shape}" fill="url(#${id})" stroke="url(#rim)" stroke-width=".5"/><path d="M0 -2V-15" stroke="url(#rim)" stroke-width=".35" opacity=".7"/>`, { turn, k })).join('');
  return `<g transform="scale(${size})">${row([-70, 70, -48, 48, -24, 24, 0], 1, 'far', 0)}${row([-86, 86, -58, 58, -30, 30, 0], 0.8, 'near', 2)}</g>`;
}
const lotusBud = (size) => `<g transform="scale(${size})">${[-16, 16, 0].map((turn) => put(0, 0, '<path d="M0 0C5.6 -5 5 -14 0 -20C-5 -14 -5.6 -5 0 0Z" fill="url(#near)" stroke="url(#rim)" stroke-width=".5"/>', { turn })).join('')}<path d="M-4 .6C-3 -4 -1 -5 0 -8C1 -5 3 -4 4 .6Z" fill="${GREEN}"/></g>`;
const pad = (x, y, w, tone) => put(x, y, `<ellipse rx="${w}" ry="${r(w * 0.3)}" fill="${darker(tone, 0.26)}" transform="translate(.4 1.2)"/><path d="M0 0L${r(w * 0.34)} ${r(w * 0.284)}A${w} ${r(w * 0.3)} 0 1 1 ${r(w * 0.62)} ${r(w * 0.236)}Z" fill="${tone}"/><path d="${times(7, (i) => { const a = 2.6 + i * 0.76; return `M0 0L${r(Math.cos(a) * w * 0.8)} ${r(Math.sin(a) * w * 0.23)}`; })}" stroke="${lighter(tone, 0.36)}" stroke-width=".5"/>`);

/** A flowering plant as the painters of the courts put it into their borders. */
function plant(c, x, y, k, colour, salt) {
  const stems = [[-9, 30], [2, 40], [11, 27]];
  return put(x, y, stems.map(([lean, h], n) => {
    const at = (p) => [lean * p * p, -h * p];
    const blades = times(4, (i) => { const [a, b] = at(0.2 + i * 0.17); return put(a, b, `<path d="${leaf(11 - i, 4.4)}" fill="${(i + n) % 2 ? GREEN : darker(GREEN, 0.18)}"/>`, { turn: (i % 2 ? 1 : -1) * between(i, 48, 70, salt + n) + lean }); });
    const flower = `${ring(6, () => `<path d="${petal(6.6, 5)}" fill="${darker(colour, 0.12)}"/><path d="${petal(5.6, 3.6)}" fill="${lighter(colour, 0.24)}"/>`, n * 20)}<circle r="1.7" fill="${c.goldPale}"/>`;
    return `<path d="M0 0Q0 ${r(-h * 0.5)} ${lean} ${-h}" stroke="${darker(GREEN, 0.2)}" stroke-width="1" fill="none"/>${blades}${put(lean, -h, flower)}`;
  }).join(''), { k });
}

const [BANK, POND, END] = [139, 146, 173];
/** How high the left bank is at x. */
const rise = (x) => 172 - 36 * Math.sin(Math.PI * Math.min(1, (x + 58) / 186)) ** 0.8;

/** A bank in flower: grass along its edge, small flowers all over it, as the painters of the courts put them. */
function shore(c) {
  const edge = Array.from({ length: 30 }, (_, i) => 17 + (i * 110) / 29);
  const blades = (from, to, n, salt, tone) => `<path d="${times(n, (i) => { const x = between(i, 19, 122, salt); const y = rise(x) + between(i, from, to, salt + 1); if (y > END - 1) return ''; const h = between(i, 4.6, 8, salt + 2); return `M${r(x)} ${r(y)}q-.4 ${r(-h * 0.6)} -2.4 ${r(-h * 0.9)}M${r(x)} ${r(y)}q.3 ${r(-h * 0.6)} -.2 ${r(-h * 1.1)}M${r(x)} ${r(y)}q.8 ${r(-h * 0.6)} 2.6 ${r(-h * 0.8)}`; })}" fill="none" stroke="${tone}" stroke-width=".9" stroke-linecap="round"/>`;
  const bloom = (i) => {
    const x = between(i, 20, 118, 61);
    const y = rise(x) + 5 + between(i, 0, 1, 62) * (END - rise(x) - 9);
    if (y > END - 4) return '';
    const colour = [c.flowers[0], '#fffaf0', c.flowers[1], c.flowers[2]][i % 4];
    return put(x, y, `<path d="M0 0L-.6 4.4" stroke="${lighter(GREEN, 0.3)}" stroke-width=".6"/>${ring(5, () => `<path d="${petal(2.7, 2.3)}" fill="${colour}"/>`, i * 23)}<circle r=".8" fill="${i % 4 === 2 ? c.main : '#f0b93f'}"/>`);
  };
  return `<path d="M17 ${END}L${edge.map((x) => `${r(x)} ${r(rise(x))}`).join('L')}L127 ${END}Z" fill="url(#turf)"/>${blades(-0.5, 1.5, 46, 51, mix(GREEN, '#c9b45c', 0.3))}${blades(6, 34, 60, 55, lighter(GREEN, 0.2))}${times(46, bloom)}`;
}

function below(c) {
  const p = washed(c);
  const far = mix(GREEN, c.paper, 0.58);
  const mid = mix(GREEN, c.paper, 0.26);
  const waves = (n, salt) => times(n, (i) => { const y = POND + 5 + chance(i, salt) * 21; const w = between(i, 9, 26, salt + 1); const x = between(i, 112, 278 - w, salt + 2); return `M${r(x)} ${r(y)}q${r(w / 4)} -1.5 ${r(w / 2)} 0t${r(w / 2)} 0`; });
  const grove = [[34, 1.15, 1], [62, 1.35, 5], [92, 1.05, 9], [116, 0.8, 13]].map(([x, k, salt]) => mangoTree(x, BANK, k, far, salt)).join('');
  const side = `${grove}${cypress(109, BANK, 50, mid)}${cypress(122, BANK, 37, mid)}`;
  const bird = `${plant(c, 106, 158, 0.96, c.flowers[0], 41)}${put(2, 50, peacock(c), { k: 0.74 })}`;
  const mirror = (body) => `${body}<g transform="translate(390 0) scale(-1 1)">${body}</g>`;
  const steps = times(4, (i) => `<path d="M${-13 - i * 3} ${i * 2.6}H${13 + i * 3}v2.6H${-13 - i * 3}Z" fill="${i % 2 ? p.light : p.pale}"/><path d="M${-13 - i * 3} ${r(i * 2.6 + 2.6)}H${13 + i * 3}" stroke="${p.shade}" stroke-width=".4"/>`);
  const palace = `<g id="palace">${facade(p)}<rect x="-20" y="-88" width="40" height="88" fill="${mix(c.main, c.paper, 0.2)}"/><path d="M0 -88V0" stroke="${c.goldPale}" stroke-width="1.4"/></g>`;
  const tip = (tone, k) => mix(tone, c.flowers[0], k);
  return drawing(390, FOOT, `<defs>${soft('wet', 3)}<clipPath id="pond"><rect x="17" y="${POND}" width="356" height="${END - POND}"/></clipPath><linearGradient id="turf" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${mix(GREEN, '#a9ab58', 0.4)}"/><stop offset="1" stop-color="${darker(GREEN, 0.22)}"/></linearGradient><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${c.soft}" stop-opacity="0"/><stop offset="1" stop-color="${c.soft}" stop-opacity=".62"/></linearGradient><linearGradient id="far" x1="0" x2="0" y1="1" y2="0"><stop offset="0" stop-color="#fffaf2"/><stop offset="1" stop-color="${tip('#fffaf2', 0.62)}"/></linearGradient><linearGradient id="near" x1="0" x2="0" y1="1" y2="0"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="${tip('#fffdf8', 0.4)}"/></linearGradient><linearGradient id="rim"><stop stop-color="${tip('#fffdf8', 0.8)}"/></linearGradient></defs>
    <rect x="17" y="24" width="356" height="${BANK - 24}" fill="url(#wash)"/>${mirror(side)}${put(195, BANK, palace, { k: 0.31 })}
    <g clip-path="url(#pond)"><rect x="17" y="${POND}" width="356" height="${END - POND}" fill="${mix('#9cc6c2', c.paper, 0.42)}"/><g transform="translate(195 ${POND}) scale(.31 -.2)" filter="url(#wet)" opacity=".5"><use href="#palace"/></g><path d="${waves(15, 3)}" fill="none" stroke="#fffdf4" stroke-width=".9" stroke-linecap="round" opacity=".9"/><path d="${waves(9, 13)}" fill="none" stroke="${c.gold}" stroke-width=".6" stroke-linecap="round" opacity=".7"/></g>
    <path d="M17 ${BANK}H373V${POND + 1}H17Z" fill="${p.pale}"/><path d="M17 ${BANK}H373M17 ${POND + 1}H373" stroke="${p.shade}" stroke-width=".7"/><path d="${times(50, (i) => `M${r(20 + i * 7.14)} ${BANK + 4}l1.7 -1.8l1.7 1.8l-1.7 1.8z`)}" fill="${p.inlay}"/>${put(195, BANK, steps)}
    ${pad(144, 162, 12, mix(GREEN, '#c9b45c', 0.3))}${pad(249, 160, 11, GREEN)}${mirror(shore(c))}${mirror(bird)}
    ${pad(166, 172, 19, GREEN)}${pad(224, 172, 20, mix(GREEN, '#c9b45c', 0.24))}${put(148, 173, lotusBud(0.86), { turn: -12 })}${put(243, 173, lotusBud(0.74), { turn: 14 })}${pad(195, 178, 26, darker(GREEN, 0.1))}${put(195, 175, lotus(1.16))}`);
}

export const posterDrawings = (c) => ({ posterTop: above(c), posterFoot: below(c) });

/* ---------------------------------------------------------------- the sheet */
/** A fine gold line around it, its corners cut out in quarter circles. */
function border(ctx, high, inset, notch, width) {
  const [x0, y0, x1, y1] = [inset, inset, 390 - inset, high - inset];
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x0, y0, notch, Math.PI / 2, 0, true);
  ctx.arc(x1, y0, notch, Math.PI, Math.PI / 2, true);
  ctx.arc(x1, y1, notch, -Math.PI / 2, Math.PI, true);
  ctx.arc(x0, y1, notch, 0, -Math.PI / 2, true);
  ctx.closePath();
  ctx.stroke();
}
/** Petals that have come to rest where there is no text: [x, y, turn, size]. */
const PETALS = [[31, 238, 0.4, 9], [356, 262, 2.2, 10], [27, 338, 3.6, 8], [364, 372, 5, 8.5], [34, 452, 1.4, 9.5], [354, 474, 4.1, 8.5], [22, 520, 2.8, 8]];

export function drawPoster(ctx, env) {
  const { art, high, colour: c } = env;
  art.put(ctx, 'paper', 0, 0, { ax: 0, ay: 0 });
  ctx.strokeStyle = c.gold;
  border(ctx, high, IN, 13, 1.4);
  border(ctx, high, IN + 4, 12, 0.6);
  PETALS.forEach(([x, y, turn, w], i) => art.put(ctx, `petal${i % 3}`, x, y, { turn, w }));
  art.put(ctx, 'posterFoot', 0, high, { ax: 0, ay: 1 });
  art.put(ctx, 'posterTop', 0, 0, { ax: 0, ay: 0 });
}
