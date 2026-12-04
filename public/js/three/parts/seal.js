/**
 * A wax / lac seal pressed with the sender's initial.
 *
 *   const seal = await createSeal(THREE, { initial: initialOf('राहुल'), radius: 0.02, color: '#8E1A14' });
 *   scene.add(seal.object);   // lies flat on y = 0 (top face up), centred
 *   await seal.crack();        // splits along a jagged line; halves tip apart (call seal.update(dt))
 *
 * The outline is an irregular poured blob, the edge is rounded (bevel), the stamp face has a raised
 * ring and the initial pressed in (bump map from canvas text, so Devanagari is shaped properly).
 */
import { makeCanvas } from '../canvas-tex.js';
import { ensureFont } from '../text.js';
import { makeRandom } from '../random.js';

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** The first written letter of a name: a whole grapheme, extended past a virama (क्ष, श्र), Latin upper-cased. */
export function initialOf(name) {
  const s = String(name || '').trim();
  if (!s) return '';
  const parts = segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : Array.from(s);
  let first = parts[0] || '';
  let i = 1;
  while (first.endsWith('्') && parts[i]) { first += parts[i]; i++; }
  return first.toLocaleUpperCase();
}

const FONT = '"Eczar", "Tiro Devanagari Hindi", "Mukta", Georgia, serif';

async function stampCanvas(initial, size = 256) {
  await ensureFont(`800 ${size * 0.5}px ${FONT}`, initial || 'A');
  const { canvas, ctx } = makeCanvas(size);
  // mid grey = surface; darker = pressed in; lighter = raised
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, size * 0.05, c, c, size * 0.5);
  grad.addColorStop(0, '#7a7a7a');
  grad.addColorStop(0.6, '#666666'); // the stamp's face sits a little lower than the poured rim
  grad.addColorStop(0.7, '#b0b0b0');  // raised ring the stamp left at its edge
  grad.addColorStop(0.78, '#868686');
  grad.addColorStop(1, '#808080');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(c, c, size * 0.5, 0, Math.PI * 2); ctx.fill();
  // beaded border inside the ring
  ctx.fillStyle = '#5c5c5c';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(c + Math.cos(a) * size * 0.3, c + Math.sin(a) * size * 0.3, size * 0.012, 0, Math.PI * 2); ctx.fill();
  }
  if (initial) {
    ctx.save();
    ctx.translate(c, c); // the top cap's UVs are its shape x/y, so the canvas maps upright
    ctx.font = `800 ${size * (initial.length > 1 ? 0.3 : 0.36)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.filter = 'blur(0.8px)';
    ctx.fillStyle = '#262626';
    ctx.fillText(initial, 0, size * 0.02);
    ctx.restore();
  }
  return canvas;
}

function blobOutline(THREE, r, rand, n = 64) {
  const pts = [];
  const k1 = rand.range(0, 6.28);
  const k2 = rand.range(0, 6.28);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + 0.07 * Math.sin(a * 3 + k1) + 0.04 * Math.sin(a * 7 + k2) + rand.range(-0.015, 0.015));
    pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  return pts;
}

/**
 * Split the blob (points in counter-clockwise order from angle 0) into two shapes along a jagged
 * crack from its top point (angle 90°) to its bottom point (270°).
 */
function splitShapes(THREE, outline, rand) {
  const n = outline.length;
  const iTop = Math.round(n / 4);
  const iBot = Math.round((3 * n) / 4);
  const top = outline[iTop];
  const bot = outline[iBot];
  const inner = [];
  const steps = 6;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const y = top.y + (bot.y - top.y) * t;
    inner.push(new THREE.Vector2((i % 2 ? 1 : -1) * Math.abs(top.y) * rand.range(0.05, 0.14), y));
  }
  const left = [...outline.slice(iTop, iBot + 1), ...inner.slice().reverse()];
  const right = [...outline.slice(iBot), ...outline.slice(0, iTop + 1), ...inner];
  return [new THREE.Shape(left), new THREE.Shape(right)];
}

export async function createSeal(THREE, { initial = '', radius = 0.02, color = '#8E1A14', seed = 1 } = {}) {
  const rand = makeRandom(seed * 3571);
  const thick = radius * 0.16;
  const bevel = radius * 0.09;
  const outline = blobOutline(THREE, radius, rand);
  const bump = new THREE.CanvasTexture(await stampCanvas(initial));
  // ExtrudeGeometry's cap UVs are the shape's own x/y: map [-r*1.2, r*1.2] onto the texture
  const span = radius * 2.4;
  bump.repeat.set(1 / span, 1 / span);
  bump.offset.set(0.5, 0.5);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0, bumpMap: bump, bumpScale: 9 });
  const opts = { depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 24 };

  const object = new THREE.Group();
  const whole = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(outline), opts), mat);
  // extrusion runs along +z: lay it flat with the stamp face up
  whole.rotation.x = -Math.PI / 2;
  whole.position.y = bevel;
  whole.castShadow = true;
  whole.receiveShadow = true;
  object.add(whole);

  let halves = null;
  const anim = { t: -1 };
  function buildHalves() {
    const [l, r] = splitShapes(THREE, outline, rand);
    halves = [l, r].map((shape, i) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, opts), mat);
      m.rotation.x = -Math.PI / 2;
      m.castShadow = true;
      const pivot = new THREE.Group();
      pivot.position.y = bevel;
      pivot.add(m);
      pivot.userData.dir = i === 0 ? -1 : 1;
      object.add(pivot);
      return pivot;
    });
  }

  return {
    object,
    radius,
    /** Split the seal: the halves tip apart and settle. Resolves when they have. */
    crack() {
      if (!halves) buildHalves();
      whole.visible = false;
      anim.t = 0;
      return new Promise((resolve) => { anim.done = resolve; setTimeout(() => { if (anim.done) { anim.done(); anim.done = null; } }, 900); });
    },
    update(dt) {
      if (anim.t < 0 || !halves) return false;
      anim.t += dt;
      const k = Math.min(1, anim.t / 0.45);
      const e = 1 - Math.pow(1 - k, 3);
      for (const h of halves) {
        const d = h.userData.dir;
        h.position.x = d * radius * 0.28 * e;
        h.rotation.z = -d * 0.32 * e * (1 - 0.35 * Math.sin(k * Math.PI));
        h.position.y = bevel + Math.sin(k * Math.PI) * radius * 0.25;
      }
      if (k >= 1 && anim.done) { anim.done(); anim.done = null; }
      return k < 1;
    },
  };
}
