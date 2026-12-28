/**
 * Drawings for the invitation's canvas. A drawing is our own SVG. It is turned into a picture once, as sharp as
 * the canvas needs it, and from then on it is only moved, turned and scaled: that is fast enough for a phone, and
 * the same drawings make the poster and the video.
 *
 *   drawing(w, h, body, { sharp, grain })   body: SVG markup without the <svg> around it, in its own w x h units (1 unit
 *                                    is 1 unit of the 390-wide film). sharp: more pixels, for one that is shown larger
 *                                    than it is, or fewer, for one that is soft. grain: { w, h, body, alpha }, a texture
 *                                    all over the drawing. Noise from a filter takes a phone long for every pixel, so
 *                                    this small tile is made once and repeated
 *   develop({ name: drawing }, density)   a promise for { put, has, size, drop }. density: pixels per unit of the canvas
 *     put(ctx, name, x, y, { w, turn, alpha, ax, ay, flip })
 *       (x, y) is where the point (ax, ay) of the drawing goes, 0..1 of its width and height: its middle if nothing is
 *       said. w: how wide it is shown. turn: radians, around that point. flip: mirrored
 *     Small drawings share one picture: a browser takes its time for every SVG it opens.
 *     drop()   gives their memory back at once, and put() does nothing any more. An iPhone allows a page only so much
 *              for all of its canvases, and clears up late by itself
 *
 * No text and no fonts in a drawing (an SVG picture can't load them): text.js writes on the canvas. Drawings that are
 * joined have to overlap: the first and the last row of their pixels can be half covered.
 */
const LONGEST = 4096; // px: what every phone can hold

export const drawing = (w, h, body, { sharp = 1, grain = null } = {}) => ({ w, h, body, sharp, grain });

/** A drawing as an SVG of its own. */
export const markup = ({ w, h, body }, wide = w, high = h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

async function raster(d, wide, high) {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup(d, wide, high))}`;
  await img.decode();
  // Drawn once into a canvas: otherwise Safari works the SVG out again in every frame.
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = high;
  canvas.getContext('2d').drawImage(img, 0, 0, wide, high);
  return canvas;
}

async function picture({ d, scale, wide, high }, density) {
  const canvas = await raster(d, wide, high);
  if (!d.grain) return canvas;
  const fine = Math.min(scale, density);
  const tile = await raster(d.grain, Math.ceil(d.grain.w * fine), Math.ceil(d.grain.h * fine));
  const ctx = canvas.getContext('2d');
  ctx.globalCompositeOperation = 'source-atop'; // only where there is something
  ctx.globalAlpha = d.grain.alpha;
  ctx.scale(scale / fine, scale / fine);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  tile.width = 0;
  return canvas;
}

/** Drawings with fewer pixels than this lie next to each other in one picture, with a gap of so many between them. */
const [SMALL, GAP] = [1e5, 2];

/** Lays them in rows, the highest first, and gives each its x and y. Returns the picture they are in. */
function sheetOf(small) {
  const wide = Math.max(Math.ceil(Math.sqrt(small.reduce((sum, one) => sum + (one.wide + GAP) * (one.high + GAP), 0)) * 1.1), ...small.map((one) => one.wide));
  let [x, y, row] = [0, 0, 0];
  for (const one of small.sort((a, b) => b.high - a.high)) {
    if (x + one.wide > wide) [x, y, row] = [0, y + row + GAP, 0];
    Object.assign(one, { x, y });
    x += one.wide + GAP;
    row = Math.max(row, one.high);
  }
  // Every drawing has its own names for its gradients and shapes: here they get a number in front.
  const body = small.map(({ d, x: left, y: top, wide: w, high: h }, i) => `<svg x="${left}" y="${top}" width="${w}" height="${h}" viewBox="0 0 ${d.w} ${d.h}" overflow="hidden">${d.body.replace(/( id="|url\(#|href="#)/g, `$1d${i}-`)}</svg>`).join('');
  return { w: wide, h: y + row, body };
}

export async function develop(drawings, density) {
  const made = {};
  const missing = [];
  const all = Object.entries(drawings).map(([name, d]) => {
    const scale = Math.min(density * d.sharp, LONGEST / Math.max(d.w, d.h));
    return { name, d, scale, x: 0, y: 0, wide: Math.ceil(d.w * scale), high: Math.ceil(d.h * scale) };
  });
  const keep = ({ name, d, x, y, wide, high }, pixels) => { made[name] = { w: d.w, h: d.h, x, y, wide, high, pixels }; };
  const alone = async (one) => {
    try { keep(one, await picture(one, density)); } catch (err) { missing.push([one.name, err]); }
  };
  const small = all.filter(({ d, wide, high }) => !d.grain && wide * high < SMALL);
  const together = async () => {
    const sheet = sheetOf(small);
    try {
      const pixels = await raster(sheet, sheet.w, sheet.h);
      for (const one of small) keep(one, pixels);
    } catch { // one of them spoils it for all
      await Promise.all(small.map((one) => alone({ ...one, x: 0, y: 0 })));
    }
  };
  const share = small.length > 1;
  await Promise.all([...(share ? [together()] : []), ...all.filter((one) => !share || !small.includes(one)).map(alone)]);
  // The film goes on without them. When the page is left meanwhile, Safari gives up all that are left.
  if (missing.length) console.error(`Drawings that could not be made: ${missing.map(([name]) => name).join(', ')}.`, missing[0][1]);
  return {
    has: (name) => Boolean(made[name]),
    size: (name) => (made[name] ? { w: made[name].w, h: made[name].h } : { w: 0, h: 0 }),
    put(ctx, name, x, y, { w = 0, turn = 0, alpha = 1, ax = 0.5, ay = 0.5, flip = false } = {}) {
      const d = made[name];
      if (!d || !d.pixels.width || alpha <= 0) return;
      const k = w ? w / d.w : 1;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, alpha);
      ctx.translate(x, y);
      if (turn) ctx.rotate(turn);
      ctx.scale(flip ? -k : k, k);
      ctx.drawImage(d.pixels, d.x, d.y, d.wide, d.high, -d.w * ax, -d.h * ay, d.w, d.h);
      ctx.restore();
    },
    drop() { for (const d of Object.values(made)) d.pixels.width = 0; },
  };
}

/** The couple's photo, or null: without one, and if it can't be loaded, the film shows their letters. */
export async function loadPhoto(photo) {
  if (!photo) return null;
  const img = new Image();
  img.src = photo.url;
  try { await img.decode(); } catch { return null; }
  return img;
}

/** Fills the box with the photo, cut to its shape. A portrait is cut at the bottom rather than at the faces. */
export function putPhoto(ctx, img, x, y, w, h) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [sw, sh] = [w / scale, h / scale];
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * 0.3, sw, sh, x, y, w, h);
}
