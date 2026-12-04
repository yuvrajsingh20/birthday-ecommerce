/**
 * A die-cut photo cut-out (the party cats in public/img/cats/, or any transparent image): the image
 * with a white die-cut border grown from its own outline, on thin card or vinyl, with a plain back.
 * Characters in the film are always real photo cut-outs like this, never drawn.
 *
 *   const cat = await createCutout(THREE, '/img/cats/cat-2.webp', { height: 0.2, border: 0.035 });
 *   scene.add(cat.object);          // stands on y = 0, centred on x, facing +z
 *   cat.setCurl(0.4)                // lift one corner (a sticker peeling), 0..1
 *   cat.dispose()                   // its own texture, geometry and materials
 *
 * Options: height (world units), border (share of the canvas: the white kiss-cut margin), thickness
 * (back face offset), backColor (the backing), roughness (vinyl 0.35), segments (curl resolution),
 * maxSide (canvas px: 512, smaller on a low tier), corner ('tr' | 'tl' | 'br' | 'bl': which corner the
 * curl lifts), envMap + envMapIntensity (the room's reflections on the vinyl).
 *
 * The border is made by stamping the image's silhouette in white around a circle of offsets, so it
 * follows the outline (ears, hat tip) like a real kiss-cut sticker. No image files are generated.
 * The back is the same silhouette in plain backing (an alpha mask made from the sticker's own alpha:
 * alphaMap reads the green channel, so the colour texture itself would punch holes where the photo is dark).
 */
import { makeCanvas } from '../canvas-tex.js';

const imageCache = new Map();
export function loadImage(url) {
  if (!imageCache.has(url)) {
    imageCache.set(url, new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => { imageCache.delete(url); reject(new Error(`image failed: ${url}`)); };
      img.src = url;
    }));
  }
  return imageCache.get(url);
}

/** Canvas of the image with a white die-cut border of `px` pixels (in output pixels). */
export function stickerCanvas(img, { maxSide = 512, px = 14, color = '#ffffff', shadow = true } = {}) {
  const scale = Math.min(1, (maxSide - px * 2) / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const hgt = Math.round(img.height * scale);
  const W = w + px * 2 + 4;
  const H = hgt + px * 2 + 4;
  // silhouette in white
  const sil = makeCanvas(W, H);
  sil.ctx.drawImage(img, px + 2, px + 2, w, hgt);
  sil.ctx.globalCompositeOperation = 'source-in';
  sil.ctx.fillStyle = color;
  sil.ctx.fillRect(0, 0, W, H);
  const out = makeCanvas(W, H);
  const ctx = out.ctx;
  // grow the border: stamp the silhouette around a circle (two radii fill the gaps)
  for (const r of [px, px * 0.6]) {
    const steps = Math.max(16, Math.round(r * 2.2));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ctx.drawImage(sil.canvas, Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  ctx.drawImage(sil.canvas, 0, 0);
  if (shadow) {
    // a hairline of shade where the photo meets the border, like a printed edge
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 2;
    ctx.drawImage(img, px + 2, px + 2, w, hgt);
    ctx.restore();
  }
  ctx.drawImage(img, px + 2, px + 2, w, hgt);
  return out.canvas;
}

/** The sticker's outline as an opaque mask (white inside, black outside) for an alphaMap. */
function silhouetteCanvas(src, maxSide = 256) {
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const W = Math.max(2, Math.round(src.width * k));
  const H = Math.max(2, Math.round(src.height * k));
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const m = makeCanvas(W, H);
  m.ctx.drawImage(src, 0, 0, W, H);
  m.ctx.globalCompositeOperation = 'source-in';
  m.ctx.fillStyle = '#fff';
  m.ctx.fillRect(0, 0, W, H);
  ctx.drawImage(m.canvas, 0, 0);
  return canvas;
}

const CORNERS = { tr: [1, 1], tl: [-1, 1], br: [1, -1], bl: [-1, -1] };

export async function createCutout(THREE, url, {
  height = 0.2, border = 0.035, thickness = 0.002, backColor = '#f4f1ea', roughness = 0.38, segments = 8,
  maxSide = 512, corner = 'tr', envMap = null, envMapIntensity = 0.3,
} = {}) {
  const img = await loadImage(url);
  const px = Math.max(2, Math.round(maxSide * border));
  const canvas = stickerCanvas(img, { maxSide, px });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const silTex = new THREE.CanvasTexture(silhouetteCanvas(canvas, Math.min(256, maxSide)));
  silTex.colorSpace = THREE.NoColorSpace;
  const aspect = canvas.width / canvas.height;
  const width = height * aspect;

  // front: the sticker; back: plain backing in the same silhouette
  const geo = new THREE.PlaneGeometry(width, height, segments, segments);
  geo.translate(0, height / 2, 0);
  const env = envMap ? { envMap, envMapIntensity } : {};
  const frontMat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness, side: THREE.FrontSide, ...env });
  const backMat = new THREE.MeshStandardMaterial({ color: backColor, alphaMap: silTex, alphaTest: 0.5, roughness: 0.9, side: THREE.BackSide, ...(envMap ? { envMap, envMapIntensity: envMapIntensity * 0.4 } : {}) });
  const front = new THREE.Mesh(geo, frontMat);
  const back = new THREE.Mesh(geo, backMat);
  back.position.z = -thickness;
  const depthMats = [];
  for (const m of [front, back]) {
    m.castShadow = true;
    // the shadow follows the outline, not the rectangle
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    m.customDepthMaterial = d;
    depthMats.push(d);
  }
  const object = new THREE.Group();
  object.add(front, back);

  // curl: bend one corner toward the viewer (+z), vertex positions rewritten from a rest copy
  const [sx, sy] = CORNERS[corner] || CORNERS.tr;
  const rest = geo.attributes.position.array.slice();
  let curl = 0;
  function setCurl(amount) {
    const a = Math.max(0, Math.min(1, Number(amount) || 0));
    if (Math.abs(a - curl) < 1e-4) return; // (it starts flat: curl 0)
    curl = a;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = rest[i * 3];
      const y = rest[i * 3 + 1];
      const u = sx > 0 ? x / width + 0.5 : 0.5 - x / width;
      const v = sy > 0 ? y / height : 1 - y / height;
      const d = Math.max(0, (u + v - 1.25) / 0.75); // 0 away from the corner, 1 at it
      const lift = a * d * d;
      pos.setXYZ(i, x - sx * lift * width * 0.08, y - sy * lift * height * 0.05, lift * height * 0.35);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  let disposed = false;
  return {
    object,
    width,
    height,
    texture: tex,
    setCurl,
    get curl() { return curl; },
    front,
    back,
    dispose() {
      if (disposed) return;
      disposed = true;
      object.removeFromParent();
      geo.dispose();
      frontMat.dispose();
      backMat.dispose();
      for (const d of depthMats) d.dispose();
      tex.dispose();
      silTex.dispose();
    },
  };
}
