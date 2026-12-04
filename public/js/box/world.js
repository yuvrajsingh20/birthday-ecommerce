/**
 * The room the box lives in, for the whole visit (lock screen → gate → film), so nothing cuts:
 * a sheesham table falling off into the dark (fog), late-afternoon window light through a jaali
 * (a SpotLight with a lattice cookie: the window's pattern lies across the box), a warm fill, and a
 * candle light that waits at 0 until the cake scene.
 *
 *   const world = createWorld(THREE, renderer, { tier, set });
 *     set: 'room' (the film: sheesham table in a dark room) | 'bench' (the builder: a green cutting mat
 *          with a steel ruler and a cedar pencil, in daylight)
 *   world.scene, world.camera, world.kit (box/tex.js materials), world.lights
 *   world.setTime('lock' | 'golden' | 'candle' | 'lamp' | 'dark' | 'night' | 'finale' | 'bench', { duration })
 *   world.roomColor() -> '#rrggbb' of the room right now (e.g. for the reduced-motion veil)
 *   world.update(dt) -> moving   (eases light changes; call from scope.onFrame)
 *   world.dispose()
 *
 * One fixed light rig for the whole film (no lights added or removed mid-film, so shaders never
 * recompile): key (spot or directional on 'low'), fill (hemisphere), candle (point, intensity 0).
 */
import { materials, PALETTE } from './tex.js';
import { makeCanvas } from '../three/canvas-tex.js';
import { TIERS } from '../three/support.js';

/** The jaali window: light passes through 8-point star openings (white) between stone (grey). */
function jaaliCookie(size = 1024) {
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#5a5a5a';
  ctx.fillRect(0, 0, size, size);
  const cells = 9;
  const c = size / cells;
  ctx.fillStyle = '#fff';
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const cx = (gx + 0.5) * c;
      const cy = (gy + 0.5) * c;
      const r = c * 0.36;
      for (const rot of [0, Math.PI / 4]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }
    }
  }
  // the window frame: dark border so the pattern ends like a real opening, soft as a far window is
  const out = makeCanvas(size);
  out.ctx.filter = 'blur(2.5px)';
  out.ctx.drawImage(canvas, 0, 0);
  out.ctx.filter = 'none';
  const g = out.ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.52);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  out.ctx.fillStyle = g;
  out.ctx.fillRect(0, 0, size, size);
  return out.canvas;
}

/** Soft round shadow for under the box (always on; it is all there is on the 'low' tier). */
function contactCanvas(size = 256) {
  const { canvas, ctx } = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

// Times of day: key colour/intensity/direction, fill, room (fog + background), candle level.
const TIMES = {
  lock: { key: '#FFE2BD', keyI: 2.4, dir: [-3.2, 2.6, 2.2], fillI: 0.5, sky: '#F3E7D3', ground: '#3A2A20', room: '#21150E', exposure: 1.0, env: 1 },
  golden: { key: '#FFC98F', keyI: 2.8, dir: [-3.6, 1.6, 1.6], fillI: 0.36, sky: '#F6DDBD', ground: '#3A2A20', room: '#24160D', exposure: 1.0, env: 1 },
  candle: { key: '#FFC98F', keyI: 0.55, dir: [-3.6, 1.6, 1.6], fillI: 0.12, sky: '#C9A888', ground: '#1E140E', room: '#120B07', exposure: 1.05, env: 0.3 },
  lamp: { key: '#FFD8A8', keyI: 2.4, dir: [1.8, 3.4, 1.4], fillI: 0.4, sky: '#F3E7D3', ground: '#3A2A20', room: '#1E130C', exposure: 1.0, env: 1 },
  dark: { key: '#FFD8A8', keyI: 0.06, dir: [1.8, 3.4, 1.4], fillI: 0.06, sky: '#6B5642', ground: '#120B07', room: '#0B0705', exposure: 1.0, env: 0.06 },
  bench: { key: '#FFF1DE', keyI: 2.2, dir: [-2.4, 3.6, 2.2], fillI: 0.55, sky: '#F3E7D3', ground: '#2F5A4C', room: '#1F2B26', exposure: 1.0, env: 1 },
  night: { key: '#8FA3D9', keyI: 0.7, dir: [-1.5, 3, -1], fillI: 0.16, sky: '#7E8DB8', ground: '#141A2E', room: '#0E111D', exposure: 1.05, env: 0.35 },
  finale: { key: '#FFD8A8', keyI: 2.5, dir: [-2.4, 3.2, 2.0], fillI: 0.45, sky: '#F3E7D3', ground: '#3A2A20', room: '#21150E', exposure: 1.0, env: 1 },
};

export function createWorld(THREE, renderer, { tier = 'mid', set = 'room' } = {}) {
  const knobs = TIERS[tier] || TIERS.mid;
  const kit = materials(THREE, renderer);
  const scene = new THREE.Scene();
  const room = new THREE.Color(TIMES.lock.room);
  scene.background = room.clone();
  scene.fog = new THREE.Fog(room.clone(), 4.5, 11);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  camera.position.set(1.9, 2.0, 3.9);
  camera.lookAt(0, 0.55, 0);

  // table
  const table = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), kit.sheesham);
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);
  const props = [];
  if (set === 'bench') {
    const b = kit.bench();
    table.material = b.mat;
    // a steel ruler along the front left, an unpainted cedar pencil on the right
    const ruler = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.006, 0.12), [b.steel, b.steel, b.ruler, b.steel, b.steel, b.steel]);
    ruler.position.set(-0.95, 0.003, 1.35);
    ruler.rotation.y = 0.06;
    ruler.castShadow = ruler.receiveShadow = true;
    const pencil = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6), b.cedar);
    body.rotation.z = Math.PI / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), b.cedar);
    cone.rotation.z = -Math.PI / 2;
    cone.position.x = 0.66;
    const lead = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 12), b.graphite);
    lead.rotation.z = -Math.PI / 2;
    lead.position.x = 0.74;
    pencil.add(body, cone, lead);
    pencil.position.set(1.45, 0.036, 0.85);
    pencil.rotation.y = -0.7;
    for (const m of [body, cone, lead]) { m.castShadow = true; m.receiveShadow = true; }
    scene.add(ruler, pencil);
    props.push(ruler, pencil);
  }

  const contactTex = new THREE.CanvasTexture(contactCanvas());
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: knobs.shadows ? 0.55 : 0.85 }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.002;
  contact.renderOrder = 1;
  scene.add(contact);

  // lights: one fixed rig
  const fill = new THREE.HemisphereLight(TIMES.lock.sky, TIMES.lock.ground, TIMES.lock.fillI);
  scene.add(fill);
  let key;
  let cookie = null;
  let cookiePattern = null;
  let cookieCtx = null;
  if (knobs.shadows) {
    key = new THREE.SpotLight(TIMES.lock.key, 0, 0, 0.2, 0.25, 0);
    // the window's lattice, faded by repainting the canvas (no shader recompile)
    cookiePattern = jaaliCookie();
    const cc = makeCanvas(cookiePattern.width);
    cookieCtx = cc.ctx;
    cookieCtx.drawImage(cookiePattern, 0, 0);
    cookie = new THREE.CanvasTexture(cc.canvas);
    cookie.colorSpace = THREE.SRGBColorSpace;
    key.map = cookie;
    key.castShadow = true;
    key.shadow.mapSize.set(knobs.shadowMap, knobs.shadowMap);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.015;
    key.shadow.radius = 3;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 14;
  } else {
    key = new THREE.DirectionalLight(TIMES.lock.key, 0);
  }
  key.target.position.set(0, 0.4, 0);
  scene.add(key, key.target);
  const candle = new THREE.PointLight('#FFB866', 0, 3.2, 1.6);
  candle.position.set(0, 1.4, 0);
  scene.add(candle);

  renderer.toneMappingExposure = TIMES.lock.exposure;

  // light transitions
  const cur = { keyI: 0, fillI: TIMES.lock.fillI, dir: new THREE.Vector3(...TIMES.lock.dir), key: new THREE.Color(TIMES.lock.key), sky: new THREE.Color(TIMES.lock.sky), ground: new THREE.Color(TIMES.lock.ground), room: new THREE.Color(TIMES.lock.room), exposure: TIMES.lock.exposure, env: TIMES.lock.env };
  let from = null;
  let to = null;
  let t = 1;
  let dur = 1;
  const apply = () => {
    const intensity = cur.keyI; // decay 0: the spot lights like the sun through a window
    key.intensity = intensity;
    key.color.copy(cur.key);
    key.position.copy(cur.dir).multiplyScalar(key.isSpotLight ? 2.1 : 1);
    fill.intensity = cur.fillI;
    fill.color.copy(cur.sky);
    fill.groundColor.copy(cur.ground);
    scene.background.copy(cur.room);
    scene.fog.color.copy(cur.room);
    renderer.toneMappingExposure = cur.exposure;
    applyEnv(scene);
  };
  /**
   * The room's reflections follow the light: every material in the scene that carries the room
   * environment map gets its own base envMapIntensity times the preset's `env` factor (so 'dark'
   * really is dark and 'night' is moonlit, not lit by a studio reflection). The base is remembered
   * once per material in userData.envBase; parts added later pick the factor up on the next apply
   * or through world.applyEnv(part.object).
   */
  function applyEnv(root) {
    const f = cur.env;
    root.traverse((o) => {
      const m = o.material;
      if (!m) return;
      const list = Array.isArray(m) ? m : [m];
      for (const mat of list) {
        if (!mat || !mat.envMap) continue;
        const ud = mat.userData;
        if (ud.envBase === undefined) ud.envBase = mat.envMapIntensity;
        mat.envMapIntensity = ud.envBase * f;
      }
    });
  }
  function snapshot() {
    return { keyI: cur.keyI, fillI: cur.fillI, dir: cur.dir.clone(), key: cur.key.clone(), sky: cur.sky.clone(), ground: cur.ground.clone(), room: cur.room.clone(), exposure: cur.exposure, env: cur.env };
  }
  function target(name) {
    const p = TIMES[name] || TIMES.lock;
    return { keyI: p.keyI, fillI: p.fillI, dir: new THREE.Vector3(...p.dir), key: new THREE.Color(p.key), sky: new THREE.Color(p.sky), ground: new THREE.Color(p.ground), room: new THREE.Color(p.room), exposure: p.exposure, env: p.env ?? 1 };
  }
  /** How much of the window's lattice falls on the scene: 1 on the lock screen, 0 once the box opens. */
  let cookieAmount = 1;
  function setWindow(amount) {
    if (!cookie || Math.abs(amount - cookieAmount) < 0.01) return;
    cookieAmount = amount;
    const S = cookiePattern.width;
    cookieCtx.globalAlpha = 1;
    cookieCtx.fillStyle = '#fff';
    cookieCtx.fillRect(0, 0, S, S);
    cookieCtx.globalAlpha = amount;
    cookieCtx.drawImage(cookiePattern, 0, 0);
    cookieCtx.globalAlpha = 1;
    // keep the window's soft edge so the spot never shows a hard circle
    const g = cookieCtx.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.52);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    cookieCtx.fillStyle = g;
    cookieCtx.fillRect(0, 0, S, S);
    cookie.needsUpdate = true;
  }

  function setTime(name, { duration = 2000 } = {}) {
    to = target(name);
    if (duration <= 0) { Object.assign(cur, { ...to, dir: to.dir.clone() }); t = 1; apply(); return; }
    from = snapshot();
    t = 0;
    dur = duration / 1000;
  }
  setTime(set === 'bench' ? 'bench' : 'lock', { duration: 0 });
  if (set === 'bench') setWindow(0.6);

  return {
    scene,
    camera,
    kit,
    table,
    contact,
    lights: { key, fill, candle },
    palette: PALETTE,
    times: Object.keys(TIMES),
    setTime,
    setWindow,
    /** Give a part added mid-scene the current light's reflection level (see applyEnv). */
    applyEnv: (object) => applyEnv(object || scene),
    envFactor: () => cur.env,
    roomColor: () => `#${scene.background.getHexString()}`,
    /** Keep the room's fog just behind the subject, whatever the camera distance (call per frame). */
    fogFor(distance) {
      scene.fog.near = distance + 0.6;
      scene.fog.far = distance + 6.5;
    },
    update(dt) {
      if (t >= 1 || !to) return false;
      t = Math.min(1, t + dt / dur);
      const e = t * t * (3 - 2 * t);
      cur.keyI = from.keyI + (to.keyI - from.keyI) * e;
      cur.fillI = from.fillI + (to.fillI - from.fillI) * e;
      cur.exposure = from.exposure + (to.exposure - from.exposure) * e;
      cur.env = from.env + (to.env - from.env) * e;
      cur.dir.lerpVectors(from.dir, to.dir, e);
      cur.key.lerpColors(from.key, to.key, e);
      cur.sky.lerpColors(from.sky, to.sky, e);
      cur.ground.lerpColors(from.ground, to.ground, e);
      cur.room.lerpColors(from.room, to.room, e);
      apply();
      return t < 1;
    },
    set,
    props,
    dispose() {
      // the kit (shared materials) belongs to the stage: it is freed with the stage, not here
      for (const p of props) p.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      contactTex.dispose();
      if (cookie) cookie.dispose();
      table.geometry.dispose();
      contact.geometry.dispose();
      contact.material.dispose();
    },
  };
}
