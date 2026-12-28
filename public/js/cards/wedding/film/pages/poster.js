/** The poster's words: everything on one sheet, to be read on a phone in a chat. */
import { row } from './column.js';
import { replyPiece } from './day.js';
import { TITLES, dateRow, divider, dress, namesRows } from './parts.js';
import { TYPE, text } from './type.js';

const LINES = Object.freeze({ families: 'With both their families', invite: 'would love to have you at their wedding' });

/** Name on the left, day on the right of a fine line. The names have all the room that the days leave. */
function list(events, { ink, box, gift }, k) {
  const [space, size] = [11 * k, 17 * k];
  const days = events.map(({ day }) => text(day ? `${day.day} ${day.month}${gift.day && day.year !== gift.day.year ? ` ${day.year}` : ''}` : '', { size, colour: ink.text, align: 'left' }));
  const right = Math.max(0, ...days.map((day) => (day ? day.w : 0)));
  const names = events.map(({ name }) => text(name, { size, colour: ink.title, max: box.w - right - 2 * space, lines: 2, leading: 1.02, align: 'right' }));
  const left = Math.max(...names.map((name) => name.w));
  const between = (names.some((name) => name.h > size) ? 13 : 9.5) * k;
  const h = names.reduce((sum, name) => sum + name.h, between * (names.length - 1));
  return {
    w: left + 2 * space + right,
    h,
    pad: size,
    print(ctx, x, y) {
      const axis = x + left + space;
      let top = y;
      names.forEach((name, i) => {
        name.print(ctx, axis - space - name.w, top);
        if (days[i]) days[i].print(ctx, axis + space, top + (name.h - days[i].h) / 2);
        top += name.h + between;
      });
      if (!right) return;
      const scale = ctx.getTransform().a;
      ctx.fillStyle = ink.rule;
      ctx.fillRect(axis, y - 1, Math.max(1, Math.round(0.8 * scale)) / scale, h + 2);
    },
  };
}

export function posterRows(env) {
  const { gift, ink, box } = env;
  const max = box.w;
  return (k) => [
    row(text(LINES.families.toUpperCase(), { face: TYPE.caps, size: 12.6 * k, track: 2.2 * k, colour: ink.accent, max, lines: 1 }), 0),
    ...namesRows(gift.names, env, 17, k),
    row(text(LINES.invite, { face: TYPE.italic, size: 19 * k, colour: ink.text, max, lines: 2, leading: 1.1 }), 15 * k),
    row(text(gift.day ? gift.day.weekday : '', { face: TYPE.italic, size: 23 * k, colour: ink.text }), 25 * k),
    gift.day && dateRow(gift.day, 15 * k, { ...env, size: 78 * k }),
    row(text(gift.time, { size: 23 * k, colour: ink.text }), 18 * k),
    row(text(gift.venue, { size: 25 * k, colour: ink.title, max, lines: 2, leading: 1.06 }), 24 * k),
    row(text(gift.address, { size: 16.5 * k, colour: ink.soft, max: max * 0.96, lines: 3, leading: 1.16 }), 11 * k),
    row(dress(gift.dress, env, { size: 17 * k, max, colour: ink.text }), 14 * k),
    gift.events.length ? divider(env, 18 * k) : null,
    gift.events.length ? row(text(TITLES.events.toUpperCase(), { face: TYPE.caps, size: 11.6 * k, track: 2.2 * k, colour: ink.accent }), 14 * k) : null,
    gift.events.length ? row(list(gift.events, env, k), 14 * k) : null,
    row(replyPiece(gift, { size: 17.5 * k, colour: ink.text, max, leading: 1.16 }), 22 * k),
  ];
}

export const readPosterLines = (gift) => [LINES.families, gift.names.join(' & '), LINES.invite];
