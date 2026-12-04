/**
 * Small physical effects shared by the 3D scenes. Each returns an Object3D-based handle with
 * update(dt) and the knobs listed; add it to the scene, call update(dt) from scope.onFrame, and let
 * the scope dispose it (scope.track(handle.object)).
 *
 * createFlame(THREE, { height, seed })
 *   A candle flame: a camera-facing teardrop shader (white-gold core, amber body, blue root),
 *   flickering with noise, plus a faint halo. Knobs:
 *     flame.intensity  0..1   size + brightness (grow from 0 to light, fall to 0 to go out)
 *     flame.lean       {x,y}  screen-space bend (x: sideways, y: >0 stretches up, <0 squashes)
 *     flame.gutter     0..1   ragged, flickering, about to go out
 *     flame.alpha      0..1   overall opacity (a fade that does not shrink it: reduced motion)
 *     flame.calm       bool   reduced motion: no turbulence or wobble, only a 3% opacity flicker
 *     flame.spark()           the ignition flare: a white-hot core and a wider halo for ~0.2 s
 *     flame.forceVisible bool keep the meshes in the scene while unlit (to precompile the shader)
 *     flame.update(dt) -> true while it is lit (it flickers, so the loop must keep drawing)
 *     flame.dispose()
 *   No bloom or post-processing: the halo is one soft additive quad.
 *
 * createSmoke(THREE, { color, seed, maxPuffs, opacity })
 *   A thin curl of smoke rising from a point (after a candle goes out). puff(origin, { life, height,
 *   drift, width, rise }) starts one (drift: a horizontal push at the top of the rise, e.g. the breath
 *   that blew the flame out; rise: the share of its life it takes to reach its height); it fades by itself. The ribbon faces the camera passed to update() and stays
 *   upright. update(dt, camera) -> true while a curl is rising; clear(); dispose().
 *
 * createFlutter(THREE, { count, geometry, material, floorY, seed })
 *   Flat pieces (confetti, paper shards, petals, chits) as one InstancedMesh, falling with drag,
 *   swaying side to side as flat things do, tumbling, then lying still on the floor (or on any
 *   height the caller's floorAt(x, z) returns). burst(origin, { speed, spread, up }) throws them;
 *   settle() snaps them to the floor (reduced motion).
 */
import { makeRandom } from './random.js';

/* ------------------------------------------------------------------ flame */
const FLAME_VERT = /* glsl */`
  uniform vec2 uSize;
  uniform vec2 uLean;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec2 p = position.xy;                 // -0.5..0.5 across, 0..1 up
    float h = clamp(p.y, 0.0, 1.0);
    p.x += uLean.x * h * h * 0.9;         // bend the tip, not the root
    p.y *= 1.0 + uLean.y * h;
    mv.xy += p * uSize;
    gl_Position = projectionMatrix * mv;
  }
`;

const FLAME_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uIntensity;
  uniform float uGutter;
  uniform float uSeed;
  uniform float uCalm;
  uniform float uAlpha;
  uniform float uSpark;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  void main() {
    vec2 uv = vUv;                         // x 0..1 across, y 0..1 up
    float motion = 1.0 - uCalm;            // reduced motion: the shape holds still
    float t = uTime * (1.6 + uGutter * 2.5) + uSeed * 17.0;
    // rising turbulence, stronger toward the tip
    float n = (noise(vec2(uv.x * 3.0, uv.y * 4.0 - t * 2.2)) - 0.5) * motion;
    float wob = (noise(vec2(t * 0.9, uSeed)) - 0.5) * (0.10 + uGutter * 0.35) * motion;
    float x = (uv.x - 0.5) * 2.0 - (n * 0.35 + wob) * uv.y * uv.y;
    float y = uv.y;
    // teardrop: a round belly low down, a soft pointed tip (a candle flame is about a third as wide as tall)
    float belly = 0.32;
    float r = y < belly ? sqrt(max(0.0, 1.0 - pow((belly - y) / belly, 2.0))) : pow(max(0.0, 1.0 - (y - belly) / (1.0 - belly)), 0.75 + uGutter * 0.6);
    r *= 0.8;
    float d = abs(x) / max(r, 1e-3);
    float body = smoothstep(1.0, 0.55, d) * step(0.0, y);
    float core = smoothstep(0.62, 0.0, d) * smoothstep(0.85, 0.25, y) * smoothstep(0.0, 0.12, y);
    float root = smoothstep(0.22, 0.0, y) * smoothstep(1.0, 0.2, d);
    vec3 amber = vec3(1.0, 0.52, 0.12);
    vec3 gold = vec3(1.0, 0.82, 0.45);
    vec3 white = vec3(1.0, 0.97, 0.88);
    vec3 blue = vec3(0.28, 0.45, 1.0);
    vec3 col = mix(amber, gold, smoothstep(0.1, 0.6, 1.0 - d));
    col = mix(col, white, clamp(core + uSpark * 0.7 * body, 0.0, 1.0));
    col = mix(col, blue, root * 0.6 * (1.0 - uSpark));
    float flick = mix(0.85 + 0.15 * noise(vec2(t * 3.1, uSeed * 3.0)), 0.97 + 0.03 * noise(vec2(uTime * 2.3, uSeed * 3.0)), uCalm);
    float a = (body * 0.9 + core * 0.4) * flick * uIntensity * uAlpha;
    a *= 1.0 - uGutter * 0.35 * (0.5 + 0.5 * sin(t * 13.0)) * motion;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col * a, a);
  }
`;

const HALO_FRAG = /* glsl */`
  uniform float uIntensity;
  uniform float uAlpha;
  uniform float uSpark;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 c = vUv - vec2(0.5, 0.42);
    float d = length(c * vec2(1.0, 0.8)) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 2.2) * 0.32 * uIntensity * uAlpha * (1.0 + 1.6 * uSpark);
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

const WIDTH = 0.46; // the flame quad's width, in flame heights (the body fills ~80 % of it at the belly)

export function createFlame(THREE, { height = 0.06, seed = 1, calm = false } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 6);
  geo.translate(0, 0.5, 0); // root at the wick
  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uGutter: { value: 0 },
    uSeed: { value: (seed % 97) / 97 },
    uSize: { value: new THREE.Vector2(height * WIDTH, height) },
    uLean: { value: new THREE.Vector2(0, 0) },
    uCalm: { value: calm ? 1 : 0 },
    uAlpha: { value: 1 },
    uSpark: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false,
  });
  const flame = new THREE.Mesh(geo, mat);
  flame.frustumCulled = false;
  flame.renderOrder = 10;

  const haloUniforms = { uIntensity: uniforms.uIntensity, uAlpha: uniforms.uAlpha, uSpark: uniforms.uSpark, uColor: { value: new THREE.Color(1.0, 0.62, 0.25) }, uSize: { value: new THREE.Vector2(height * 3.2, height * 3.2) }, uLean: { value: new THREE.Vector2(0, 0) } };
  const haloGeo = new THREE.PlaneGeometry(1, 1);
  haloGeo.translate(0, 0.3, 0);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: haloUniforms, vertexShader: FLAME_VERT, fragmentShader: HALO_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.frustumCulled = false;
  halo.renderOrder = 9;

  const object = new THREE.Group();
  object.add(halo, flame);
  const rand = makeRandom(seed * 7919);
  const state = { intensity: 0, lean: { x: 0, y: 0 }, gutter: 0, alpha: 1, calm: !!calm, spark: 0, forceVisible: false };
  let t = rand.next() * 10;
  object.visible = false;
  return {
    object,
    get intensity() { return state.intensity; },
    set intensity(v) { state.intensity = Math.max(0, Math.min(1.5, v)); },
    get gutter() { return state.gutter; },
    set gutter(v) { state.gutter = Math.max(0, Math.min(1, v)); },
    get alpha() { return state.alpha; },
    set alpha(v) { state.alpha = Math.max(0, Math.min(1, v)); },
    get calm() { return state.calm; },
    set calm(v) { state.calm = !!v; },
    get forceVisible() { return state.forceVisible; },
    set forceVisible(v) { state.forceVisible = !!v; object.visible = state.forceVisible || state.intensity > 0.001; },
    lean: state.lean,
    /** The ignition flare (a match touching the wick): a white-hot core and a wider halo, ~0.2 s. */
    spark() { state.spark = 1; },
    /** Light intensity (0..1) for a PointLight that should follow the flame's flicker. */
    get light() {
      const flick = state.calm ? 1 : (0.82 + 0.18 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1.1));
      return Math.min(1, state.intensity) * state.alpha * flick * (1 - state.gutter * 0.4);
    },
    update(dt) {
      t += dt;
      if (state.spark > 0) state.spark = Math.max(0, state.spark - dt / 0.22);
      uniforms.uTime.value = t;
      uniforms.uIntensity.value = state.intensity;
      uniforms.uGutter.value = state.gutter;
      uniforms.uCalm.value = state.calm ? 1 : 0;
      uniforms.uAlpha.value = state.alpha;
      uniforms.uSpark.value = state.spark;
      // the flame grows with intensity, a little shorter when guttering
      const k = Math.min(1, state.intensity) * (1 - state.gutter * 0.25);
      uniforms.uSize.value.set(height * WIDTH * (0.6 + 0.4 * k), height * k);
      uniforms.uLean.value.set(state.lean.x, state.lean.y);
      haloUniforms.uLean.value.copy(uniforms.uLean.value);
      haloUniforms.uSize.value.setScalar(height * 3.2 * (1 + 0.45 * state.spark));
      const lit = state.intensity > 0.001 && state.alpha > 0.001;
      object.visible = lit || state.forceVisible;
      return lit;
    },
    dispose() {
      geo.dispose(); mat.dispose(); haloGeo.dispose(); haloMat.dispose();
      object.removeFromParent();
    },
  };
}

/* ------------------------------------------------------------------ smoke */
export function createSmoke(THREE, { color = 0xd9d2c7, seed = 3, maxPuffs = 4, opacity = 0.55 } = {}) {
  const rand = makeRandom(seed * 104729);
  const SEG = 28;
  const object = new THREE.Group();
  const puffs = [];
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < maxPuffs; i++) {
    // a thin ribbon whose vertices are re-laid every frame along a rising, curling path
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array((SEG + 1) * 2 * 3);
    const alpha = new Float32Array((SEG + 1) * 2);
    const idx = [];
    for (let s = 0; s < SEG; s++) { const a = s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
    const m = mat.clone();
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float alpha;\nvarying float vA;\nvoid main() {\nvA = alpha;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vA;\nvoid main() {').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vA;');
    };
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    mesh.visible = false;
    object.add(mesh);
    puffs.push({ mesh, age: 0, life: 0, phase: 0, drift: 0, active: false, origin: new THREE.Vector3() });
  }
  const tmp = new THREE.Vector3();
  const side = new THREE.Vector3();
  const camLocal = new THREE.Vector3();
  return {
    object,
    /**
     * Start a wisp at `origin` (world space, e.g. a wick). height: how far it rises; drift: an optional
     * horizontal push (world units at the top of the rise, e.g. the breath that blew the flame out carries
     * the smoke away from whoever blew); width: a multiplier for how wide it spreads as it rises.
     */
    puff(origin, { life = 3.2, height = 0.22, drift = null, width = 1, rise = 0.55 } = {}) {
      const p = puffs.find((x) => !x.active) || puffs[0];
      p.active = true; p.age = 0; p.life = life; p.height = height; p.width = width; p.rise = rise;
      p.phase = rand.next() * 6.28; p.drift = (rand.next() - 0.5) * 0.04;
      p.push = p.push || new THREE.Vector3();
      if (drift) p.push.set(drift.x || 0, 0, drift.z || 0); else p.push.set(0, 0, 0);
      object.worldToLocal(tmp.copy(origin));
      p.origin.copy(tmp);
      p.mesh.position.copy(tmp); // the ribbon is laid out from its own wick
      p.mesh.rotation.set(0, 0, 0);
      p.mesh.visible = true;
    },
    update(dt, camera) {
      let busy = false;
      if (camera) { camera.updateMatrixWorld(); object.worldToLocal(camLocal.setFromMatrixPosition(camera.matrixWorld)); }
      for (const p of puffs) {
        if (!p.active) continue;
        busy = true;
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { p.active = false; p.mesh.visible = false; continue; }
        const pos = p.mesh.geometry.attributes.position.array;
        const al = p.mesh.geometry.attributes.alpha.array;
        const grow = Math.min(1, p.age / (p.life * p.rise));
        const rise = p.height * grow;
        // the ribbon faces the viewer but stays upright: it spreads along the horizontal at right angles
        // to the line of sight, and rises along the object's up
        if (camera) side.set(camLocal.z - p.origin.z, 0, -(camLocal.x - p.origin.x)); else side.set(1, 0, 0);
        if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
        side.normalize();
        const amp = Math.max(1, p.height / 0.3); // a taller curl swings wider
        for (let s = 0; s <= SEG; s++) {
          const u = s / SEG;                 // 0 at the wick
          const y = u * rise;
          // a thin laminar thread at the wick that breaks into curls as it rises (a wave travelling up)
          const curl = (Math.sin(u * 9.0 - p.age * 3.0 + p.phase) * 0.016 * u + Math.sin(u * 3.6 + p.phase) * 0.03 * u * u) * amp;
          const x = curl + p.drift * u * u;
          const pinch = 0.55 + 0.45 * Math.sin(u * 11 + p.phase * 2 - p.age * 2.4);  // it thins and swells
          const w = (0.0012 + 0.011 * u * u * (0.6 + k)) * p.width * pinch;           // and widens as it rises
          // faint at the wick, fullest low down, thinning out toward its top (never a hard end)
          const a = (1 - Math.exp(-u * 7)) * (1 - 0.55 * u * u) * (1 - k) * opacity * (0.75 + 0.25 * pinch);
          // the push bends the column: barely at the wick, most at the top (it is carried, not thrown)
          const bx = p.push.x * u * u * grow;
          const bz = p.push.z * u * u * grow;
          const i = s * 6;
          pos[i] = bx + side.x * (x - w); pos[i + 1] = y; pos[i + 2] = bz + side.z * (x - w);
          pos[i + 3] = bx + side.x * (x + w); pos[i + 4] = y; pos[i + 5] = bz + side.z * (x + w);
          al[s * 2] = al[s * 2 + 1] = a;
        }
        p.mesh.geometry.attributes.position.needsUpdate = true;
        p.mesh.geometry.attributes.alpha.needsUpdate = true;
        p.mesh.material.opacity = 1;
      }
      return busy;
    },
    get busy() { return puffs.some((p) => p.active); },
    /** Stop every curl at once (e.g. a state snap). */
    clear() { for (const p of puffs) { p.active = false; p.mesh.visible = false; } },
    dispose() {
      for (const p of puffs) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
      mat.dispose();
      object.removeFromParent();
    },
  };
}

/* ------------------------------------------------------------------ flutter */
export function createFlutter(THREE, { count = 120, geometry, material, floorY = 0, floorAt = null, seed = 5, gravity = 2.2, drag = 2.6 } = {}) {
  const rand = makeRandom(seed * 15485863);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.receiveShadow = false; // thin pieces lying on a surface self-shadow into moiré (acne)
  mesh.count = 0;
  const P = Array.from({ length: count }, () => ({
    p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0),
    spin: 0, angle: 0, phase: 0, sway: 0, scale: 1, resting: false, alive: false, restY: 0,
  }));
  const m = new THREE.Matrix4();
  const s = new THREE.Vector3();
  const qTmp = new THREE.Quaternion();
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  let live = 0;
  let active = 0;

  function write(i) {
    const o = P[i];
    s.setScalar(o.scale);
    m.compose(o.p, o.q, s);
    mesh.setMatrixAt(i, m);
  }

  return {
    object: mesh,
    /**
     * Throw `n` pieces (default: all) from origin. speed: initial speed; spread: cone (radians);
     * up: base direction; scale: [min, max]; colors: optional THREE.Color list for instanceColor.
     */
    burst(origin, { n = count, speed = 1.2, spread = 1.1, up = new THREE.Vector3(0, 1, 0), scale = [0.8, 1.2], colors = null } = {}) {
      const start = live;
      const end = Math.min(count, live + n);
      for (let i = start; i < end; i++) {
        const o = P[i];
        o.alive = true; o.resting = false;
        o.p.copy(origin);
        const th = rand.next() * Math.PI * 2;
        const ph = rand.next() * spread;
        const dir = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
        dir.applyQuaternion(qTmp.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.clone().normalize()));
        o.v.copy(dir).multiplyScalar(speed * (0.55 + rand.next() * 0.65));
        o.axis.set(rand.next() - 0.5, rand.next() - 0.5, rand.next() - 0.5).normalize();
        o.spin = (rand.next() - 0.5) * 14;
        o.angle = rand.next() * 6.28;
        o.phase = rand.next() * 6.28;
        o.sway = 0.6 + rand.next() * 0.9;
        o.scale = scale[0] + rand.next() * (scale[1] - scale[0]);
        o.restY = floorAt ? floorAt(o.p.x, o.p.z) : floorY;
        o.q.setFromAxisAngle(o.axis, o.angle);
        if (colors && mesh.setColorAt) mesh.setColorAt(i, colors[Math.floor(rand.next() * colors.length)]);
        write(i);
      }
      live = end;
      active = live;
      mesh.count = live;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    update(dt) {
      if (!active) return false;
      let moving = 0;
      for (let i = 0; i < live; i++) {
        const o = P[i];
        if (!o.alive || o.resting) continue;
        moving++;
        // flat pieces: heavy drag, a sideways sway that grows as they slow, tumbling
        o.v.y -= gravity * dt;
        const k = Math.exp(-drag * dt);
        o.v.x *= k; o.v.z *= k;
        if (o.v.y < 0) o.v.y *= Math.exp(-drag * 0.9 * dt);
        o.phase += dt * (3.2 + o.sway);
        const swayAmp = 0.35 * o.sway * Math.min(1, Math.max(0, -o.v.y) * 2.5);
        o.p.x += (o.v.x + Math.cos(o.phase) * swayAmp) * dt;
        o.p.z += (o.v.z + Math.sin(o.phase * 0.7) * swayAmp * 0.6) * dt;
        o.p.y += o.v.y * dt;
        o.angle += o.spin * dt;
        o.spin *= Math.exp(-0.6 * dt);
        o.q.setFromAxisAngle(o.axis, o.angle);
        const floor = floorAt ? floorAt(o.p.x, o.p.z) : o.restY;
        if (o.p.y <= floor + 0.001) {
          o.p.y = floor + 0.0008 + (i % 7) * 0.00015; // stagger to avoid z-fighting
          o.resting = true;
          // lie flat with a random turn about the vertical
          o.q.copy(flat).premultiply(qTmp.setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.angle));
        }
        write(i);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (!moving) active = 0;
      return moving > 0;
    },
    /** Put every thrown piece on the floor at once (reduced motion). */
    settle() {
      for (let i = 0; i < live; i++) {
        const o = P[i];
        if (!o.alive) continue;
        o.p.x += o.v.x * 0.35; o.p.z += o.v.z * 0.35;
        o.p.y = (floorAt ? floorAt(o.p.x, o.p.z) : o.restY) + 0.0008 + (i % 7) * 0.00015;
        o.resting = true;
        o.q.copy(flat).premultiply(qTmp.setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.angle));
        write(i);
      }
      mesh.instanceMatrix.needsUpdate = true;
      active = 0;
    },
    get moving() { return active > 0; },
  };
}
