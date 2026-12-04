/**
 * A 3D view: one WebGL renderer drawing into a canvas that fills `host`, plus the bookkeeping every
 * 3D scene needs: resize + DPR cap, a frame loop that pauses while the tab is hidden, context loss,
 * picking, DOM anchors that follow 3D points, and disposal.
 *
 *   const stage = await createStage(host, { tier: 'mid' });
 *   const s = stage.scope();            // everything registered through s goes away with s.end()
 *   s.view(scene, camera);               // what the stage draws
 *   s.onFrame((dt, t) => { ... });       // dt: seconds since the last frame (clamped), t: scope time.
 *                                        // Return false when nothing of yours moved: once every frame
 *                                        // callback returns false for a few frames the loop sleeps
 *                                        // (battery); start() wakes it. Returning nothing = busy.
 *   s.anchor(buttonEl, mesh);            // keep a DOM element centred over a 3D object
 *   s.pick(e.clientX, e.clientY, [mesh]) // raycast from a pointer event
 *   s.track(texture, geometry, ...)      // freed by s.end() (meshes in the viewed scene are freed too)
 *   s.end();
 *   stage.dispose();                     // the whole renderer, when the page part goes away
 *
 * The canvas never takes pointer events: interactive things get DOM buttons anchored over them (keyboard
 * and screen-reader friendly), and drags are read from the DOM layer above and picked into 3D.
 *
 * Scene progression must never depend on the GPU: if the context is lost, frames simply stop and the
 * DOM layer (buttons, Continue) keeps working.
 */
import { webglSupport, TIERS } from './support.js';

let THREE_P = null;
/** The Three.js module (loaded once, on first use). */
export function loadThree() {
  if (!THREE_P) THREE_P = import('./three.js');
  return THREE_P;
}

const MAX_DT = 1 / 20;

export async function createStage(hostEl, opts = {}) {
  let host = hostEl;
  const THREE = await loadThree();
  const support = webglSupport();
  const tier = opts.tier || support.tier || 'mid';
  const knobs = TIERS[tier] || TIERS.mid;

  const canvas = document.createElement('canvas');
  canvas.className = opts.className || 'stage3d';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none' });
  host.appendChild(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: knobs.antialias,
      alpha: opts.transparent !== false,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
  } catch (err) {
    canvas.remove();
    throw err;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = opts.toneMapping ?? THREE.NeutralToneMapping;
  renderer.toneMappingExposure = opts.exposure ?? 1;
  renderer.shadowMap.enabled = Boolean(knobs.shadows);
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const size = { w: 1, h: 1, dpr: 1 };
  const emptyScene = new THREE.Scene();
  const defaultCamera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  let current = { scene: emptyScene, camera: defaultCamera };

  const frameFns = new Set();
  const resizeFns = new Set();
  const anchors = new Set();
  const lostFns = new Set();
  const tracked = new Set();
  let raf = 0;
  let wanted = false;   // the owner asked for the loop to run
  let lost = false;
  let disposed = false;
  let last = 0;
  let time = 0;
  let idleFrames = 0;
  const IDLE_AFTER = 12;

  /* ---------------------------------------------------------------- size */
  function applySize() {
    const r = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, opts.dprMax || knobs.dpr);
    if (w === size.w && h === size.h && dpr === size.dpr) return;
    size.w = w; size.h = h; size.dpr = dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    fitCamera(current.camera);
    for (const fn of [...resizeFns]) { try { fn(size); } catch (err) { console.error(err); } }
    if (!wanted) drawFrame(0); // keep a static view correct
  }
  function fitCamera(camera) {
    if (!camera) return;
    if (camera.isPerspectiveCamera) { camera.aspect = size.w / size.h; camera.updateProjectionMatrix(); }
    else if (camera.isOrthographicCamera && camera.userData.fitHeight) {
      const hh = camera.userData.fitHeight / 2;
      const hw = hh * (size.w / size.h);
      Object.assign(camera, { left: -hw, right: hw, top: hh, bottom: -hh });
      camera.updateProjectionMatrix();
    }
  }
  const ro = new ResizeObserver(applySize);
  ro.observe(host);
  window.addEventListener('resize', applySize);

  /**
   * Move the canvas into another element (e.g. from the lock screen's layer into the film's), keeping
   * the same WebGL context, scene and textures, so the picture carries on without a cut.
   */
  function mount(nextHost) {
    if (disposed || !nextHost || nextHost === host) return;
    ro.unobserve(host);
    host = nextHost;
    host.appendChild(canvas);
    ro.observe(host);
    applySize();
    if (!wanted) drawFrame(0);
  }

  /* ---------------------------------------------------------------- loop */
  let drawing = false;
  function drawFrame(dt) {
    // renderOnce() from inside a frame callback: the frame being drawn already covers it
    if (lost || disposed || drawing) return false;
    drawing = true;
    let busy = false;
    try {
      for (const fn of [...frameFns]) {
        try { if (fn(dt, time) !== false) busy = true; } catch (err) { console.error('[stage] frame', err); frameFns.delete(fn); }
      }
      renderer.render(current.scene, current.camera);
      updateAnchors();
    } finally { drawing = false; }
    return busy;
  }
  // While a tick runs, start() (from fw.wake(), tween(), a part's onLand...) only marks the loop as
  // wanted: the tick itself schedules the next frame. Scheduling there too would fork a second rAF
  // chain, and every later wake() inside a frame would fork another (frame work multiplying).
  let inTick = false;
  function tick(now) {
    raf = 0;
    if (!wanted || lost || disposed || document.hidden) return;
    const dt = last ? Math.min(MAX_DT, (now - last) / 1000) : 1 / 60;
    last = now;
    time += dt;
    let busy = false;
    inTick = true;
    try { busy = drawFrame(dt); } finally { inTick = false; }
    if (!wanted || lost || disposed || document.hidden) return; // stopped during the frame
    idleFrames = busy ? 0 : idleFrames + 1;
    if (idleFrames >= IDLE_AFTER) { wanted = false; idleFrames = 0; return; } // asleep until start()
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function start() {
    wanted = true;
    idleFrames = 0;
    if (inTick) return;
    if (!raf && !lost && !disposed && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); }
  }
  function stop() {
    wanted = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  const onVisibility = () => {
    if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; }
    else if (wanted) start();
  };
  document.addEventListener('visibilitychange', onVisibility);

  /* ---------------------------------------------------------------- context loss */
  const onLost = (e) => {
    e.preventDefault(); // lets the browser restore it
    lost = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    for (const fn of [...lostFns]) { try { fn(true); } catch (err) { console.error(err); } }
  };
  const onRestored = () => {
    lost = false;
    for (const fn of [...lostFns]) { try { fn(false); } catch (err) { console.error(err); } }
    if (wanted) start(); else drawFrame(0);
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  /* ---------------------------------------------------------------- picking + screen space */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  function pick(clientX, clientY, objects, { recursive = true } = {}) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return [];
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, current.camera);
    return raycaster.intersectObjects(objects, recursive);
  }
  /** CSS px relative to the host's top-left. `inFront` is false behind the camera. */
  function toScreen(target, out = {}) {
    if (target && target.isObject3D) { target.updateWorldMatrix(true, false); tmp.setFromMatrixPosition(target.matrixWorld); }
    else tmp.copy(target);
    tmp.project(current.camera);
    out.x = (tmp.x * 0.5 + 0.5) * size.w;
    out.y = (-tmp.y * 0.5 + 0.5) * size.h;
    out.inFront = tmp.z < 1 && tmp.z > -1;
    return out;
  }
  /** Size in CSS px of `worldSize` units at a 3D point (for sizing anchored hit areas). */
  function pixelsPerUnit(target) {
    const cam = current.camera;
    if (target && target.isObject3D) { target.updateWorldMatrix(true, false); tmp.setFromMatrixPosition(target.matrixWorld); }
    else tmp.copy(target);
    if (cam.isOrthographicCamera) return size.h / ((cam.top - cam.bottom) / cam.zoom);
    const dist = tmp.distanceTo(cam.getWorldPosition(new THREE.Vector3()));
    return size.h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * Math.max(dist, 1e-3));
  }

  const pos = {};
  function updateAnchors() {
    for (const a of anchors) {
      toScreen(a.target, pos);
      const x = Math.round((pos.x + a.dx) * 2) / 2;
      const y = Math.round((pos.y + a.dy) * 2) / 2;
      if (x !== a.x || y !== a.y) {
        a.x = x; a.y = y;
        a.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      }
      const hide = !pos.inFront;
      if (hide !== a.hidden) { a.hidden = hide; a.el.style.visibility = hide ? 'hidden' : ''; }
      if (a.size) {
        const px = Math.round(pixelsPerUnit(a.target) * a.size);
        if (px !== a.px) { a.px = px; a.el.style.width = a.el.style.height = `${Math.max(a.minPx, px)}px`; }
      }
    }
  }

  /* ---------------------------------------------------------------- disposal
     Shared things (userData.shared: the box kit's materials and textures, cached per renderer) are
     never freed by a scope or an object's disposal: they belong to the stage and go with it. */
  function disposeMaterial(m) {
    if (!m || (m.userData && m.userData.shared)) return;
    for (const key of Object.keys(m)) {
      const v = m[key];
      if (v && v.isTexture && !(v.userData && v.userData.shared)) v.dispose();
    }
    if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture && !(u.value.userData && u.value.userData.shared)) u.value.dispose();
    m.dispose();
  }
  function disposeObject(root) {
    if (!root) return;
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(disposeMaterial);
      if (o.isInstancedMesh && o.dispose) o.dispose();
      if (o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    });
    if (root.parent) root.parent.remove(root);
  }
  function disposeThing(x) {
    if (!x) return;
    if (x.isObject3D) disposeObject(x);
    else if (x.isMaterial) disposeMaterial(x);
    else if (x.isTexture && x.userData && x.userData.shared) return;
    else if (typeof x.dispose === 'function') x.dispose();
  }

  /* ---------------------------------------------------------------- public api */
  function view(scene, camera) {
    current = { scene: scene || emptyScene, camera: camera || defaultCamera };
    fitCamera(current.camera);
    if (!wanted) drawFrame(0);
  }

  /** A sub-scope whose registrations are all undone by end(). */
  function scope() {
    const mine = { frames: new Set(), resizes: new Set(), anchors: new Set(), losts: new Set(), things: new Set(), scene: null };
    let ended = false;
    const s = {
      THREE,
      tier,
      knobs,
      get size() { return size; },
      get lost() { return lost; },
      renderer,
      canvas,
      view(scene, camera) { mine.scene = scene; view(scene, camera); },
      onFrame(fn) { if (ended) return () => {}; frameFns.add(fn); mine.frames.add(fn); return () => { frameFns.delete(fn); mine.frames.delete(fn); }; },
      onResize(fn) { if (ended) return () => {}; resizeFns.add(fn); mine.resizes.add(fn); return () => { resizeFns.delete(fn); mine.resizes.delete(fn); }; },
      onContextLost(fn) { lostFns.add(fn); mine.losts.add(fn); return () => { lostFns.delete(fn); mine.losts.delete(fn); }; },
      /**
       * Keep `el` (absolutely positioned at left:0;top:0 of the host) centred over `target`.
       * size: world units -> sets the element's width/height (at least minPx) so hit areas scale.
       */
      anchor(el, target, { offsetX = 0, offsetY = 0, size: worldSize = 0, minPx = 44 } = {}) {
        if (ended) return () => {};
        const a = { el, target, dx: offsetX, dy: offsetY, size: worldSize, minPx, x: NaN, y: NaN, px: NaN, hidden: false };
        el.style.position = 'absolute';
        el.style.left = '0';
        el.style.top = '0';
        anchors.add(a);
        mine.anchors.add(a);
        updateAnchors();
        return () => { anchors.delete(a); mine.anchors.delete(a); };
      },
      track(...things) { for (const t of things) if (t) mine.things.add(t); return things[0]; },
      pick,
      toScreen,
      pixelsPerUnit,
      start,
      stop,
      renderOnce: () => drawFrame(0),
      get time() { return time; },
      end() {
        if (ended) return;
        ended = true;
        for (const fn of mine.frames) frameFns.delete(fn);
        for (const fn of mine.resizes) resizeFns.delete(fn);
        for (const fn of mine.losts) lostFns.delete(fn);
        for (const a of mine.anchors) anchors.delete(a);
        // Stop first, so view(null) below draws one empty frame and nothing of this scope stays on screen.
        if (!frameFns.size) stop();
        if (mine.scene && current.scene === mine.scene) view(null, null);
        if (mine.scene) disposeObject(mine.scene);
        for (const t of mine.things) disposeThing(t);
        mine.things.clear();
        renderer.renderLists.dispose();
      },
    };
    return s;
  }

  function dispose() {
    if (disposed) return;
    stop();
    disposed = true;
    ro.disconnect();
    window.removeEventListener('resize', applySize);
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    frameFns.clear(); resizeFns.clear(); anchors.clear(); lostFns.clear();
    disposeObject(current.scene);
    for (const t of tracked) { try { if (t && typeof t.disposeShared === 'function') t.disposeShared(); else disposeThing(t); } catch (err) { console.error(err); } }
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch { /* already lost */ }
    canvas.remove();
  }

  applySize();
  return {
    THREE,
    tier,
    knobs,
    renderer,
    canvas,
    get size() { return size; },
    get lost() { return lost; },
    get disposed() { return disposed; },
    get host() { return host; },
    scope,
    view,
    mount,
    start,
    stop,
    renderOnce: () => drawFrame(0),
    track(...things) { for (const t of things) if (t) tracked.add(t); return things[0]; },
    pick,
    toScreen,
    dispose,
  };
}
