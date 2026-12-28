/** The poster as a picture for WhatsApp: a JPEG, 1080 x 1920, under 1.5 MB. gift: film/gift.js toGift(). */
import { createMovie, VIDEO_HIGH } from '../film/movie.js';

const [WIDE, HIGH] = [1080, 1920];
const MOST_BYTES = 1.5e6;
/** The first of these that gives a file small enough is taken. The best one usually makes 600 to 900 KB. */
const QUALITIES = [0.98, 0.93, 0.86, 0.76];

const toJpeg = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The poster could not be made.'))), 'image/jpeg', quality);
});

export async function makePoster(gift) {
  const density = WIDE / 390;
  const movie = await createMovie({ gift, high: VIDEO_HIGH, density, as: 'poster', still: true });
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDE, HIGH];
  const ctx = canvas.getContext('2d');
  ctx.setTransform(density, 0, 0, density, 0, 0);
  movie.poster(ctx);
  let file = null;
  for (const quality of QUALITIES) {
    file = await toJpeg(canvas, quality);
    if (file.size <= MOST_BYTES) break;
  }
  canvas.width = 0; // an iPhone keeps the memory of a canvas for a while otherwise
  movie.free();
  return file;
}
