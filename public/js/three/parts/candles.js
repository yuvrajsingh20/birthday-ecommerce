/**
 * Candles for the 3D cakes.
 *
 * digitCandle(THREE, digit, { height, material, wickMaterial }) -> { object, wick: Vector3 (local), width }
 *   A number candle: a wax tube swept along the digit's centre-line (the same strokes the classic
 *   cake draws, so the two versions agree), with rounded ends and a wick standing on the top stroke.
 *   The origin is at the bottom centre; it stands on y = 0.
 *
 * spiralCandle(THREE, { height, radius, colors, material }) -> { object, wick }
 *   A thin twisted birthday candle with a spiral stripe (used when there is no age). With `material`
 *   (a waxMaterial with a helix stripe) it needs no texture.
 *
 * candleRow(THREE, age, opts) -> { object, candles: [{ object, wick (row-local), digit, material, height }] }
 *   The candles for an age, side by side and centred (1-3 digits), or 5 spiral candles: in a ring
 *   (default) or along an arc (opts.spiral = { count, radius, from, to }, angles from +z toward +x).
 *
 * waxMaterial(THREE, color, { tipFrom, tipTo, stripe, stripeMode, stripeFreq }) -> MeshStandardMaterial
 *   Wax, roughness 0.55. Once lit, the wax just under the flame glows through (an emissive ramp toward
 *   the top): mat.userData.setGlow(0..1). An optional printed stripe is drawn in the shader from the
 *   candle's local position (no UVs, no texture): 'diagonal' bands across a number candle, or a
 *   two-start 'helix' round a spiral candle. mat.userData.setStripe(color | null) changes it live
 *   (a uniform: no shader recompile). Every wax material shares one program.
 */
import { SVGLoader, mergeGeometries, mergeVertices } from '../three.js';
import { makeCanvas } from '../canvas-tex.js';

// Centre-lines of the digits in a 28 x 44 box, y down (copied from scenes/cake.js).
export const DIGIT_PATHS = {
  0: 'M14 0C22.6 0 27 9.2 27 22S22.6 44 14 44 1 34.8 1 22 5.4 0 14 0Z',
  1: 'M4.5 10.5 15 1V44',
  2: 'M2.6 10.6C3.6 4.2 8.2 0 14.6 0 21.4 0 26.4 4.6 26.4 11.4 26.4 18 22 22.6 2.6 44H27.6',
  3: 'M3.2 5.4C5.8 1.9 9.6 0 14 0 21 0 26 4 26 10.6S21 21.2 12.8 21.2C22 21.2 27.6 25.6 27.6 32.6S22 44 14 44C8.6 44 4.6 42 2 38.4',
  4: 'M21 44V0L1.2 30H28',
  5: 'M25.6 1H6.2L3.6 20.4C6.6 18.2 9.8 17.2 13.6 17.2 21.6 17.2 27.2 22.2 27.2 30.4S21.6 44 13.6 44C8.6 44 4.6 42 2 38.4',
  6: 'M24.6 4.2C22.2 1.5 19 0 15.4 0 7 0 1.6 8.6 1.6 23.4 1.6 36 6.6 44 14.6 44S27.6 38.6 27.6 31.2 22.2 18.6 14.6 18.6C8.6 18.6 4.2 21.4 1.8 26',
  7: 'M1 1H27C18.6 12.2 13.2 26 11.2 44',
  8: 'M14 21.2C7.6 21.2 3 17.2 3 11S8 0 14 0 25 5 25 11 20.6 21.2 14 21.2C6.6 21.2 1.6 26 1.6 32.6S7 44 14 44 26.4 39 26.4 32.6 21.4 21.2 14 21.2Z',
  9: 'M26.8 18.4C24.4 23 20 25.4 14 25.4 6.6 25.4 1.2 20.4 1.2 13S6.6 0 14 0C22.6 0 27.6 7.6 27.6 20.6 27.6 35 22.2 44 13.6 44 9.6 44 6.2 42.6 3.6 39.6',
};
// x of the wick on the top stroke (y = 0 there), from scenes/cake.js
const DIGIT_WICK = { 0: 14, 1: 15, 2: 14.6, 3: 14, 4: 21, 5: 15.6, 6: 15.4, 7: 14, 8: 14, 9: 14 };

const BOX_W = 28;
const BOX_H = 44;
let loader = null;

/** The digit's centre-line as polylines in candle units (y up, origin bottom-centre). */
function digitStrokes(THREE, d, height, stroke) {
  if (!loader) loader = new SVGLoader();
  const data = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${DIGIT_PATHS[d]}"/></svg>`);
  const k = (height - stroke) / BOX_H; // keep the tube inside the height
  const out = [];
  for (const path of data.paths) {
    for (const sub of path.subPaths) {
      const pts = sub.getSpacedPoints(Math.max(24, Math.round(sub.getLength() / 1.2)));
      out.push({
        closed: sub.autoClose || (pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 0.5),
        points: pts.map((p) => new THREE.Vector3((p.x - BOX_W / 2) * k, (BOX_H - p.y) * k + stroke / 2, 0)),
      });
    }
  }
  return { strokes: out, scale: k };
}

const WAX_DECL = `
varying vec3 vWaxPos;
uniform float uGlow;
uniform vec3 uGlowColor;
uniform vec2 uTip;
uniform vec3 uStripe;
uniform float uStripeOn;
uniform float uStripeMode;
uniform float uStripeFreq;`;

export function waxMaterial(THREE, color = '#E0A526', { tipFrom = 0.06, tipTo = 0.1, stripe = null, stripeMode = 'diagonal', stripeFreq = 60, glowColor = '#FF8A2A' } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0 });
  const u = {
    uGlow: { value: 0 },
    uGlowColor: { value: new THREE.Color(glowColor) },
    uTip: { value: new THREE.Vector2(tipFrom, tipTo) },
    uStripe: { value: new THREE.Color(stripe || color) },
    uStripeOn: { value: stripe ? 1 : 0 },
    uStripeMode: { value: stripeMode === 'helix' ? 1 : 0 },
    uStripeFreq: { value: stripeFreq },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaxPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaxPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${WAX_DECL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // printed stripe: diagonal bands across a number candle, or a two-start helix round a stick
          float ang = atan(vWaxPos.z, vWaxPos.x) * 0.3183099;
          float sw = uStripeMode > 0.5 ? (ang + vWaxPos.y * uStripeFreq) : (vWaxPos.x * 0.8 + vWaxPos.y) * uStripeFreq;
          float sf = fract(sw);
          float aa = clamp(fwidth(sw) * 1.5, 0.002, 0.2);
          float band = smoothstep(0.0, aa, sf) * (1.0 - smoothstep(0.42, 0.42 + aa, sf));
          diffuseColor.rgb = mix(diffuseColor.rgb, uStripe, band * uStripeOn);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uGlowColor * uGlow * smoothstep(uTip.x, uTip.y, vWaxPos.y);`);
  };
  mat.customProgramCacheKey = () => 'pitaara-wax';
  mat.userData.wax = u;
  /** 0..1: how much the wax under the flame glows (the flame's light). */
  mat.userData.setGlow = (v) => { u.uGlow.value = Math.max(0, v); };
  /** A printed stripe colour, or null for plain wax. */
  mat.userData.setStripe = (c) => {
    if (c) { u.uStripe.value.set(c); u.uStripeOn.value = 1; } else u.uStripeOn.value = 0;
  };
  return mat;
}

function wickMesh(THREE, h, material) {
  const geo = new THREE.CylinderGeometry(h * 0.012, h * 0.016, h * 0.12, 6, 3);
  // a slight bend, as a burnt wick has
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / (h * 0.12) + 0.5;
    pos.setX(i, pos.getX(i) + y * y * h * 0.02);
  }
  geo.computeVertexNormals();
  geo.translate(0, h * 0.06, 0);
  return new THREE.Mesh(geo, material || new THREE.MeshStandardMaterial({ color: '#2a211b', roughness: 0.9 }));
}

export function digitCandle(THREE, digit, { height = 0.1, material = null, wickMaterial = null, radialSegments = 12 } = {}) {
  const d = String(digit).replace(/\D/g, '')[0] || '0';
  const stroke = height * 0.16;
  const { strokes, scale } = digitStrokes(THREE, d, height, stroke);
  const geos = [];
  for (const s of strokes) {
    const curve = new THREE.CatmullRomCurve3(s.points, s.closed, 'centripetal', 0.2);
    geos.push(new THREE.TubeGeometry(curve, Math.max(32, Math.round(s.points.length * 1.1)), stroke / 2, radialSegments, s.closed));
    if (!s.closed) {
      for (const end of [s.points[0], s.points[s.points.length - 1]]) {
        const cap = new THREE.SphereGeometry(stroke / 2, radialSegments, Math.max(4, radialSegments / 2));
        cap.translate(end.x, end.y, end.z);
        geos.push(cap);
      }
    }
  }
  // all parts must share attributes for merging
  const flat = mergeGeometries(geos.map((g) => { const ng = g.toNonIndexed(); ng.deleteAttribute('uv'); ng.deleteAttribute('normal'); return ng; }), false);
  geos.forEach((g) => g.dispose());
  // weld the shared vertices again, so the wax shades smoothly instead of in facets
  const merged = mergeVertices(flat, stroke * 0.02);
  flat.dispose();
  merged.computeVertexNormals();
  const mesh = new THREE.Mesh(merged, material || waxMaterial(THREE));
  mesh.castShadow = true;
  const object = new THREE.Group();
  object.add(mesh);
  const wickX = (DIGIT_WICK[d] - BOX_W / 2) * scale;
  const topY = BOX_H * scale + stroke / 2 + stroke * 0.42;
  const wick = wickMesh(THREE, height, wickMaterial);
  wick.position.set(wickX, topY - stroke * 0.25, 0);
  object.add(wick);
  return { object, mesh, wickMesh: wick, wick: new THREE.Vector3(wickX, topY + height * 0.1, 0), width: (BOX_W * scale) + stroke, digit: d };
}

function spiralTexture(THREE, colors) {
  const { canvas, ctx } = makeCanvas(64, 256);
  ctx.fillStyle = colors[0];
  ctx.fillRect(0, 0, 64, 256);
  ctx.fillStyle = colors[1];
  for (let y = -64; y < 320; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y); ctx.lineTo(64, y + 32); ctx.lineTo(64, y + 50); ctx.lineTo(0, y + 18);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function spiralCandle(THREE, { height = 0.08, radius = 0.0045, colors = ['#F2E8D5', '#B8361F'], wickMaterial = null, material = null } = {}) {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.05, height, 16, 8);
  geo.translate(0, height / 2, 0);
  const mat = material || new THREE.MeshStandardMaterial({ map: spiralTexture(THREE, colors), roughness: 0.5 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  const object = new THREE.Group();
  object.add(mesh);
  const wick = wickMesh(THREE, height, wickMaterial);
  wick.position.y = height;
  object.add(wick);
  return { object, mesh, wickMesh: wick, wick: new THREE.Vector3(0, height + height * 0.1, 0), width: radius * 2 };
}

/**
 * The candles for `age` (number or null). gap: space between digits; ringRadius: for spiral ones in a
 * ring; spiral: { count, radius, from, to } lays the spiral candles along an arc instead (angles in
 * radians from +z toward +x). materials: one wax material per candle (index i), else `colors` cycle.
 */
export function candleRow(THREE, age, { height = 0.1, gap = 0.012, ringRadius = 0.06, colors = ['#E0A526', '#B8361F', '#26305C'], materials = null, spiral = null, wickMaterial = null } = {}) {
  const object = new THREE.Group();
  const candles = [];
  if (Number.isInteger(age) && age > 0) {
    const digits = String(age).slice(0, 3).split('');
    const made = digits.map((d, i) => {
      const material = materials ? materials[i % materials.length] : waxMaterial(THREE, colors[i % colors.length], { tipFrom: height * 0.62, tipTo: height * 1.02 });
      return { ...digitCandle(THREE, d, { height, material, wickMaterial }), material };
    });
    const total = made.reduce((s, c) => s + c.width, 0) + gap * (made.length - 1);
    let x = -total / 2;
    for (const c of made) {
      c.object.position.x = x + c.width / 2;
      x += c.width + gap;
      object.add(c.object);
      candles.push({ object: c.object, mesh: c.mesh, wickMesh: c.wickMesh, wick: c.wick.clone().add(c.object.position), digit: c.digit, material: c.material, height, width: c.width });
    }
  } else {
    const n = spiral ? (spiral.count || 5) : 5;
    const h = height * 0.85;
    for (let i = 0; i < n; i++) {
      let px;
      let pz;
      if (spiral) {
        const a = n === 1 ? (spiral.from + spiral.to) / 2 : spiral.from + ((spiral.to - spiral.from) * i) / (n - 1);
        px = Math.sin(a) * spiral.radius;
        pz = Math.cos(a) * spiral.radius;
      } else {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        px = Math.cos(a) * ringRadius;
        pz = Math.sin(a) * ringRadius;
      }
      const material = materials ? materials[i % materials.length] : null;
      const c = spiralCandle(THREE, { height: h, colors: ['#F2E8D5', colors[i % colors.length]], material, wickMaterial });
      c.object.position.set(px, 0, pz);
      c.object.rotation.z = (i % 2 ? 1 : -1) * 0.03;
      object.add(c.object);
      candles.push({ object: c.object, mesh: c.mesh, wickMesh: c.wickMesh, wick: c.wick.clone().applyEuler(c.object.rotation).add(c.object.position), digit: null, material: c.mesh.material, height: h, width: c.width });
    }
  }
  return { object, candles };
}
