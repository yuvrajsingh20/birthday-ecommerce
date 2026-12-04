/**
 * A brass number lock (the "number wala taala"): a brushed brass body with an engraved border,
 * 4 or 6 printed dials and a shackle. The recipient's PIN is typed in the DOM; the dials follow.
 *
 *   const lock = await createNumberLock(THREE, { digits: 4, envMap, onClick: () => audio.sfx('ratchet') });
 *   scene.add(lock.object);
 *   lock.setDigit(0, 7);          // roll dial 0 forward to 7 (always rolls forward, like a thumb)
 *   lock.setDigit(1, BLANK);      // the dot face (PIN hidden)
 *   lock.reset();                 // every dial rolls on to 0
 *   lock.jerk();                  // wrong PIN: shackle tugs against its stop, the body shakes
 *   await lock.open();            // right PIN: the shackle springs up and swings aside
 *   await lock.close();           // the shackle swings back over its hole, drops and seats (clunk)
 *   lock.update(dt) -> moving     // call each frame while anything moves
 *   lock.dials[i]                 // Object3D per dial (anchor DOM to it)
 *
 * Units: the body is about 1 unit tall; scale lock.object to fit. Origin at the body's centre.
 */
import { RoundedBoxGeometry } from '../three.js';
import { makeCanvas, brushedCanvas, toTexture } from '../canvas-tex.js';
import { ensureFont } from '../text.js';
import { makeRandom } from '../random.js';

export const BLANK = 10;
const FACES = 11; // 0-9 and a dot
const STEP = (Math.PI * 2) / FACES;

const DIGIT_FONT = '"Eczar", "Mukta", "Tiro Devanagari Hindi", Georgia, serif';

async function dialCanvas() {
  await ensureFont(`700 80px ${DIGIT_FONT}`, '0123456789');
  const W = 1024;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);
  // brass base with a faint brushed streak
  ctx.fillStyle = '#c9a659';
  ctx.fillRect(0, 0, W, H);
  const brush = brushedCanvas({ size: 128, base: 'rgba(0,0,0,0)', streaks: 260, strength: 0.25, rand: makeRandom(23) });
  for (let x = 0; x < W; x += 128) ctx.drawImage(brush, x, 0);
  const slot = W / FACES;
  for (let k = 0; k < FACES; k++) {
    const cx = slot * (k + 0.5);
    // engraved separators between faces
    ctx.fillStyle = 'rgba(60,40,10,0.55)';
    ctx.fillRect(Math.round(slot * k) - 1, 0, 2, H);
    ctx.fillStyle = 'rgba(255,240,200,0.35)';
    ctx.fillRect(Math.round(slot * k) + 1, 0, 1, H);
    // the glyph, rotated so it reads upright on the horizontal dial (see header of this file)
    ctx.save();
    ctx.translate(cx, H / 2);
    ctx.rotate(Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (k === BLANK) {
      ctx.fillStyle = '#231a12';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.font = `700 74px ${DIGIT_FONT}`;
      // printed enamel: dark ink with a hairline highlight below (light from above)
      ctx.fillStyle = 'rgba(255,236,190,0.5)';
      ctx.fillText(String(k), 0, 2.5);
      ctx.fillStyle = '#1f160e';
      ctx.fillText(String(k), 0, 0);
    }
    ctx.restore();
  }
  // knurled rims along both edges (the dial's sides in world space)
  for (let x = 0; x < W; x += 6) {
    ctx.fillStyle = 'rgba(70,48,14,0.5)';
    ctx.fillRect(x, 0, 3, 10);
    ctx.fillRect(x, H - 10, 3, 10);
  }
  return canvas;
}

function bodyBumpCanvas() {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S);
  ctx.drawImage(brushedCanvas({ size: S, base: '#808080', streaks: 500, strength: 0.06, rand: makeRandom(29) }), 0, 0);
  // engraved border groove, inset from the edges
  ctx.strokeStyle = '#3a3a3a';
  ctx.lineWidth = 5;
  const r = 22;
  const p = 20;
  ctx.beginPath();
  ctx.moveTo(p + r, p); ctx.lineTo(S - p - r, p); ctx.quadraticCurveTo(S - p, p, S - p, p + r);
  ctx.lineTo(S - p, S - p - r); ctx.quadraticCurveTo(S - p, S - p, S - p - r, S - p);
  ctx.lineTo(p + r, S - p); ctx.quadraticCurveTo(p, S - p, p, S - p - r);
  ctx.lineTo(p, p + r); ctx.quadraticCurveTo(p, p, p + r, p);
  ctx.stroke();
  return canvas;
}

export async function createNumberLock(THREE, { digits = 4, envMap = null, onClick = null, onClunk = null, seed = 1 } = {}) {
  const n = digits === 6 ? 6 : 4;
  const rand = makeRandom(seed * 7349);
  const dialR = n === 6 ? 0.135 : 0.16;
  const dialW = n === 6 ? 0.112 : 0.15;
  const gap = 0.026;
  const rowW = n * dialW + (n - 1) * gap;
  const W = rowW + 0.26;
  const H = 1.0;
  const D = 0.34;

  const brassColor = new THREE.Color('#b38c45');
  const brushed = toTexture(THREE, brushedCanvas({ size: 256, base: '#6e6e6e', streaks: 700, strength: 0.07, rand: makeRandom(31) }), { srgb: false, repeat: [1, 1] });
  const bump = toTexture(THREE, bodyBumpCanvas(), { srgb: false, wrap: false });
  const brass = new THREE.MeshStandardMaterial({ color: brassColor, metalness: 1, roughness: 0.36, roughnessMap: brushed, envMap, envMapIntensity: 0.9 });
  const brassBody = new THREE.MeshStandardMaterial({ color: brassColor, metalness: 1, roughness: 0.34, roughnessMap: brushed, bumpMap: bump, bumpScale: 1.4, envMap, envMapIntensity: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: '#c9c3b6', metalness: 1, roughness: 0.28, envMap, envMapIntensity: 1 });
  const recessMat = new THREE.MeshStandardMaterial({ color: '#2a2016', metalness: 0.6, roughness: 0.6, envMap, envMapIntensity: 0.4 });

  const object = new THREE.Group();
  object.name = 'numlock';

  // body
  const bodyGeo = new RoundedBoxGeometry(W, H, D, 5, 0.085);
  const body = new THREE.Mesh(bodyGeo, brassBody);
  body.castShadow = true;
  body.receiveShadow = true;
  const bodyGroup = new THREE.Group();
  bodyGroup.add(body);
  object.add(bodyGroup);

  // recess the dials sit in
  const recess = new THREE.Mesh(new THREE.BoxGeometry(rowW + 0.07, dialR * 1.55, 0.02), recessMat);
  recess.position.set(0, -0.04, D / 2 + 0.002);
  bodyGroup.add(recess);

  // dials: cylinders turned to lie along x, spun about x by a parent
  const dialTex = toTexture(THREE, await dialCanvas(), { wrap: false });
  dialTex.anisotropy = 8;
  const dialSide = new THREE.MeshStandardMaterial({ map: dialTex, metalness: 0.85, roughness: 0.38, envMap, envMapIntensity: 0.8 });
  const dialGeo = new THREE.CylinderGeometry(dialR, dialR, dialW, 44, 1);
  dialGeo.rotateZ(Math.PI / 2);
  const dials = [];
  const state = [];
  for (let i = 0; i < n; i++) {
    const holder = new THREE.Group();
    holder.position.set(-rowW / 2 + dialW / 2 + i * (dialW + gap), -0.04, D / 2 - dialR + 0.075);
    const dial = new THREE.Mesh(dialGeo, [dialSide, brass, brass]);
    dial.castShadow = false; // the dials sit in the body's window: their shadow falls inside its own
    holder.add(dial);
    bodyGroup.add(holder);
    dials.push(holder);
    const start = (rand.int(0, 9)) * STEP; // dials sit at a random number until typed (seeded)
    holder.rotation.x = start;
    state.push({ angle: start, target: start, vel: 0, lastFace: Math.round(start / STEP) });
  }

  // shackle: two legs and an arc, as one tube
  const legX = W / 2 - 0.2;
  const shR = 0.062;
  const top = H / 2 + 0.36;
  const path = new THREE.CurvePath();
  // the left leg is longer: it stays in the body when the shackle lifts, and the shackle pivots on it
  path.add(new THREE.LineCurve3(new THREE.Vector3(-legX, H / 2 - 0.34, 0), new THREE.Vector3(-legX, top - legX, 0)));
  const arc = new THREE.EllipseCurve(0, top - legX, legX, legX, Math.PI, 0, true);
  const arcPts = arc.getPoints(32).map((p) => new THREE.Vector3(p.x, p.y, 0));
  path.add(new THREE.CatmullRomCurve3(arcPts));
  path.add(new THREE.LineCurve3(new THREE.Vector3(legX, top - legX, 0), new THREE.Vector3(legX, H / 2 - 0.12, 0)));
  const shackleGeo = new THREE.TubeGeometry(path, 96, shR, 14, false);
  const shackle = new THREE.Mesh(shackleGeo, steel);
  shackle.castShadow = true;
  // pivot on the left leg so it can swing open
  const shPivot = new THREE.Group();
  shPivot.position.set(-legX, 0, 0);
  shackle.position.set(legX, 0, 0);
  shPivot.add(shackle);
  object.add(shPivot);

  const sh = { lift: 0, liftTarget: 0, liftVel: 0, swing: 0, swingTarget: 0, swingVel: 0 };
  const shake = { t: 0, amp: 0 };
  let resolveOpen = null;
  let closing = null; // { resolve, dropping, clunked }
  let lastClick = 0;

  function faceAngle(face) { return face * STEP; }

  function rollTo(i, face) {
    const s = state[i];
    const want = faceAngle(face);
    // always forward (increasing angle), at least to the next equivalent of `want`
    let target = s.target - (s.target % (Math.PI * 2)) + want;
    while (target < s.target - 1e-4) target += Math.PI * 2;
    s.target = target;
  }

  return {
    object,
    dials,
    digits: n,
    setDigit(i, d) {
      if (i < 0 || i >= n) return;
      rollTo(i, d === BLANK ? BLANK : Math.max(0, Math.min(9, d | 0)));
    },
    setDigits(str, { hidden = false } = {}) {
      for (let i = 0; i < n; i++) {
        const ch = String(str || '')[i];
        if (ch === undefined) continue;
        this.setDigit(i, hidden ? BLANK : Number(ch));
      }
    },
    reset() { for (let i = 0; i < n; i++) rollTo(i, 0); },
    jerk() {
      sh.liftVel += 1.6; // a tug against the stop
      shake.t = 0; shake.amp = 0.05;
      if (onClunk) onClunk(false);
    },
    open() {
      sh.liftTarget = 0.2;
      sh.liftVel += 2.2;
      sh.swingTarget = 1.05;
      if (onClunk) onClunk(true);
      return new Promise((r) => { resolveOpen = r; setTimeout(() => { if (resolveOpen) { resolveOpen(); resolveOpen = null; } }, 1200); });
    },
    /**
     * Shut the shackle: it swings back over its hole, then drops and seats with a clunk (the builder's
     * 'snaps shut' once the PIN is complete). Resolves when seated (or after 1.4 s whatever happens).
     */
    close() {
      if (closing) { const c = closing; closing = null; c.resolve(); }
      sh.swingTarget = 0;
      sh.liftTarget = Math.max(sh.lift, 0.2);
      return new Promise((resolve) => {
        const me = { resolve, dropping: false, clunked: false };
        closing = me;
        setTimeout(() => {
          if (closing !== me) return;
          closing = null;
          sh.lift = sh.liftTarget = 0; sh.swing = sh.swingTarget = 0; sh.liftVel = sh.swingVel = 0;
          shPivot.position.y = 0; shPivot.rotation.y = 0;
          resolve();
        }, 1400);
      });
    },
    /** Snap to a state without animation (reduced motion / restoring). */
    snap({ face = null, open = false } = {}) {
      if (closing) { const c = closing; closing = null; c.resolve(); }
      for (const s of state) { if (face !== null) s.angle = s.target = faceAngle(face); s.vel = 0; }
      dials.forEach((d, i) => { d.rotation.x = state[i].angle; });
      sh.lift = sh.liftTarget = open ? 0.2 : 0; sh.swing = sh.swingTarget = open ? 1.05 : 0; sh.liftVel = sh.swingVel = 0;
      shPivot.position.y = sh.lift; shPivot.rotation.y = -sh.swing;
    },
    update(dt) {
      let moving = false;
      const now = performance.now();
      for (let i = 0; i < n; i++) {
        const s = state[i];
        const k = 220;
        const c = 2 * Math.sqrt(k) * 0.62; // a little bounce into each detent
        const acc = k * (s.target - s.angle) - c * s.vel;
        s.vel += acc * dt;
        s.angle += s.vel * dt;
        if (Math.abs(s.target - s.angle) < 1e-4 && Math.abs(s.vel) < 1e-3) { s.angle = s.target; s.vel = 0; } else moving = true;
        dials[i].rotation.x = s.angle;
        const face = Math.floor(s.angle / STEP + 0.5);
        if (face !== s.lastFace) {
          s.lastFace = face;
          if (onClick && now - lastClick > 28) { lastClick = now; onClick(i); }
        }
      }
      // closing: once the shackle has swung back over its hole, let it drop
      if (closing && !closing.dropping && Math.abs(sh.swing) < 0.04 && Math.abs(sh.swingVel) < 0.6) {
        closing.dropping = true;
        sh.liftTarget = 0;
        sh.liftVel -= 1.4;
      }
      // shackle: lift spring (stiff), swing spring (softer)
      const lk = 260; const lc = 2 * Math.sqrt(lk) * 0.5;
      sh.liftVel += (lk * (sh.liftTarget - sh.lift) - lc * sh.liftVel) * dt;
      sh.lift += sh.liftVel * dt;
      if (sh.liftTarget === 0 && sh.lift < 0) {
        sh.lift = 0; sh.liftVel = -sh.liftVel * 0.3; // seated: bounce off the body
        if (closing && closing.dropping && !closing.clunked) { closing.clunked = true; if (onClunk) onClunk(false); }
      }
      // a hand pushes it shut: no swinging past the hole on the way back
      const sk = closing ? 90 : 60; const sc = 2 * Math.sqrt(sk) * (closing ? 1 : 0.45);
      if (sh.lift > 0.14 || sh.swingTarget === 0) {
        sh.swingVel += (sk * (sh.swingTarget - sh.swing) - sc * sh.swingVel) * dt;
        sh.swing += sh.swingVel * dt;
      }
      shPivot.position.y = sh.lift;
      shPivot.rotation.y = -sh.swing;
      if (closing && closing.clunked && Math.abs(sh.swing) < 0.01 && sh.lift < 0.002 && Math.abs(sh.liftVel) < 0.05) {
        const c = closing; closing = null; c.resolve(); // seated: done (the springs settle the last mm)
      }
      if (Math.abs(sh.liftVel) > 1e-3 || Math.abs(sh.swingVel) > 1e-3) moving = true;
      else if (resolveOpen && sh.liftTarget > 0) { resolveOpen(); resolveOpen = null; }
      else if (closing && closing.dropping) { const c = closing; closing = null; c.resolve(); }
      // body shake on a wrong PIN
      if (shake.amp > 0) {
        shake.t += dt;
        const a = shake.amp * Math.exp(-shake.t * 9) * Math.sin(shake.t * 46);
        bodyGroup.rotation.z = a;
        if (shake.t > 0.6) { shake.amp = 0; bodyGroup.rotation.z = 0; } else moving = true;
      }
      return moving;
    },
  };
}
