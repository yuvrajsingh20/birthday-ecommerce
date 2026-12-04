/**
 * Look-dev for the Pitaara box world. /dev/box.html?view=lock|top|side&name=..&from=..&age=23&n=4|6&gl=high
 * Not served in production. window.__done is set once the first frames are drawn.
 */
import { createStage } from '../js/three/stage.js';
import { createWorld } from '../js/box/world.js';
import { createBox } from '../js/box/rig.js';
import { createTie } from '../js/box/thread.js';
import { createLabel, createTag } from '../js/box/label.js';
import { createNumberLock } from '../js/three/parts/numlock.js';
import { createCameraRig } from '../js/box/frame.js';

const q = new URLSearchParams(location.search);
const stage = await createStage(document.getElementById('host'), { tier: q.get('gl') || undefined });
const s = stage.scope();
const T = s.THREE;
const world = createWorld(T, s.renderer, { tier: stage.tier, set: q.get('set') === 'bench' ? 'bench' : 'room' });
const { scene, camera, kit } = world;
// QA: draw calls and triangles of the last frame (shadow pass included)
window.__info = () => ({ calls: s.renderer.info.render.calls, triangles: s.renderer.info.render.triangles });

const box = createBox(T, kit);
scene.add(box.object);
const tie = createTie(T, box, { crossX: 0.22, crossZ: -0.2 });
box.object.add(tie.object);

const og = q.get('view') === 'og';
const name = og ? 'Happy Birthday' : (q.get('name') || 'Ananya');
// the link preview never shows a name: the label just says Happy Birthday
const label = await createLabel(T, kit, { name, forLine: og ? '' : (q.get('lang') === 'hi' ? 'के लिए' : 'FOR'), forPos: q.get('lang') === 'hi' ? 'after' : 'before', stamp: og || q.get('age') === 'none' ? '' : `turning ${q.get('age') || 23}`, width: 0.56, depth: 0.32 });
label.object.position.set(-0.17, box.lidTop + 0.0015, 0.2);
label.object.rotation.y = 0.025;
box.object.add(label.object);

const tag = await createTag(T, kit, { text: og ? '' : `from ${q.get('from') || 'Rahul'}` });
tag.object.position.set(0.37, box.lidTop + 0.004, 0.06);
tag.object.rotation.y = -1.25;
tag.object.rotation.z = 0.04;
box.object.add(tag.object);

const lock = await createNumberLock(T, { digits: Number(q.get('n') || 4), envMap: kit.env });
lock.object.scale.setScalar(0.3);
// hangs on the string that runs down the front face, dials toward the viewer
// the shackle closes round the string where it bends over the lid's front edge; the body hangs in front
lock.object.position.set(tie.frontDrop.x + 0.01, box.lidTop - 0.255, box.lidSize / 2 + 0.06);
lock.object.rotation.set(-0.1, 0.02, 0.05);
box.object.add(lock.object);

// ?open=N: the lid comes off and N wall layers fall open (animated with ?anim=1)
const openN = Number(q.get('open') || 0);
if (openN > 0) {
  box.lid.position.set(-1.5, box.lidSkirt, 0.6);
  box.lid.rotation.set(Math.PI, 0.35, 0); // lying lining-up beside the box
  world.setWindow(0);
  tie.object.visible = false;
  lock.object.position.set(1.0, 0.15, 0.9);
  lock.object.rotation.set(-Math.PI / 2 + 0.05, 0.4, 0);
  label.object.visible = false;
  tag.object.visible = false;
  if (q.get('anim') === '1') {
    (async () => {
      for (let L = 0; L < openN; L++) {
        await box.drop(L, { stagger: L === 1 ? 140 : 90, gravity: L === 1 ? 14 : 26, damping: L === 1 ? 1.4 : 0.6, onLand: (side, layer, impact) => console.log('land', layer, side, impact.toFixed(2)) });
      }
    })();
  } else for (let L = 0; L < openN; L++) box.setOpen(L, 1);
}

const views = {
  lock: { pos: [0.95, 2.75, 2.85], look: [0.02, 0.78, 0.12], fov: 30 },
  top: { pos: [0.3, 3.4, 1.2], look: [0, 0.9, 0], fov: 30 },
  side: { pos: [3.2, 1.0, 1.6], look: [0, 0.55, 0], fov: 30 },
  open: { pos: [0.4, 4.2, 3.6], look: [0, 0.2, 0.2], fov: 32 },
  og: { pos: [0.95, 1.95, 2.05], look: [0.08, 0.78, 0.18], fov: 30 },
};
const v = views[q.get('view') || 'lock'];
camera.position.set(...v.pos);
camera.fov = v.fov;
camera.lookAt(new T.Vector3(...v.look));
let rig = null;
if (q.get('safe')) {
  // ?safe=phone: the subject fits above a DOM panel covering the bottom 46% (the PIN UI)
  rig = createCameraRig(T, camera);
  rig.frame({ center: new T.Vector3(0.05, 0.72, 0.12), radius: 0.95, dir: new T.Vector3(0.3, 0.75, 0.8), safe: (sz) => ({ top: 56, bottom: Math.round(sz.h * 0.46), left: 8, right: 8 }) }, { cut: true });
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:46%;background:rgba(242,232,213,0.92);border-top:2px solid #B8361F;z-index:2';
  document.body.appendChild(panel);
}
s.view(scene, camera);
s.onFrame((dt) => { world.update(dt); lock.update(dt); box.update(dt); if (rig) { rig.update(dt, s.size); world.fogFor(rig.distance); } });
s.start();
if (q.get('pin')) setTimeout(() => lock.setDigits(q.get('pin')), 300);
setTimeout(() => { window.__done = true; window.__times = rig ? { dist: rig.distance, c: rig.center.toArray(), cam: camera.position.toArray(), size: { ...s.size }, view: camera.view } : null; }, 2400);
