/**
 * A line of bows, as our arches and the envelope's flap are cut: bows([[x, y], …], middle) gives the SVG path from the
 * first point to the last one, every bow bulging away from `middle`.
 */
const n = (v) => Number(v.toFixed(2));

export function bows(points, [mx, my], bulge = 0.36) {
  return points.slice(1).map((to, i) => {
    const from = points[i];
    const [dx, dy] = [(from[0] + to[0]) / 2 - mx, (from[1] + to[1]) / 2 - my];
    const far = (Math.hypot(to[0] - from[0], to[1] - from[1]) * bulge) / Math.hypot(dx, dy);
    const out = ([x, y]) => `${n(x + dx * far)} ${n(y + dy * far)}`;
    return `C${out(from)} ${out(to)} ${n(to[0])} ${n(to[1])}`;
  }).join('');
}
