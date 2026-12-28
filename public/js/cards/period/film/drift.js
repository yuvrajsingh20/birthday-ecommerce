/**
 * Boxes that drift about in a larger one. They bounce off its sides and off each other, and none ever touches another
 * or gets out: the time of the next bump is calculated, not noticed afterwards.
 *
 *   createDrift({ w, h, gap, items: [{ x, y, w, h, vx, vy }] })
 *     x, y      the middle of an item; vx, vy its speed in px a second
 *     gap       how much room is always left between two of them, and to the sides
 *   returns { items, step(ms) }. An item with held: true stands still, and the others bounce off it
 */
const TINY = 1e-6;
const SLOWEST = 13; // px a second: whatever has lost its speed in a bump gets some back

export function createDrift({ w, h, gap = 6, items }) {
  const size = { w, h };
  const AXES = [['x', 'vx', 'w'], ['y', 'vy', 'h']];
  const speedOf = (item, v) => (item.held ? 0 : item[v]);

  /** When do two of them meet, and on which axis? { t, axis } or null. */
  function meet(a, b) {
    let [enter, leave, axis] = [-Infinity, Infinity, 'x'];
    for (const [p, v, side] of AXES) {
      const reach = (a[side] + b[side]) / 2 + gap;
      const [far, speed] = [b[p] - a[p], speedOf(b, v) - speedOf(a, v)];
      if (Math.abs(speed) < TINY) {
        if (Math.abs(far) >= reach - TINY) return null;
        continue;
      }
      const [t1, t2] = [(-reach - far) / speed, (reach - far) / speed];
      if (Math.min(t1, t2) > enter) { enter = Math.min(t1, t2); axis = p; }
      leave = Math.min(leave, Math.max(t1, t2));
    }
    return enter < leave && enter >= -TINY ? { t: Math.max(0, enter), axis } : null;
  }

  function wall(item) {
    let first = null;
    for (const [p, v, side] of AXES) {
      const [min, max] = [item[side] / 2 + gap, size[side] - item[side] / 2 - gap];
      const t = item[v] > 0 ? (max - item[p]) / item[v] : item[v] < 0 ? (min - item[p]) / item[v] : Infinity;
      if (!first || t < first.t) first = { t: Math.max(0, t), axis: p };
    }
    return first;
  }

  function bump(a, b, axis) {
    const v = `v${axis}`;
    if (!b) a[v] = -a[v];
    else if (a.held) b[v] = -b[v];
    else if (b.held) a[v] = -a[v];
    else [a[v], b[v]] = [b[v], a[v]];
    for (const item of [a, b]) {
      if (!item || item.held) continue;
      const speed = Math.hypot(item.vx, item.vy);
      if (speed >= SLOWEST) continue;
      // Away from the bump, and a little to the side.
      item.vx += (item.vx < 0 ? -1 : 1) * SLOWEST * 0.6;
      item.vy += (item.vy < 0 ? -1 : 1) * SLOWEST * 0.6;
    }
  }

  return {
    items,
    step(ms) {
      let left = ms / 1000;
      for (let n = 0; left > TINY && n < 40; n += 1) {
        let next = { t: left };
        items.forEach((a, i) => {
          if (a.held) return;
          const side = wall(a);
          if (side.t < next.t) next = { ...side, a };
          items.forEach((b, k) => {
            if (k === i || (k < i && !b.held)) return;
            const both = meet(a, b);
            if (both && both.t < next.t) next = { ...both, a, b };
          });
        });
        // A hair before the bump: rounding must never bring them over the line.
        const go = Math.max(0, next.t - TINY);
        for (const item of items) {
          if (item.held) continue;
          item.x += item.vx * go;
          item.y += item.vy * go;
        }
        if (next.a) bump(next.a, next.b, next.axis);
        left -= next.t;
      }
    },
  };
}
