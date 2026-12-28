/**
 * The colours of a canvas as the colours of a video: BT.709 in the limited range (16 to 235), planar 4:2:0 ('I420').
 * That is what phones, galleries and chat apps expect. A browser that does it by itself may use the full range, and many
 * players then show dark tones as black (encode.js).
 *
 *   toYuv(pixels, width, height, out, blueFirst)
 *     pixels      4 bytes each: RGBA, or BGRA with `blueFirst`. width is a multiple of 4, height of 2
 *     out         width * height * 1.5 bytes: every pixel's light, then a bluish and a reddish value for each four
 *
 * It has a million pixels to do for every picture of the film, so it is written for speed: in whole numbers, four pixels at
 * a time, and with red and blue in one number (0x00bb00rr) for as long as possible.
 */
const [RED, GREEN, BLUE] = [0.2126, 0.7152, 0.0722]; // how much of the light they are
/** Light has 219 steps, and is counted in 1024ths of one: with more, red and blue together would not fit into 16 bits. */
const [LR, LG, LB] = [187, 629, 64];
const LIGHT_FROM = (16 << 10) + 512; // the half is for rounding
/** A tint has 224 steps, and is counted in 65536ths of one, for four pixels together. */
const tint = (share) => Math.round((share * 224 * 16384) / 255);
const [UR, UG, UB] = [-RED, -GREEN, 1 - BLUE].map((share) => tint(share / 2 / (1 - BLUE)));
const [VR, VG, VB] = [1 - RED, -GREEN, -BLUE].map((share) => tint(share / 2 / (1 - RED)));
const TINT_FROM = (128 << 16) + 32768;

/** The light of one pixel. counts: what its first and its third byte count for, in one number and the other way round. */
const light = (pixel, counts) => ((Math.imul(pixel & 0xff00ff, counts) >>> 16) + (pixel >> 8 & 255) * LG + LIGHT_FROM) >> 10;

export function toYuv(pixels, width, height, out, blueFirst = false) {
  const px = new Uint32Array(pixels.buffer, pixels.byteOffset, width * height);
  const lights = new Uint32Array(out.buffer, out.byteOffset, px.length / 4);
  const counts = blueFirst ? LR | LB << 16 : LB | LR << 16;
  const [ua, ub] = blueFirst ? [UB, UR] : [UR, UB]; // for the first and the third byte
  const [va, vb] = blueFirst ? [VB, VR] : [VR, VB];
  let u = px.length;
  let v = u + u / 4;
  for (let row = 0; row < px.length; row += width * 2) {
    for (let i = row; i < row + width; i += 4) {
      const j = i + width; // the row below
      const p = px[i];
      const q = px[i + 1];
      const r = px[i + 2];
      const s = px[i + 3];
      const P = px[j];
      const Q = px[j + 1];
      const R = px[j + 2];
      const S = px[j + 3];
      lights[i >> 2] = light(p, counts) | light(q, counts) << 8 | light(r, counts) << 16 | light(s, counts) << 24;
      lights[j >> 2] = light(P, counts) | light(Q, counts) << 8 | light(R, counts) << 16 | light(S, counts) << 24;
      const left = (p & 0xff00ff) + (q & 0xff00ff) + (P & 0xff00ff) + (Q & 0xff00ff);
      const right = (r & 0xff00ff) + (s & 0xff00ff) + (R & 0xff00ff) + (S & 0xff00ff);
      const leftGreen = (p >> 8 & 255) + (q >> 8 & 255) + (P >> 8 & 255) + (Q >> 8 & 255);
      const rightGreen = (r >> 8 & 255) + (s >> 8 & 255) + (R >> 8 & 255) + (S >> 8 & 255);
      out[u] = (ua * (left & 0xffff) + UG * leftGreen + ub * (left >>> 16) + TINT_FROM) >> 16;
      out[u + 1] = (ua * (right & 0xffff) + UG * rightGreen + ub * (right >>> 16) + TINT_FROM) >> 16;
      out[v] = (va * (left & 0xffff) + VG * leftGreen + vb * (left >>> 16) + TINT_FROM) >> 16;
      out[v + 1] = (va * (right & 0xffff) + VG * rightGreen + vb * (right >>> 16) + TINT_FROM) >> 16;
      u += 2;
      v += 2;
    }
  }
}
