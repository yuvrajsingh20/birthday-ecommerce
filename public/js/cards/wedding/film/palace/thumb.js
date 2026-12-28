/**
 * thumb(colour): the palace through its arch at dusk, small enough for a button in the maker. SVG markup, 72 x 96,
 * without ids: several of them stand on one page.
 */
import { LIGHT, arch, opening, tones } from './facade.js';
import { darker, mix, put } from './svg.js';

export function thumb(c) {
  const p = tones(c);
  const wall = mix(c.deep, c.sky[0], 0.42);
  const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const dome = (x, y, w, h) => put(x, y, `<path d="M-1 ${1 - h}Q-.7 ${-h - 1.6} 0 ${-h - 5}Q.7 ${-h - 1.6} 1 ${1 - h}Z" fill="${c.goldPale}"/><path d="M${-w * 0.42} 0C${-w * 0.66} ${-h * 0.4} ${-w * 0.34} ${-h * 0.76} 0 ${-h}C${w * 0.34} ${-h * 0.76} ${w * 0.66} ${-h * 0.4} ${w * 0.42} 0Z" fill="${p.dome}"/><path d="M0 ${-h}C${w * 0.34} ${-h * 0.76} ${w * 0.66} ${-h * 0.4} ${w * 0.42} 0H${w * 0.08}C${w * 0.3} ${-h * 0.4} ${w * 0.16} ${-h * 0.76} 0 ${-h}Z" fill="${p.domeShade}" opacity=".6"/>`);
  const lit = (x, y, w, h) => put(x, y, `<path d="${opening(w, h, w * 0.5, 5)}" fill="${LIGHT.warm}"/>`);
  const line = `M5 96V33${arch(62, 24, 7, 33, 36)}V96`;
  return `<svg viewBox="0 0 72 96" aria-hidden="true">${rect(0, 0, 72, 96, c.sky[0])}<path d="M0 34Q20 30 36 33T72 31V80H0Z" fill="${c.sky[1]}"/><path d="M0 50Q18 46 40 49T72 47V80H0Z" fill="${c.sky[2]}"/><path d="M0 64Q24 60 44 63T72 61V80H0Z" fill="${c.sky[3]}"/>
    ${[[21, 29, 0.7], [50, 26, 0.8], [57, 38, 0.6], [24, 40, 0.6]].map(([x, y, size]) => `<circle cx="${x}" cy="${y}" r="${size}" fill="#fff8e8"/>`).join('')}
    ${rect(12, 60, 48, 19, p.stone)}${rect(12, 60, 48, 1.6, p.pale)}${[14, 58].map((x) => rect(x - 5, 54, 10, 25, p.light) + rect(x + 2, 54, 3, 25, p.shade) + rect(x - 6, 53, 12, 1.8, p.pale) + dome(x, 53, 10, 9)).join('')}
    ${rect(24.5, 46, 23, 33, p.light)}${rect(44.6, 46, 2.9, 33, p.shade)}${rect(23, 45, 26, 2, p.pale)}${dome(36, 45, 18, 15)}${[30, 36, 42].map((x) => lit(x, 54.6, 3.4, 3.4)).join('')}${[12.5, 56.5].map((x) => lit(x, 66, 3.6, 5)).join('')}${[22, 50].map((x) => lit(x, 77, 4.4, 7)).join('')}
    ${put(36, 79, `<path d="${opening(15, 13, 6.4, 7)}" fill="${c.goldPale}"/><path d="${opening(12.4, 12.4, 5.4, 7)}" fill="${c.main}"/><path d="M0 0V-18" stroke="${c.goldPale}" stroke-width="1"/>`)}
    ${rect(0, 79, 72, 17, darker(c.sky[0], 0.2))}${rect(9, 79, 54, 2, p.pale)}<path d="M29 84H43M16 87.6H30M44 90H58M26 93H46" stroke="${c.sky[3]}" stroke-width="1.3" stroke-linecap="round"/>
    <path fill-rule="evenodd" d="M0 0H72V96H0Z${line}Z" fill="${wall}"/><path d="${line}" fill="none" stroke="${c.goldPale}" stroke-width="1.6"/></svg>`;
}
