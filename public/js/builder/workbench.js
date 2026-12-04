/**
 * The workbench (spec §3.1–§3.4, the "See it" ghost of §3.7, §6.10): the sender makes the box live
 * while filling the form. ONE WebGL stage for the whole session, in the panel (desktop) or the phone
 * band (`.wb-host`), drawing the film's own box modules (box/film-world.js with set 'bench': a green
 * cutting mat, a steel ruler, a cedar pencil, daylight). Every keystroke lands in a material: pencil
 * then sindoor ink on the lid label, Kalam on the 'from' tag, a rubber stamp, the brass lock's dials.
 *
 *   const wb = mountWorkbench(shell.wbHost, { getDraft, onDraftChange, getStep, isValid, photos, shell });
 *   wb.refresh()          after every render of the step (main.js refresh): follows the step and validity
 *   wb.craft(el, { ms })  crafting loader: the canvas goes full screen into `el`, the closed, tied box,
 *                         one slow 20° arc and the bow tightening, for `ms`
 *   wb.veilColor          the room colour to veil to before the hand-over
 *   wb.handOver() -> stage | null   the preview takes the stage: the bench world goes (the kit stays);
 *                         main.js builds the room world on it: makePageWorld(gift, { stage })
 *   wb.resume()           back to edit: the canvas returns to .wb-host and the bench world is rebuilt
 *   wb.pause(on)          a sheet (checkout, share) covers it: no frames meanwhile
 *   wb.destroy()          the builder is gone (the sealed screen): frees the stage
 *   wb.mode               'pending' | '3d' | '2d'
 *
 * Rendering is on demand: renderOnce() after a debounced input (60 ms names, 150 ms letter/secret),
 * the loop only while something moves. 30 fps cap on low/mid tiers (60 on high), DPR at most 1.5, 1.25
 * while the on-screen keyboard is up. On phones the band collapses while typing (shell.js): the canvas
 * is never resized for it, the camera reframes into the visible 96 px through the safe rect.
 *
 * No WebGL2 (use3d() false, ?gl=off) or a stage that fails: the panel/band shows the 2D label painter
 * (box/label.js paintLabel) and the 'from' tag on a kraft tile, live with the names, the gold foil and
 * the pet name. "See it" then opens the extras row's own paper note in words (extras.js).
 *
 * ---------------------------------------------------------------- extending it (package E2)
 * The bench (`b`, one per 3D world) is handed to small per-step handlers, ghost previews and extras:
 *
 *   registerBenchStep(n, handler)  handler = {
 *     pose      the box state of the step: 'closed' | 'open' (lid off, outer + jaali walls down) |
 *               'tied'; inner: inner walls folded down, by side (0 S/front, 1 E, 2 N/back, 3 W)
 *     inner     e.g. [2, 1] for step 4
 *     shot(b, field)      camera shot { center, radius, dir } for the step / the focused field (data-wb)
 *     enter(b, from)      the step became current (b.posed resolves once the box reached the pose)
 *     sync(b, d, why)     the draft changed (debounced; why: Set of 'names'|'letter'|'secret'|'pin'|
 *                         'addOns'|'lang'|'reasons'|'cake'|'photos'|'step')
 *     valid(b, on, { first })  the step's isValid() flipped: blank-until-valid ink lands (first: the
 *                         initial paint, no sound)
 *     blur(b, field)      one of its fields lost focus;  leave(b, to)  no longer current
 *   }
 *   registerGhost(id, { step, shot(b), show(b, { live }) -> Promise<hide()> })   "See it": a 45 %
 *                       ghost; live() turns false once the preview is over (skip late camera moves)
 *   registerExtra(id, { step, value(d), apply(b, value, { animate, prev }) })   ticking builds it in
 *
 *   b.fw, b.THREE, b.kit, b.box, b.label, b.tag, b.tie, b.scope, b.reduced, b.step, b.field,
 *   b.draft(), b.frame(shot, opts), b.reframe(opts), b.render(), b.wake(), b.tween(opts), b.sfx(n, o),
 *   b.haptic(kind), b.keep(name, part), b.lidExtras() -> Promise<box/lid.js extras>,
 *   b.labelPoint(u, v) -> world point on the label, b.posed, b.photos (builder/photos.js manager),
 *   b.inBand() -> true while the canvas is the phone band (a small, very wide window: tighter shots)
 *
 * A move of the box (doMove) must stop touching the box once its AbortSignal aborts: snapPose() (crafting,
 * the first build) settles every wall at once and bumps b.poseRun, after which nothing in flight may
 * write b.phys again.
 *
 * User text reaches the 3D only through canvas fillText (box/label.js painters) and the DOM only as
 * textContent. Every random-looking thing is seeded (the sender and the recipient see the same box).
 */
import { h, prefersReducedMotion, cleanName, toAsciiDigits, sleep, abortError } from '../core/dom.js';
import { t, tIn, register, onLangChange } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { haptic } from '../core/haptics.js';
import { onKeyboard, keyboard } from '../core/viewport.js';
import { icon, openModal } from '../core/ui.js';
import { cleanAddOnText, hasAddOnText } from '../core/store.js';
import { use3d } from '../film/scenes/index.js';
import { webglSupport, TIERS } from '../three/support.js';
import { tween, EASE } from '../three/motion.js';
import { makeCanvas, paperCanvas, deckleMask } from '../three/canvas-tex.js';
import { makeRandom } from '../three/random.js';
import { ensureFont } from '../three/text.js';
import { FONTS, paintLabel, paintTag, labelFonts, stampText, paintNameMask, labelLayout } from '../box/label.js';
import { PALETTE } from '../box/tex.js';
import strings from '../i18n/workbench.js';
import boxStrings from '../i18n/box.js';

register(strings);
register(boxStrings);

const BLANK = 10;                                  // three/parts/numlock.js BLANK (the dot face)
const PENCIL = 'rgba(110,106,100,0.72)';           // graphite #6E6A64 at 70 %
const ROOM = '#21150E';                            // the film's room colour (the hand-over veil)
const HALF_PI = Math.PI / 2;
const DEG = Math.PI / 180;
const PREVIEW_MS = 2500;

/* ================================================================ draft helpers */
const firstName = (s) => cleanName(s).split(' ')[0] || '';
function ageText(d) {
  const a = String(d.age || '');
  if (!a) return '';
  const n = Number(a);
  return Number.isInteger(n) && n >= 1 && n <= 120 ? String(n) : '';
}
const ageOk = (d) => !d.age || !!ageText(d);
/** Step 1's part (label, tag) is printed once both names are there and the age is valid or empty. */
export const step1Valid = (d) => Boolean(cleanName(d.recipient) && cleanName(d.sender) && ageOk(d));
const pinLen = (d) => (d.pinLength === 6 ? 6 : 4);
const pinComplete = (d) => new RegExp(`^\\d{${pinLen(d)}}$`).test(d.pin || '');
/** Step 6's part (the lock) shuts once the PIN is complete and the hint doesn't give it away. */
export function step6Valid(d) {
  if (!pinComplete(d)) return false;
  return !(d.hint && toAsciiDigits(d.hint).replace(/\D/g, '').includes(d.pin));
}
const petText = (d) => {
  const v = d.addOns && d.addOns['pet-name'];
  return typeof v === 'string' && hasAddOnText(v) ? cleanAddOnText(v) : '';
};
const foilOn = (d) => Boolean(d.addOns && d.addOns['gold-foil-name'] === true);

/** Words printed ON the box, in the GIFT's language (i18n/box.js). Names are never translated. */
function wordsFor(lang) {
  const l = lang === 'hi' ? 'hi' : 'en';
  return {
    lang: l,
    for: tIn(l, 'box.for'),
    forPos: l === 'hi' ? 'after' : 'before',
    turning: (n) => tIn(l, 'box.turning', { n }),
    from: (name) => tIn(l, 'box.from', { name }),
    aka: (pet) => tIn(l, 'box.aka', { pet }),
  };
}

/* ================================================================ registries (E2 extends these) */
const STEP_HANDLERS = {};
const GHOSTS = {};
const EXTRAS = {};
export function registerBenchStep(n, handler) { STEP_HANDLERS[n] = { ...(STEP_HANDLERS[n] || {}), ...handler }; }
export function registerGhost(id, def) { GHOSTS[id] = def; }
export function registerExtra(id, def) { EXTRAS[id] = def; }

/* ================================================================ camera shots
   { center, radius, dir } in world units (the box stands on the origin, 1 unit = 10 cm). Every shot is
   fitted into the safe rect of wherever the canvas is (panel, band, crafting screen, peek sheet). */
function V(b, x, y, z) { return new b.THREE.Vector3(x, y, z); }
function worldOn(b, obj, x = 0, y = 0, z = 0) {
  obj.updateWorldMatrix(true, false);
  return V(b, x, y, z).applyMatrix4(obj.matrixWorld);
}
const SHOTS = {
  /** Step 1: the closed box on the mat, a 3/4 view close on the lid. The phone band (390x160, very
   *  wide) gets the lid's label and tag only, so the name on the label reads at rest. */
  lid: (b) => (b.inBand()
    ? { center: V(b, 0.07, 1.02, 0.15), radius: 0.3, dir: V(b, 0.26, 0.95, 0.68) }
    : { center: V(b, 0.02, 0.9, 0.12), radius: 0.6, dir: V(b, 0.42, 0.88, 0.86) }),
  /** The label, top-down (name, age). */
  label: (b) => ({ center: b.labelPoint(0.5, 0.5), radius: 0.3, dir: V(b, 0.06, 1, 0.4) }),
  /**
   * The 'from' tag (the sender's name is written on it), seen so its words run across the screen: it
   * lies turned on the lid (yaw -1.25), so the camera looks down from the side of its words' baseline.
   * The tag's own -z is the top of its words (box/label.js: the canvas top is the plane's -z).
   */
  tag: (b) => {
    const o = b.tag.object;
    const q = new b.THREE.Quaternion();
    o.updateWorldMatrix(true, false);
    o.getWorldQuaternion(q);
    const up = V(b, 0, 0, -1).applyQuaternion(q).setY(0).normalize();
    // the band's 96-160 px window: the tag alone, its words at least ~14 px tall
    return { center: worldOn(b, o, 0.02, 0, 0), radius: b.inBand() ? 0.085 : 0.17, dir: up.multiplyScalar(-0.42).add(V(b, 0, 1, 0)) };
  },
  /** The lower half of the label (the pet name is stamped under the name, or beside के लिए). */
  labelLow: (b) => ({ center: b.labelPoint(0.5, 0.7), radius: 0.25, dir: V(b, 0.05, 1, 0.42) }),
  /** Steps 2-5 placeholders (E2 tunes them with the parts): high over the open box's centre. */
  open: (b) => ({ center: V(b, -0.05, 0.3, 0.12), radius: 1.18, dir: V(b, 0.16, 1, 0.5) }),
  north: (b) => ({ center: V(b, 0, 0.18, -0.55), radius: 0.88, dir: V(b, 0.05, 1.25, 0.8) }),
  east: (b) => ({ center: V(b, 0.55, 0.25, 0), radius: 0.95, dir: V(b, 0.92, 0.85, 0.62) }),
  south: (b) => ({ center: V(b, 0, 0.12, 0.62), radius: 0.8, dir: V(b, 0.06, 1.3, 0.62) }),
  /** Step 6: the closed, tied box, close on the lid, label, bow and lock (like the lock screen). */
  tied: (b) => ({ center: V(b, 0.05, 0.8, 0.24), radius: 0.7, dir: V(b, 0.3, 0.84, 0.78) }),
  /** The brass lock (PIN and hint). */
  lock: (b) => ({ center: b.lockPart ? worldOn(b, b.lockPart.object, 0, 0.05, 0) : V(b, 0.23, 0.78, 0.6), radius: 0.2, dir: V(b, 0.14, 0.34, 1) }),
  /** Crafting: the whole finished box, from the front right; `yaw` turns the view about the box. */
  craft: (b, yaw = 0) => {
    const dir = V(b, 0.32, 0.62, 0.86).applyAxisAngle(V(b, 0, 1, 0), yaw);
    return { center: V(b, 0.04, 0.6, 0.14), radius: 0.88, dir };
  },
};

/* ================================================================ the lid's places
   on: seated on the box. held: lifted off and held up beside the box (an off-frame hand) while the walls
   fold. lean: lining-up, propped on the inner west wall's top edge (that wall stays up in the builder:
   its door is the recipient's surprise), its far edge on the open west walls. Rotations are about z only. */
const LEAN_ANGLE = 30 * DEG; // the lid's plane, from the mat
function lidPose(b, where) {
  if (where === 'on') return { pos: b.box.lidRest.position.clone(), rz: 0 };
  if (where === 'held') return { pos: V(b, -0.78, 1.42, 0.02), rz: -68 * DEG };
  // lean: the top face (now underneath) touches the wall's top outer edge C just inside its upper edge
  const a = LEAN_ANGLE;
  const n = V(b, Math.sin(a), -Math.cos(a), 0);            // top-face normal: down and toward the box
  const w = V(b, Math.cos(a), Math.sin(a), 0);             // up the slope, toward the box
  const half = b.box.lidSize / 2;
  const inset = (b.box.board + 0.012) * 2;
  const C = V(b, -(b.box.size / 2 - inset), b.box.board * 3 + b.box.height * 0.5 + 0.004, 0.02);
  const T = C.clone().addScaledVector(w, -(half - 0.03));  // centre of the top face
  const pos = T.addScaledVector(n, -b.box.lidSkirt);       // the lid group's origin (the skirt's rim)
  return { pos, rz: a - Math.PI };
}

/* ================================================================ small 3D helpers */
/** Scale a mesh of the tie (box-local geometry) about a box-local point (the bow grows out of the knot). */
function scaleAbout(mesh, p, s) {
  mesh.scale.setScalar(s);
  mesh.position.set(p.x * (1 - s), p.y * (1 - s), p.z * (1 - s));
}
/** Free a part's own geometry, materials and textures (never the kit's shared ones). */
function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (!m || (m.userData && m.userData.shared)) continue;
      for (const k of Object.keys(m)) { const v = m[k]; if (v && v.isTexture && !(v.userData && v.userData.shared)) v.dispose(); }
      m.dispose();
    }
  });
  root.removeFromParent();
}

/* ================================================================ the steps (handlers)
   Step 1 and 6 are complete here. Steps 2-5 open the box to their state and frame it; package E2 adds
   the parts (box/parts/cake.js, balloons.js, foil-balloons.js, flipstand.js, inland.js) in the marked
   handlers below, through the same hooks. */
registerBenchStep(1, {
  pose: 'closed',
  inner: [],
  shot(b, field) {
    if (field === 'to' || field === 'age') return SHOTS.label(b);
    if (field === 'from') return SHOTS.tag(b);
    if (field === 'pet') return SHOTS.labelLow(b);
    return SHOTS.lid(b);
  },
  blur(b, field) {
    if (field === 'age') stampAge(b);
    if (field === 'pet') stampAka(b);
  },
  leave(b) { settleStamps(b); },
});

/* ---- Step 2 · The cake. E2: box/parts/cake.js (setFlavour, setBlank, setAge, setPiped, setTrick,
   demoTrick) sits on the floor of the open box; cake-name / trick-candle as registerExtra/registerGhost. */
registerBenchStep(2, {
  pose: 'open',
  inner: [],
  shot: (b) => SHOTS.open(b),
});

/* ---- Step 3 · Balloons. E2: box/parts/balloons.js on the north inner panel (setReasons, focus(i) for
   data-wb reason-0..4, setBlank), foil-balloons.js (setText, inflate) for the foil-balloons extra. */
registerBenchStep(3, {
  pose: 'open',
  inner: [2],
  shot: (b) => SHOTS.north(b),
});

/* ---- Step 4 · Photos. E2: box/parts/flipstand.js on the east inner panel (setPhotos with
   status/progress: the print is the progress bar; showBack(i) for caption-<i>); the lid-photo extra. */
registerBenchStep(4, {
  pose: 'open',
  inner: [2, 1],
  shot: (b) => SHOTS.east(b),
});

/* ---- Step 5 · Letter. E2: box/parts/inland.js in the kraft pocket on the south panel (setText at
   150 ms, setTo, setPetals, setBlank); rose-petals and lid-secret (lid.js secret(), the lining faces
   out on the propped lid). */
registerBenchStep(5, {
  pose: 'open',
  inner: [2, 1, 0],
  shot: (b) => SHOTS.south(b),
});

registerBenchStep(6, {
  pose: 'tied',
  inner: [],
  shot(b, field) {
    if ((field === 'pin' || field === 'hint') && b.lockPart && b.lockPart.object.visible) return SHOTS.lock(b);
    return SHOTS.tied(b);
  },
  sync(b, d) { if (b.phys.tied && !b.tying) syncLock(b, d); },
});

/* ================================================================ extras on the bench (step 1) */
registerExtra('gold-foil-name', {
  step: 1,
  value: (d) => foilOn(d),
  apply: (b, on, { animate }) => applyFoil(b, on, { animate }),
});
registerExtra('pet-name', {
  step: 1,
  value: (d) => petText(d),
  // the aka line is pencilled as typed and stamped on blur (syncLabel / stampAka)
  apply: (b) => { scheduleLabel(b); },
});

registerGhost('gold-foil-name', {
  step: 1,
  shot: (b) => SHOTS.label(b),
  async show(b, { live = () => true } = {}) {
    const lx = await b.lidExtras();
    if (!live()) return null;
    const d = b.draft();
    const w = wordsFor(d.lang);
    // no name typed yet: the foil shows a sample name (in the gift's language); the label stays as it is
    const sample = cleanName(d.recipient) ? '' : tIn(w.lang, 'wb.sampleName');
    if (sample) await ensureFont(`800 120px ${FONTS.display}`, sample);
    if (!live()) return null;
    lx.ghost('gold-foil-name', true); // lid.js: a hashed 45 % clone (its alpha cut lowered to 0.2)
    const m = lx.foilMesh;
    const mask = m && m.material ? m.material.alphaMap : null; // shared with the real decal's material
    if (sample && mask) {
      const { W, H } = b.label.canvasSize;
      const c = makeCanvas(W, H);
      paintNameMask(c.ctx, W, H, { name: sample, forLine: w.for, forPos: w.forPos });
      mask.image = c.canvas;
      mask.needsUpdate = true;
    }
    if (m && !b.reduced) {
      const y0 = 0.002;
      b.tween({ duration: 400, ease: EASE.outCubic, onUpdate: (e) => { if (live()) { m.position.y = y0 + 0.01 * (1 - e); m.scale.setScalar(1.03 - 0.03 * e); } } })
        .then(() => tiltCamera(b, live)).catch(() => {});
    }
    b.render();
    return () => {
      lx.ghost('gold-foil-name', false);
      if (m) { m.position.y = 0.002; m.scale.setScalar(1); }
      if (sample) lx.refreshFoil(); // the decal's mask follows the label's own name again
      b.render();
    };
  },
});
registerGhost('pet-name', {
  step: 1,
  shot: (b) => SHOTS.labelLow(b),
  async show(b) {
    const w = wordsFor(b.draft().lang);
    b.deco.ghostAka = w.aka(tIn(w.lang, 'addon.pet-name.sample'));
    await paintLabel3d(b);
    return () => { b.deco.ghostAka = ''; paintLabel3d(b); };
  },
});

/* ================================================================ step 1: label, tag, stamps */
function labelOptions(b, d) {
  const w = wordsFor(d.lang);
  return {
    name: cleanName(d.recipient),
    forLine: w.for,
    forPos: w.forPos,
    stamp: b.shownStamp.age ? w.turning(b.shownStamp.age) : '',
    aka: b.shownStamp.aka ? w.aka(b.shownStamp.aka) : '',
    nameStyle: b.applied['gold-foil-name'] ? 'none' : 'ink',
    pencil: !step1Valid(d),
  };
}

/** What the label shows right now: stamps, and pencil marks for what is being typed (§3.2 step 1). */
function syncStamps(b, d) {
  const age = ageText(d);
  const pet = petText(d);
  const w = wordsFor(d.lang);
  // the age: pencilled while its field has focus, stamped on blur
  if (b.field === 'age') {
    const typed = String(d.age || '');
    const same = typed === b.stamped.age;
    b.shownStamp.age = same ? b.stamped.age : '';
    b.deco.age = !same && typed ? w.turning(typed) : '';
  } else if (b.pending.age !== null) {
    // the stamp is on its way down: the pencil stays until the ink lands
    b.deco.age = w.turning(b.pending.age);
  } else {
    if (b.stamped.age !== age) b.stamped.age = age; // changed elsewhere (restored, another step): as is
    b.shownStamp.age = b.stamped.age;
    b.deco.age = '';
  }
  // the pet name: "aka Chinu" pencilled under the name while typed, stamped on blur
  if (b.field === 'pet') {
    const same = pet === b.stamped.aka;
    b.shownStamp.aka = same ? b.stamped.aka : '';
    b.deco.aka = !same && pet ? w.aka(pet) : '';
  } else if (b.pending.aka !== null) {
    b.deco.aka = w.aka(b.pending.aka);
  } else {
    if (b.stamped.aka !== pet) b.stamped.aka = pet;
    b.shownStamp.aka = b.stamped.aka;
    b.deco.aka = '';
  }
}

/** Repaint the label (and its pencil marks, ghost and fading ink) if anything it shows changed. */
async function paintLabel3d(b, { force = false } = {}) {
  if (b.disposed) return;
  const d = b.draft();
  syncStamps(b, d);
  const opts = labelOptions(b, d);
  const key = JSON.stringify([opts, b.deco]);
  if (!force && key === b.printed.labelKey) return;
  b.printed.labelKey = key;
  try {
    await b.label.repaint(opts);
  } catch (err) { console.error('[workbench] label', err); return; }
  if (b.disposed) return;
  decorate(b);
  if (b.applied['gold-foil-name'] && b.lx && b.lx.foilOn) { try { await b.lx.refreshFoil(); } catch { /* keep the old mask */ } }
  b.render();
}
let labelTimer = 0;
function scheduleLabel(b, ms = 60) {
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => paintLabel3d(b), ms);
}

/**
 * Marks made on top of the printed label (same canvas, after box/label.js has painted it): the
 * pencilled age and pet name being typed, the "See it" ghost of the pet-name stamp, and the ink of the
 * name fading out under the gold foil.
 */
function decorate(b) {
  const L = b.label.layout;
  if (!L || L === b.decorated) return;
  b.decorated = L;
  const { age, aka, ghostAka, ink } = b.deco;
  if (!age && !aka && !ghostAka && !ink) return;
  const canvas = b.label.texture.image;
  const ctx = canvas.getContext('2d');
  const { W, H } = b.label.canvasSize;
  ctx.save();
  if (age) pencilText(ctx, age, W * 0.76, H * 0.235, { size: Math.round(H * 0.062), angle: -0.07, boxed: true });
  // the aka goes exactly where the stamp will print it (box/label.js labelLayout): under the name, or
  // at the right end of the के लिए row in Hindi
  const spot = (aka || ghostAka) ? akaSpot(b, ctx) : null;
  if (aka) pencilText(ctx, aka, spot.x, spot.y, { size: spot.size, angle: -0.04, align: spot.align });
  if (ghostAka) stampText(ctx, ghostAka, spot.x, spot.y, { family: FONTS.ui, weight: 700, size: spot.size, color: 'rgba(184,54,31,0.5)', angle: -0.04, rand: makeRandom(61), boxed: false, align: spot.align });
  if (ink > 0 && L.name) {
    // the printed name, at `ink` strength, over a label that no longer prints it (the foil goes on)
    const m = b.inkLayer || (b.inkLayer = makeCanvas(W, H));
    const d = b.draft();
    const w = wordsFor(d.lang);
    paintNameMask(m.ctx, W, H, { name: cleanName(d.recipient), forLine: w.for, forPos: w.forPos });
    m.ctx.globalCompositeOperation = 'source-in';
    m.ctx.fillStyle = PALETTE.sindoor;
    m.ctx.fillRect(0, 0, W, H);
    m.ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = ink;
    ctx.drawImage(m.canvas, 0, 0);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  b.label.texture.needsUpdate = true;
}

/**
 * Where the pet-name stamp prints on the label canvas, from the label's own layout (the same call
 * paintLabel makes): { x, y, align: 'left' | 'right', size } in canvas px. `ctx` is only measured with.
 */
function akaSpot(b, ctx) {
  const d = b.draft();
  const w = wordsFor(d.lang);
  const { W, H } = b.label.canvasSize;
  ctx.save();
  const L = labelLayout(ctx, W, H, { name: cleanName(d.recipient), forLine: w.for, forPos: w.forPos, aka: 'aka' });
  ctx.restore();
  return L.aka || { x: W * 0.1, y: H * 0.8, align: 'left', size: Math.round(H * 0.095) };
}

/** Graphite on paper: the stamp's words before the stamp comes down (plain, unspeckled).
 *  align 'left' / 'right': x is where the words start / end (as box/label.js stampText). */
function pencilText(ctx, text, x, y, { size, angle = 0, boxed = false, align = 'center' }) {
  ctx.save();
  ctx.font = `600 ${size}px ${FONTS.ui}`;
  const tw = ctx.measureText(text).width;
  ctx.translate(align === 'left' ? x + tw / 2 : align === 'right' ? x - tw / 2 : x, y);
  ctx.rotate(angle);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PENCIL;
  ctx.fillText(text, 0, size * 0.04);
  if (boxed) {
    ctx.strokeStyle = PENCIL;
    ctx.lineWidth = Math.max(1, size * 0.05);
    ctx.strokeRect(-(tw + size * 0.9) / 2, -size * 0.62, tw + size * 0.9, size * 1.24);
  }
  ctx.restore();
}

/** The 'from' tag: pencil until step 1 is valid, then ink. */
async function paintTag3d(b) {
  const d = b.draft();
  const w = wordsFor(d.lang);
  const from = firstName(d.sender);
  const opts = { text: from ? w.from(from) : '', pencil: !step1Valid(d) };
  const key = JSON.stringify(opts);
  if (key === b.printed.tagKey) return;
  b.printed.tagKey = key;
  try { await b.tag.repaint(opts); } catch (err) { console.error('[workbench] tag', err); return; }
  b.render();
}

/** The rubber stamp comes down onto the label (an off-frame hand). Reduced motion: the ink just appears. */
async function pressStamp(b, u, v, onContact) {
  if (b.reduced || !b.posedOn('closed')) { onContact(); return; }
  if (!b.stampPart) {
    const { createStamp } = await import('../box/parts/stamp.js');
    if (b.disposed) return;
    b.stampPart = b.keep('stamp', createStamp(b.THREE, b.kit));
  }
  const point = b.labelPoint(u, v);
  b.wake();
  const p = b.stampPart.press(point, { onContact, rotate: 0.04 });
  b.pressing = p;
  await p;
  if (b.pressing === p) b.pressing = null;
}

function stampAge(b) {
  const d = b.draft();
  const age = ageText(d);
  if (!age || age === b.stamped.age) {
    if (!d.age) b.stamped.age = '';
    scheduleLabel(b, 0);
    return;
  }
  b.pending.age = age;
  scheduleLabel(b, 0); // the pencil goes; the stamp lands on contact
  pressStamp(b, 0.76, 0.235, () => {
    b.pending.age = null;
    b.stamped.age = age;
    b.sfx('thud');
    b.haptic('land');
    paintLabel3d(b);
  }).catch(() => { b.pending.age = null; b.stamped.age = age; paintLabel3d(b); });
}

function stampAka(b) {
  const pet = petText(b.draft());
  if (!pet || pet === b.stamped.aka) {
    if (!pet) b.stamped.aka = '';
    scheduleLabel(b, 0);
    return;
  }
  b.pending.aka = pet;
  scheduleLabel(b, 0);
  // the stamp comes down on the middle of the words, where the label prints them
  const { W, H } = b.label.canvasSize;
  const m = makeCanvas(8, 8).ctx;
  const spot = akaSpot(b, m);
  m.font = `700 ${spot.size}px ${FONTS.ui}`;
  const half = m.measureText(wordsFor(b.draft().lang).aka(pet)).width / 2;
  const u = (spot.align === 'right' ? spot.x - half : spot.x + half) / W;
  pressStamp(b, Math.min(0.9, Math.max(0.1, u)), spot.y / H, () => {
    b.pending.aka = null;
    b.stamped.aka = pet;
    b.sfx('thud');
    b.haptic('land');
    paintLabel3d(b);
  }).catch(() => { b.pending.aka = null; b.stamped.aka = pet; paintLabel3d(b); });
}

/** Leaving step 1 with something still pencilled: it is printed as it stands, without the stamp's trip. */
function settleStamps(b) {
  const d = b.draft();
  b.stamped.age = ageText(d);
  b.stamped.aka = petText(d);
  scheduleLabel(b, 0);
}

/* ================================================================ gold foil (step 1 extra) */
async function applyFoil(b, on, { animate }) {
  const lx = await b.lidExtras();
  if (b.disposed) return;
  const run = ++b.foilRun;
  // a run this one replaces (a quick tick and untick) may have left its fading ink and its shot behind
  b.deco.ink = 0;
  if (b.extraShot === 'label') b.extraShot = null;
  if (on) {
    if (animate && !b.reduced) {
      // the ink lifts (150 ms), then the foil presses in (400 ms, thup) and a highlight runs across it
      b.frame(SHOTS.label(b), { duration: 700 });
      b.extraShot = 'label';
      for (const ink of [0.66, 0.33]) {
        b.deco.ink = ink;
        await paintLabel3d(b);
        await sleep(50);
        if (run !== b.foilRun) return;
      }
      b.deco.ink = 0;
      await lx.foil(true, { animate: true });
      if (run !== b.foilRun) return;
      b.printed.labelKey = ''; // the label repainted itself ('none'): repaint ours on top
      await paintLabel3d(b);
      b.wake();
      setTimeout(() => { if (run === b.foilRun && !b.disposed) { b.sfx('thup'); b.haptic('tick'); } }, 300);
      await sleep(420);
      const mine = () => run === b.foilRun && !b.disposed;
      if (!mine()) return;
      await tiltCamera(b, mine);
      if (!mine()) return;
      b.extraShot = null;
      b.reframe({ duration: 900 });
    } else {
      await lx.foil(true);
      b.printed.labelKey = '';
      await paintLabel3d(b);
    }
  } else {
    const m = lx.foilMesh;
    if (animate && !b.reduced && m && m.visible) {
      await b.tween({ duration: 220, ease: EASE.inCubic, onUpdate: (e) => { m.position.y = 0.002 + 0.012 * e; m.scale.setScalar(1 + 0.03 * e); } }).catch(() => {});
      if (run !== b.foilRun) return;
    }
    await lx.foil(false);
    if (m) { m.position.y = 0.002; m.scale.setScalar(1); }
    b.printed.labelKey = '';
    await paintLabel3d(b);
  }
  b.render();
}

/** The camera tilts 8° and back, so the light runs across the foil. `live()` false (the tick was
 *  undone, the "See it" preview ended): no further camera move, whoever owns the camera now. */
async function tiltCamera(b, live = () => true) {
  if (b.reduced || b.disposed || !live()) return;
  const base = SHOTS.label(b);
  const axis = V(b, 0, 1, 0).cross(base.dir).normalize();
  const tilted = { ...base, dir: base.dir.clone().normalize().applyAxisAngle(axis, 8 * DEG) };
  await b.frame(tilted, { duration: 520 });
  if (b.disposed || !live()) return;
  await b.frame(base, { duration: 640 });
}

/* ================================================================ step 6: the brass lock */
function lockRest(b) {
  return V(b, b.tie.frontDrop.x + 0.01, b.box.lidTop - 0.255, b.box.lidSize / 2 + 0.06);
}

async function makeLock(b, digits) {
  const { createNumberLock } = await import('../three/parts/numlock.js');
  const lock = await createNumberLock(b.THREE, {
    digits,
    envMap: b.kit.env,
    seed: 3,
    // each typed digit rolls its dial forward: at most 4 clicks per digit, at least 45 ms apart
    onClick: (i) => {
      const c = b.clicks;
      const now = performance.now();
      if (now - c.last < 45 || (c.n[i] || 0) >= 4) return;
      c.n[i] = (c.n[i] || 0) + 1;
      c.last = now;
      b.sfx('ratchet');
    },
    // the shackle seating (close()) clunks on contact; going back to invalid opens it silently
    onClunk: (open) => { if (!b.quietLock) b.sfx('clunk', { open }); },
  });
  lock.object.scale.setScalar(0.3);
  lock.object.position.copy(lockRest(b));
  lock.object.rotation.set(-0.1, 0.02, 0.05);
  lock.object.visible = false;
  return { object: lock.object, lock, digits, update: (dt) => lock.update(dt), dispose: () => disposeTree(lock.object) };
}

/** The lock for the PIN's length (4 or 6 dials), made on first use. */
async function ensureLock(b) {
  const digits = pinLen(b.draft());
  if (b.lockPart && b.lockPart.digits === digits) return b.lockPart;
  if (!b.lockMaking || b.lockMaking.digits !== digits) {
    const p = makeLock(b, digits);
    b.lockMaking = { digits, p };
  }
  const part = await b.lockMaking.p;
  if (b.disposed) { part.dispose(); return null; }
  if (b.lockMaking && b.lockMaking.digits === digits) b.lockMaking = null;
  if (b.lockPart && b.lockPart !== part) { const old = b.lockPart; b.lockPart = null; old.dispose(); }
  if (!b.lockPart) {
    b.lockPart = part;
    b.keep('benchLock', part);
    b.dialFace = [];
    b.clicks.n = [];
    b.lockClosed = null;
  }
  return b.lockPart;
}

function pinHidden() {
  const eye = document.querySelector('.pin-eye');
  return Boolean(eye && eye.getAttribute('aria-label') === t('s6.showAria'));
}

function syncDials(b, d) {
  const part = b.lockPart;
  if (!part) return;
  const hidden = pinHidden();
  const pin = String(d.pin || '');
  let moved = false;
  for (let i = 0; i < part.digits; i++) {
    const face = hidden ? BLANK : (pin[i] !== undefined ? Number(pin[i]) : null);
    if (face === null || face === b.dialFace[i]) continue;
    b.dialFace[i] = face;
    b.clicks.n[i] = 0;
    part.lock.setDigit(i, face);
    moved = true;
  }
  if (moved) b.wake();
}

/** Blank until valid: the shackle stays up until the PIN is complete and the hint is fine, then snaps
 *  shut: it swings back over its hole, drops and seats (numlock close(): clunk{open:false} on contact),
 *  with a haptic tick. Going back to invalid lifts it again, silently. */
function syncShackle(b, d, { silent = false } = {}) {
  const part = b.lockPart;
  if (!part) return;
  const shut = step6Valid(d);
  if (shut === b.lockClosed) return;
  const first = b.lockClosed === null;
  b.lockClosed = shut;
  if (silent || first || b.reduced || !part.object.visible || typeof part.lock.close !== 'function') {
    part.lock.snap({ open: !shut });
  } else if (shut) {
    part.lock.close().then(() => { if (b.lockPart === part && b.lockClosed === true && !b.disposed) b.haptic('tick'); });
  } else {
    b.quietLock = true;
    try { part.lock.open(); } finally { b.quietLock = false; }
  }
  b.wake();
}

async function syncLock(b, d) {
  if (b.swapping) return;
  const want = pinLen(d);
  if (b.lockPart && b.lockPart.digits !== want && b.lockPart.object.visible) {
    swapLock(b).catch((err) => { if (!b.disposed) console.error('[workbench] lock', err); });
    return;
  }
  syncDials(b, d);
  syncShackle(b, d);
}

/** The PIN's length changed: the lock is swapped for one with 4 or 6 dials, with a clunk. */
async function swapLock(b) {
  b.swapping = true;
  try {
    const old = b.lockPart;
    if (old && old.object.visible && !b.reduced) {
      const o = old.object;
      const from = o.position.clone();
      await b.tween({ duration: 240, ease: EASE.inCubic, onUpdate: (e) => { o.position.y = from.y + 0.4 * e; } }).catch(() => {});
    }
    const part = await ensureLock(b);
    if (!part || b.disposed) return;
    await lockArrive(b, part, { clunk: true });
  } finally {
    b.swapping = false;
  }
  if (!b.disposed) syncLock(b, b.draft());
}

/**
 * Step 6's parts (the brass lock, the string) compiled ahead, while the sender is on step 4 or 5 (spec
 * §6.8: precompile during the previous scene). Without parallel shader compilation the first frame that
 * shows them would stall the tying. They are shown to the compiler and hidden again in the same task, so
 * no frame ever draws them before step 6.
 */
async function prewarmTied(b) {
  const part = await ensureLock(b);
  if (!part || b.disposed || b.phys.tied || part.object.visible) return;
  const tie = b.tie;
  part.object.visible = true;
  tie.setVisible(true);
  let compiled = null;
  try { compiled = b.fw.precompile(); } finally {
    if (!b.phys.tied) { part.object.visible = false; tie.setVisible(false); }
  }
  await compiled;
}

async function lockArrive(b, part, { clunk = false, signal } = {}) {
  const d = b.draft();
  b.lockClosed = null;
  syncShackle(b, d, { silent: true });
  syncDials(b, d);
  const o = part.object;
  const rest = lockRest(b);
  o.visible = true;
  if (b.reduced) { o.position.copy(rest); b.render(); if (clunk) b.sfx('clunk', { open: !b.lockClosed }); return; }
  const from = rest.clone().add(V(b, 0, 0.42, 0));
  o.position.copy(from);
  await b.tween({ duration: 400, ease: EASE.settle, signal, onUpdate: (e) => { o.position.lerpVectors(from, rest, e); } });
  if (clunk) { b.sfx('clunk', { open: !b.lockClosed }); b.haptic('knock'); }
}

/* ================================================================ the box's pose (steps)
   One move at a time toward the latest goal (re-read after every move), so Continue / Back pressed
   mid-move simply turn it round. Forward plays the change, back plays it in reverse; reduced motion
   veils it (a short fade of the canvas, the new state, a fade back). */
function goalFor(step) {
  const hnd = STEP_HANDLERS[step] || STEP_HANDLERS[1];
  const pose = hnd.pose || 'closed';
  return { name: `${step}`, lid: pose === 'open' ? 'lean' : 'on', open: pose === 'open', inner: pose === 'open' ? (hnd.inner || []) : [], tied: pose === 'tied' };
}

function nextMove(b, g) {
  const p = b.phys;
  if (p.tied && !g.tied) return 'untie';
  const openNow = p.open0 || p.open1 || p.inner.some(Boolean);
  if (!g.open) {
    if (openNow && p.lid === 'lean') return 'lift';
    for (const side of [0, 1, 2, 3]) if (p.inner[side]) return `innerUp:${side}`;
    if (p.open1) return 'raise1';
    if (p.open0) return 'raise0';
    if (p.lid !== 'on') return 'seat';
    if (g.tied && !p.tied) return 'tie';
    return null;
  }
  if (p.lid === 'on') return 'lift';
  if (!p.open0) return 'drop0';
  if (!p.open1) return 'drop1';
  if (p.lid === 'held') return 'lean';
  for (const side of [0, 1, 2]) if (p.inner[side] && !g.inner.includes(side)) return `innerUp:${side}`;
  for (const side of g.inner) if (!p.inner[side]) return `innerDown:${side}`;
  return null;
}

function slapOnLand(b, weight, layer) {
  let n = 0;
  return () => {
    n++;
    b.sfx('slap', { weight });
    if (n === 1 || n === 4 || layer === 2) b.haptic('land');
    b.fw.rig.shake(0.0015 * weight);
  };
}

/** `p`, or an AbortError as soon as `signal` aborts (a wall move must not hold up a snapped box). */
function abortable(p, signal) {
  if (!signal) return p;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(p).then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (err) => { signal.removeEventListener('abort', onAbort); reject(err); },
    );
  });
}

/** One move of the box toward the step's pose. Every state write (b.phys) comes after an await that
 *  rejects on abort, so a snapped box is never overwritten by a move that was in flight. */
async function doMove(b, move, signal) {
  const box = b.box;
  if (move === 'lift' || move === 'lean' || move === 'seat') {
    const to = move === 'lift' ? 'held' : move === 'lean' ? 'lean' : 'on';
    if (move === 'lift' && b.pressing) await abortable(Promise.race([b.pressing, sleep(900)]), signal); // let a stamp land first
    const lid = box.lid;
    const from = { pos: lid.position.clone(), rz: lid.rotation.z };
    const goal = lidPose(b, to);
    const ms = move === 'lift' ? 520 : 620;
    const ease = move === 'lift' ? EASE.lift : EASE.inOutCubic;
    await b.tween({
      duration: ms,
      ease,
      signal,
      onUpdate: (e) => {
        lid.position.lerpVectors(from.pos, goal.pos, e);
        if (move !== 'lift') lid.position.y += Math.sin(Math.PI * e) * 0.06;
        lid.rotation.set(0, 0, from.rz + (goal.rz - from.rz) * e);
      },
    });
    b.phys.lid = to;
    if (move === 'seat') { b.sfx('slap', { weight: 1 }); b.haptic('land'); b.fw.rig.shake(0.003); }
    if (move === 'lean') b.sfx('slap', { weight: 0.5 });
    return;
  }
  if (move === 'drop0' || move === 'drop1') {
    const L = move === 'drop0' ? 0 : 1;
    await abortable(box.drop(L, L === 0
      ? { stagger: 90, gravity: 26 * 0.6, damping: 0.6, onLand: slapOnLand(b, 0.8, 0) }
      : { stagger: 140, gravity: 14 * 0.6, damping: 1.4, onLand: slapOnLand(b, 0.45, 1) }), signal);
    b.phys[`open${L}`] = true;
    return;
  }
  if (move === 'raise0' || move === 'raise1') {
    const L = move === 'raise0' ? 0 : 1;
    await abortable(box.raise(L, { stagger: 70, duration: 520 }), signal);
    b.phys[`open${L}`] = false;
    return;
  }
  if (move.startsWith('innerDown:') || move.startsWith('innerUp:')) {
    const side = Number(move.split(':')[1]);
    if (move.startsWith('innerDown')) await abortable(box.drop(2, { order: [side], gravity: 26 * 0.6, damping: 0.6, onLand: slapOnLand(b, 0.5, 2) }), signal);
    else await abortable(box.raise(2, { order: [side], duration: 520 }), signal);
    b.phys.inner[side] = move.startsWith('innerDown');
    return;
  }
  if (move === 'tie') { await tieUp(b, signal); return; }
  if (move === 'untie') { await untie(b, signal); }
}

/** Step 6 closes the box: the thread is drawn along its length, the bow grows, the tag is tied on and
 *  the lock slides down onto the string. */
async function tieUp(b, signal) {
  const tie = b.tie;
  b.tying = true;
  // from the first strand on, the box counts as tied: a change of mind mid-way unties it again
  b.phys.tied = true;
  try {
    const bows = [tie.meshes.bowA, tie.meshes.bowB].filter(Boolean);
    tie.setVisible(true);
    bows.forEach((m) => { m.visible = false; scaleAbout(m, tie.knot, 1); });
    tie.reveal(0);
    await b.tween({ duration: 1200, ease: EASE.inOutCubic, signal, onUpdate: (e) => { tie.reveal(e); } });
    bows.forEach((m) => { m.visible = true; scaleAbout(m, tie.knot, 0.2); });
    await b.tween({ duration: 400, ease: EASE.settle, signal, onUpdate: (e) => { bows.forEach((m) => scaleAbout(m, tie.knot, 0.2 + 0.8 * e)); } });
    // the 'from' tag is tied on: lifted on its thread and laid back
    const tag = b.tag.object;
    const y0 = b.tagRest.y;
    b.sfx('paper');
    await b.tween({ duration: 360, ease: EASE.settle, signal, onUpdate: (e) => { tag.position.y = y0 + 0.014 * Math.sin(Math.PI * e); tag.rotation.z = 0.04 + 0.12 * Math.sin(Math.PI * e); } });
    const part = await ensureLock(b);
    if (!part || (signal && signal.aborted)) return;
    await lockArrive(b, part, { signal });
  } finally {
    b.tying = false;
  }
}

async function untie(b, signal) {
  const tie = b.tie;
  const part = b.lockPart;
  if (part && part.object.visible) {
    const o = part.object;
    const from = o.position.clone();
    await b.tween({ duration: 260, ease: EASE.inCubic, signal, onUpdate: (e) => { o.position.y = from.y + 0.42 * e; } });
    o.visible = false;
  }
  const bows = [tie.meshes.bowA, tie.meshes.bowB].filter(Boolean);
  await b.tween({ duration: 200, ease: EASE.inCubic, signal, onUpdate: (e) => { bows.forEach((m) => scaleAbout(m, tie.knot, 1 - 0.8 * e)); } });
  bows.forEach((m) => { m.visible = false; });
  await b.tween({ duration: 450, ease: EASE.inOutCubic, signal, onUpdate: (e) => { tie.reveal(1 - e); } });
  tie.setVisible(false);
  bows.forEach((m) => scaleAbout(m, tie.knot, 1));
  b.phys.tied = false;
}

/** Snap the box to a goal at once (first build, crafting, back from crafting): any move in flight is
 *  cancelled first, and can no longer touch the box (b.poseRun moves on, its signal aborts). */
function snapPose(b, g) {
  b.poseRun++;
  if (b.poseAbort) b.poseAbort.abort();
  b.poseAbort = null;
  b.poseRunning = false;
  b.posed = Promise.resolve();
  settleBox(b, g);
}

/** The box in the goal's state, without animation (walls still falling, rising or waiting for their
 *  stagger are settled by rig.js finish(), which also resolves their promises). */
function settleBox(b, g) {
  const box = b.box;
  if (typeof box.finish === 'function') box.finish();
  for (let side = 0; side < 4; side++) {
    box.walls[0][side].rotation.x = g.open ? HALF_PI : 0;
    box.walls[1][side].rotation.x = g.open ? HALF_PI : 0;
    box.walls[2][side].rotation.x = g.open && g.inner.includes(side) ? HALF_PI : 0;
  }
  const lp = lidPose(b, g.lid);
  box.lid.position.copy(lp.pos);
  box.lid.rotation.set(0, 0, lp.rz);
  const tie = b.tie;
  const bows = [tie.meshes.bowA, tie.meshes.bowB].filter(Boolean);
  tie.setVisible(g.tied);
  tie.reveal(g.tied ? 1 : 0);
  bows.forEach((m) => scaleAbout(m, tie.knot, 1));
  if (b.tag && b.tagRest) { b.tag.object.position.y = b.tagRest.y; b.tag.object.rotation.z = 0.04; }
  if (b.lockPart) { b.lockPart.object.visible = g.tied; b.lockPart.object.position.copy(lockRest(b)); }
  b.phys = { lid: g.lid, open0: g.open, open1: g.open, inner: [0, 1, 2, 3].map((s) => g.open && g.inner.includes(s)), tied: g.tied };
  b.goal = g;
  b.wake();
}

/** Bring the box to the step's pose (animated one move at a time; a veil under reduced motion). The
 *  goal is re-read after every move, so Continue / Back pressed meanwhile simply turn it round. */
function runPose(b) {
  if (b.poseRunning) return b.posed;
  if (!nextMove(b, b.goal)) return Promise.resolve();
  const run = ++b.poseRun;
  const ctrl = new AbortController();
  b.poseAbort = ctrl;
  b.poseRunning = true;
  const mine = () => b.poseRun === run && !ctrl.signal.aborted && !b.disposed;
  b.posed = (async () => {
    try {
      if (b.reduced) {
        for (let guard = 0; guard < 4 && mine() && nextMove(b, b.goal); guard++) {
          await veil(b, async () => {
            if (!mine()) return;
            settleBox(b, b.goal);
            if (b.goal.tied) { const part = await ensureLock(b); if (part && mine()) { part.object.visible = true; syncLock(b, b.draft()); } }
          });
        }
        return;
      }
      for (let guard = 0; guard < 24; guard++) {
        if (!mine()) return;
        const move = nextMove(b, b.goal);
        if (!move) break;
        await doMove(b, move, ctrl.signal);
      }
    } catch (err) {
      if (!(err && err.name === 'AbortError')) console.error('[workbench] pose', err);
    } finally {
      // a snap (or a newer run) owns the flags now: leave them alone
      if (b.poseRun === run) { b.poseRunning = false; b.poseAbort = null; }
    }
    if (mine()) {
      b.render();
      const hnd = STEP_HANDLERS[b.step];
      if (b.goal.tied && hnd && hnd.sync) hnd.sync(b, b.draft(), new Set(['step']));
    }
  })();
  return b.posed;
}

/** Reduced motion: a 250 ms fade of the canvas to the mat, the state change, a 300 ms fade back. */
async function veil(b, fn) {
  const c = b.stage.canvas;
  await animateOpacity(c, 0, 250);
  try { await fn(); } finally {
    b.render();
    await animateOpacity(c, 1, 300);
  }
}
function animateOpacity(el, to, ms) {
  return new Promise((resolve) => {
    if (!el || !el.animate) { if (el) el.style.opacity = String(to); resolve(); return; }
    const from = getComputedStyle(el).opacity;
    const a = el.animate([{ opacity: from }, { opacity: String(to) }], { duration: ms, easing: 'ease', fill: 'forwards' });
    const done = () => { el.style.opacity = String(to); try { a.cancel(); } catch { /* ignore */ } resolve(); };
    a.finished.then(done, done);
    setTimeout(done, ms + 120);
  });
}

/* ================================================================ the workbench */
export function mountWorkbench(host, { getDraft, onDraftChange, getStep, isValid, photos = null, shell = null } = {}) {
  const win = host.parentElement;
  const mqPhone = window.matchMedia('(max-width: 767.98px)');
  let mode = 'pending';
  let stage = null;
  let gate = null;
  let bench = null;
  let building = null;       // { token, p } the bench world being built (build())
  let where = 'band';        // band | craft | peek | away (the preview has the stage)
  let destroyed = false;
  let step = 0;
  let field = null;
  let typing = shell && shell.isTyping ? shell.isTyping() : false;
  let craftRun = 0;
  const offs = [];
  let settle = null;
  /** Resolves once the path is decided: a 3D stage exists ('3d') or the 2D label art is up ('2d'). */
  const ready = new Promise((r) => { settle = r; });

  /* ---- DOM: the ghost chip (on the band, outside the aria-hidden host), the peek button ---- */
  const chip = h('p', { class: 'wb-chip', attrs: { 'aria-live': 'polite' } });
  if (win) win.appendChild(chip);
  const peekBtn = h('button', { class: 'wb-peek', type: 'button' }, icon('eye'));
  if (shell && shell.tools) shell.tools.prepend(peekBtn);
  const paintUi = () => {
    peekBtn.setAttribute('aria-label', t('wb.peek'));
    if (chip.classList.contains('is-on')) chip.textContent = t('extras.preview');
  };
  paintUi();
  offs.push(onLangChange(paintUi));

  /* ---- which path ---- */
  const support = (() => { try { return webglSupport(); } catch { return { ok: false, tier: 'low' }; } })();
  const tier = support.tier || 'mid';
  const knobs = TIERS[tier] || TIERS.mid;
  const benchDpr = Math.min(1.5, knobs.dpr);
  const fpsCap = tier === 'high' ? 60 : 30;
  const stageOpts = { dprMax: benchDpr, fpsCap, className: 'wb-canvas' };

  async function start3d() {
    try {
      const { createStage } = await import('../three/stage.js');
      if (destroyed) return;
      stage = await createStage(host, stageOpts);
      if (destroyed) { stage.dispose(); stage = null; return; }
      stage.canvas.style.opacity = '0';
      gate = installGate(stage, fpsCap);
      installViewStack(stage);
      stage.scope().onContextLost((lost) => { if (!lost && bench) bench.render(); });
      mode = '3d';
      host.classList.add('is-3d');
      settle(mode);
    } catch (err) {
      console.error('[workbench] 3D unavailable, using the 2D label', err);
      if (stage) { try { stage.dispose(); } catch { /* ignore */ } stage = null; }
      start2d();
      return;
    }
    build(); // its own failure falls back to the 2D label too
  }

  /* ---- the bench world ----
     One build at a time. handOver() cancels a build still running (buildToken moves on): it stops at its
     next step and lets its world go, quietly, and never touches the stage, which the preview has now. */
  let buildToken = 0;
  function build() {
    if (building && building.token === buildToken) return building.p;
    const token = ++buildToken;
    const live = () => token === buildToken && !destroyed && !!stage && where !== 'away';
    // Nothing is drawn while the world is put together: its materials compile in the background
    // (KHR_parallel_shader_compile) instead of stalling the first frame while the sender types.
    const hold = (on) => {
      if (!gate) return;
      if (on) { gate.held = true; gate.heldBy = token; } else if (gate.heldBy === token) { gate.held = false; gate.heldBy = 0; }
    };
    const p = (async () => {
      const { createFilmWorld } = await import('../box/film-world.js');
      if (!live()) return;
      const d = getDraft();
      hold(true);
      const fw = await createFilmWorld(stage, { recipient: d.recipient, sender: d.sender, age: ageText(d), pinLength: pinLen(d), addOns: {} }, { lang: d.lang, set: 'bench' });
      // the preview took the stage meanwhile: this world never shows (the view stack hands the view back)
      if (!live()) { fw.dispose(); hold(false); return; }
      const b = makeBench(fw);
      bench = b;
      const gone = () => !live() || bench !== b || b.disposed;
      await initialPaint(b);
      if (gone()) { hold(false); return; }
      b.step = 0;
      followStep(true);
      // (without the extension a compile blocks either way: the first frame does it)
      let parallel = false;
      try { parallel = stage.renderer.extensions.has('KHR_parallel_shader_compile'); } catch { /* old renderer */ }
      if (parallel) await Promise.race([fw.precompile(), sleep(6000)]);
      hold(false);
      if (gone()) return;
      if (where === 'craft') startCraft(b, pendingCraftMs);
      else b.reframe({ cut: true });
      b.render();
      fadeIn();
    })();
    building = { token, p };
    p.catch((err) => {
      hold(false);
      // a build the preview cancelled has nothing to fall back from (and the stage is lent out)
      if (token !== buildToken || destroyed || where === 'away') return;
      console.error('[workbench] bench failed', err);
      if (bench) disposeBench();
      if (stage && mode === '3d') { const s = stage; stage = null; if (gate) gate.dispose(); gate = null; setTimeout(() => s.dispose(), 0); }
      start2d();
    }).finally(() => { if (building && building.token === token) building = null; });
    return p;
  }

  function fadeIn() {
    if (!stage) return;
    const c = stage.canvas;
    requestAnimationFrame(() => { c.style.opacity = '1'; });
  }

  function makeBench(fw) {
    const b = {
      fw,
      stage,
      THREE: fw.THREE,
      kit: fw.kit,
      box: fw.box,
      label: fw.label,
      tag: fw.tag,
      tie: fw.tie,
      scope: fw.scope,
      reduced: prefersReducedMotion(),
      photos,
      step: 0,
      field: null,
      disposed: false,
      phys: { lid: 'on', open0: false, open1: false, inner: [false, false, false, false], tied: false },
      goal: goalFor(1),
      posed: Promise.resolve(),
      poseRunning: false,
      poseAbort: null,
      poseRun: 0,
      quietLock: false,
      stamped: { age: '', aka: '' },
      shownStamp: { age: '', aka: '' },
      pending: { age: null, aka: null },
      deco: { age: '', aka: '', ghostAka: '', ink: 0 },
      printed: { valid1: null, valid: null, labelKey: '', tagKey: '' },
      applied: {},
      animateNext: new Set(),
      lockPart: null,
      lockMaking: null,
      lockClosed: null,
      dialFace: [],
      clicks: { n: [], last: 0 },
      swapping: false,
      tying: false,
      lx: null,
      lxP: null,
      stampPart: null,
      pressing: null,
      foilRun: 0,
      extraShot: null,
      previewShot: null,
      tagRest: fw.tag.object.position.clone(),
      draft: getDraft,
      render: () => renderSoon(),
      wake: () => fw.wake(),
      sfx: (name, opts) => audio.sfx(name, opts),
      haptic: (kind) => haptic(kind),
      keep: (name, part) => fw.keep(name, part),
      tween: (opts) => tween(fw.scope, opts),
      frame: (shot, opts = {}) => fw.frame({ ...shot, radius: shot.radius * wideFit(), safe: safeRect }, opts),
      reframe: (opts) => reframe(opts),
      posedOn: (pose) => (pose === 'closed' ? b.phys.lid === 'on' && !b.poseRunning && !b.phys.open0 : true),
      inBand: () => where === 'band' && mqPhone.matches,
      labelPoint: (u, v) => worldOn(b, fw.label.object, (u - 0.5) * fw.label.width, 0.002, (v - 0.5) * fw.label.depth),
      lidExtras() {
        if (!b.lxP) {
          b.lxP = import('../box/lid.js').then(({ createLidExtras }) => {
            const lx = createLidExtras(b.THREE, b.kit, { box: b.box, label: b.label, tier: stage.tier, seed: 3 });
            if (b.disposed) { lx.dispose(); throw new Error('bench gone'); }
            b.box.lid.add(lx.object);
            b.lx = lx;
            fw.keep('lid', lx);
            return lx;
          });
        }
        return b.lxP;
      },
    };
    // the film world's own lock and string are for the film: the bench brings its own in step 6
    fw.lock.object.visible = false;
    fw.tie.setVisible(false);
    // the shadow pass (spec §6.8, mid: at most 40 calls with the box tied in step 6): what lies flat on
    // the lid (the 'from' tag, the knot under the bow) casts nothing anyone could see; on mid the two
    // hair-thin tails hanging down the front go too (high keeps them: its budget is 50)
    if (fw.tag.mesh) fw.tag.mesh.castShadow = false;
    if (fw.tie.knotMesh) fw.tie.knotMesh.castShadow = false;
    if (stage.tier === 'mid') for (const k of ['tailShort', 'tailLong']) if (fw.tie.meshes[k]) fw.tie.meshes[k].castShadow = false;
    return b;
  }

  async function initialPaint(b) {
    const d = getDraft();
    b.stamped.age = ageText(d);
    b.stamped.aka = petText(d);
    b.printed.valid1 = step1Valid(d);
    for (const [id, def] of Object.entries(EXTRAS)) b.applied[id] = def.value(d);
    if (b.applied['gold-foil-name']) { try { const lx = await b.lidExtras(); await lx.foil(true); } catch { /* the ink stays */ } }
    await paintLabel3d(b, { force: true });
    await paintTag3d(b);
    if (getStep() === 6) {
      const part = await ensureLock(b);
      if (part) { syncDials(b, d); syncShackle(b, d, { silent: true }); }
    }
  }

  function disposeBench() {
    const b = bench;
    if (!b) return;
    bench = null;
    b.disposed = true;
    clearTimeout(labelTimer);
    endPreview();
    if (b.poseAbort) b.poseAbort.abort();
    try { b.fw.dispose(); } catch (err) { console.error(err); }
  }

  /* ---- rendering: on demand, capped ---- */
  function renderSoon() {
    if (!stage || !bench || (gate && gate.paused)) return;
    stage.renderOnce();
  }

  /* ---- where the canvas is and what the text over it leaves free ---- */
  function safeRect(size) {
    if (where === 'craft') return craftSafe(size);
    if (where === 'peek') return { top: 72, right: 16, bottom: 56, left: 16 };
    if (mqPhone.matches) {
      // the band: 160 px, pills over its top corners; typing: only the middle 96 px shows
      if (typing) return { top: 34, right: 10, bottom: 34, left: 10 };
      return { top: 44, right: 10, bottom: 8, left: 10 };
    }
    return { top: 18, right: 18, bottom: 18, left: 18 };
  }
  /** A very wide window (the phone band) fits a shot by its height and shows mat on both sides: move in. */
  function wideFit() {
    if (!stage || where !== 'band') return 1;
    const size = stage.size;
    const ins = safeRect(size);
    const w = size.w - ins.left - ins.right;
    const hgt = Math.max(1, size.h - ins.top - ins.bottom);
    return w / hgt > 2.2 ? 0.8 : 1;
  }
  function craftSafe(size) {
    const slip = document.querySelector('.craft-slip');
    const r = slip ? slip.getBoundingClientRect() : null;
    if (!r || !r.width) return { top: 40, right: 40, bottom: 40, left: 40 };
    if (size.w < 768) return { top: 24, right: 12, bottom: Math.max(40, size.h - r.top + 12), left: 12 };
    return { top: 48, right: 48, bottom: 48, left: Math.min(size.w * 0.45, r.right + 32) };
  }

  function shotFor(b) {
    if (b.previewShot) return b.previewShot(b);
    if (b.extraShot && SHOTS[b.extraShot]) return SHOTS[b.extraShot](b);
    const hnd = STEP_HANDLERS[b.step];
    const shot = hnd && hnd.shot ? hnd.shot(b, b.field) : null;
    return shot || SHOTS.lid(b);
  }
  function reframe({ duration = 1400, cut = false } = {}) {
    const b = bench;
    if (!b || where === 'craft' || where === 'away') return Promise.resolve();
    return b.frame(shotFor(b), { duration, cut });
  }

  /* ---- the step and its validity ---- */
  function followStep(fromBuild = false) {
    const b = bench;
    const n = getStep();
    step = n;
    if (!b) return;
    if (n === b.step && !fromBuild) return;
    const prev = b.step;
    const prevHnd = STEP_HANDLERS[prev];
    if (prev && prevHnd && prevHnd.leave) { try { prevHnd.leave(b, n); } catch (err) { console.error(err); } }
    b.step = n;
    b.field = field;
    endPreview();
    b.extraShot = null;
    b.goal = goalFor(n);
    b.printed.valid = null;
    if (fromBuild || where === 'craft') snapPose(b, b.goal);
    else runPose(b);
    const hnd = STEP_HANDLERS[n];
    if (hnd && hnd.enter) { try { hnd.enter(b, prev); } catch (err) { console.error(err); } }
    if (!fromBuild && where === 'band') setTimeout(() => { if (bench === b && b.step === n) reframe({ duration: 1400 }); }, 120);
    if (n === 4 || n === 5) prewarmSoon(b);
    sync(new Set(['step']));
  }
  /** Step 6's lock and string, compiled at an idle moment of step 4 or 5 (once per bench). */
  function prewarmSoon(b) {
    if (b.prewarmed) return;
    b.prewarmed = true;
    const go = () => {
      if (bench !== b || b.disposed || where !== 'band' || b.step === 6) return;
      prewarmTied(b).catch((err) => { if (!b.disposed) console.error('[workbench] prewarm', err); });
    };
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(go, { timeout: 2500 });
    else setTimeout(go, 1200);
  }

  /* ---- the draft: what changed, how soon to show it ---- */
  let lastDraft = null;
  let syncTimer = 0;
  let why = new Set();
  function whatChanged(prev, d) {
    const w = new Set();
    if (!prev) return new Set(['names', 'addOns', 'pin', 'lang', 'letter', 'reasons', 'cake', 'photos']);
    if (prev.recipient !== d.recipient || prev.sender !== d.sender || prev.age !== d.age) w.add('names');
    if (prev.lang !== d.lang) w.add('lang');
    if (prev.pin !== d.pin || prev.pinLength !== d.pinLength || prev.hint !== d.hint) w.add('pin');
    if (prev.letter !== d.letter) w.add('letter');
    if (prev.cake !== d.cake) w.add('cake');
    if (prev.reasons !== d.reasons) w.add('reasons');
    if (prev.photos !== d.photos) w.add('photos');
    if (prev.addOns !== d.addOns) {
      w.add('addOns');
      const a = prev.addOns || {};
      const z = d.addOns || {};
      if (a['lid-secret'] !== z['lid-secret']) w.add('secret');
    }
    return w;
  }
  function onDraft() {
    const d = getDraft();
    const w = whatChanged(lastDraft, d);
    lastDraft = d;
    if (!w.size) return;
    for (const x of w) why.add(x);
    // the moment a part becomes printable it is printed (same beat as the CTA inking itself)
    const flip = bench && (step1Valid(d) !== bench.printed.valid1 || (step === 6 && step6Valid(d) !== bench.lockClosed));
    const ms = flip ? 0 : w.has('pin') ? 30 : (w.has('letter') || w.has('secret')) ? 150 : 60;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { const x = why; why = new Set(); sync(x); }, ms);
  }
  offs.push(onDraftChange ? onDraftChange(onDraft) : () => {});
  lastDraft = getDraft();

  function sync(w = new Set()) {
    if (mode === '2d') { schedule2d(); return; }
    const b = bench;
    if (!b || b.disposed) return;
    const d = getDraft();
    // step 1's part: pencil until valid, then the name re-prints in sindoor (thup + a tick)
    const v1 = step1Valid(d);
    if (b.printed.valid1 !== v1) {
      if (v1 && b.printed.valid1 === false && step === 1) { b.sfx('thup'); b.haptic('tick'); }
      b.printed.valid1 = v1;
    }
    paintLabel3d(b);
    paintTag3d(b);
    // the extras on the bench: ticking builds them in (animated when it came from the row)
    for (const [id, def] of Object.entries(EXTRAS)) {
      const v = def.value(d);
      if (v === b.applied[id]) continue;
      const prev = b.applied[id];
      b.applied[id] = v;
      const animate = b.animateNext.delete(id) && where === 'band' && def.step === step;
      try {
        Promise.resolve(def.apply(b, v, { animate, prev })).catch((err) => { if (!b.disposed) console.error('[workbench] extra', id, err); });
      } catch (err) { console.error('[workbench] extra', id, err); }
    }
    b.animateNext.clear();
    const hnd = STEP_HANDLERS[step];
    if (hnd && hnd.sync) { try { hnd.sync(b, d, w); } catch (err) { console.error(err); } }
    if (hnd && hnd.valid && isValid) {
      const ok = Boolean(isValid());
      if (ok !== b.printed.valid) { const first = b.printed.valid === null; b.printed.valid = ok; try { hnd.valid(b, ok, { first }); } catch (err) { console.error(err); } }
    }
  }

  /* ---- focus: detail shots while typing, stamps on blur ---- */
  let blurTimer = 0;
  const onFocusIn = (e) => {
    const f = e.target && e.target.dataset ? e.target.dataset.wb : null;
    if (!f) return;
    clearTimeout(blurTimer);
    field = f;
    if (mode === '2d') { schedule2d(); return; }
    const b = bench;
    if (!b) return;
    b.field = f;
    endPreview({ reframe: false });
    sync(new Set(['focus']));
    // the keyboard is up (phones): cut straight to the detail shot, so every keystroke shows at once
    if (where === 'band') reframe(typing ? { cut: true } : { duration: 900 });
  };
  const onFocusOut = (e) => {
    const f = e.target && e.target.dataset ? e.target.dataset.wb : null;
    if (!f) return;
    if (mode === '2d') { field = null; schedule2d(); return; }
    const b = bench;
    if (b && b.field === f) {
      b.field = null;
      field = null;
      const hnd = STEP_HANDLERS[b.step];
      if (hnd && hnd.blur) { try { hnd.blur(b, f); } catch (err) { console.error(err); } }
    } else field = null;
    clearTimeout(blurTimer);
    blurTimer = setTimeout(async () => {
      const a = document.activeElement;
      if (a && a.dataset && a.dataset.wb) return;
      // a stamp coming down stays in view until it lifts
      if (bench && bench.pressing) await Promise.race([bench.pressing, sleep(1400)]);
      const again = document.activeElement;
      if (again && again.dataset && again.dataset.wb) return;
      if (bench && where === 'band') reframe({ duration: 1100 });
    }, 220);
  };
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);
  offs.push(() => { document.removeEventListener('focusin', onFocusIn); document.removeEventListener('focusout', onFocusOut); });

  // "Hide" on the PIN rolls every dial to the blank face (the eye button's own handler runs first)
  const onClick = (e) => {
    if (e.target && e.target.closest && e.target.closest('.pin-eye')) setTimeout(() => sync(new Set(['pin'])), 0);
  };
  document.addEventListener('click', onClick);
  offs.push(() => document.removeEventListener('click', onClick));

  /* ---- phones: the band collapses while typing (reframe into the visible 96 px, never resize) ---- */
  if (shell && shell.onTyping) {
    offs.push(shell.onTyping((on) => {
      typing = on;
      // the band collapses to its 96 px window: a cut to the focused field's detail shot (spec §3.4);
      // the keyboard going away glides back
      if (bench && where === 'band') reframe(on ? { cut: true } : { duration: 600 });
    }));
  }
  offs.push(onKeyboard((open) => setDpr(open ? 1.25 : benchDpr)));
  function setDpr(cap) {
    if (!stage || where === 'away') return;
    stageOpts.dprMax = Math.min(cap, benchDpr);
    const dpr = Math.min(window.devicePixelRatio || 1, stageOpts.dprMax);
    if (Math.abs(stage.renderer.getPixelRatio() - dpr) > 0.01) { stage.renderer.setPixelRatio(dpr); renderSoon(); }
  }
  if (keyboard().open) setDpr(1.25);

  /* ---- extras: ticking from the row animates; "See it" shows a 45 % ghost ---- */
  const TEXT_MS = { 'lid-secret': 150 }; // a text extra being typed: the names' 60 ms, the secret's 150 ms
  const onAddonChange = (e) => {
    const id = e.detail && e.detail.id;
    if (!id || !bench) return;
    if (preview && preview.id === id) endPreview(); // ticked while its ghost shows: the real one builds in
    bench.animateNext.add(id);
    why.add('addOns');
    // a tick or an untick builds in at once; the words of a text extra follow the typing debounce
    const ms = typeof e.detail.value === 'string' ? (TEXT_MS[id] || 60) : 0;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { const x = why; why = new Set(); sync(x); }, ms);
  };
  window.addEventListener('bd:addon-change', onAddonChange);
  offs.push(() => window.removeEventListener('bd:addon-change', onAddonChange));

  let preview = null; // { id, hide, timer, b }
  const onAddonPreview = (e) => {
    const id = e.detail && e.detail.id;
    const def = GHOSTS[id];
    const b = bench;
    // no 3D view to show it in: the row opens its paper note in words instead
    if (!def || !b || mode !== '3d' || where !== 'band' || def.step !== step || !bandVisible()) return;
    e.preventDefault();
    showPreview(b, id, def);
  };
  window.addEventListener('bd:addon-preview', onAddonPreview);
  offs.push(() => window.removeEventListener('bd:addon-preview', onAddonPreview));

  function bandVisible() {
    if (!win || (shell && shell.root && shell.root.classList.contains('wb-short'))) return false;
    const r = win.getBoundingClientRect();
    return r.width > 40 && r.height > 40;
  }

  async function showPreview(b, id, def) {
    endPreview({ reframe: false });
    const added = b.applied[id] === true || (typeof b.applied[id] === 'string' && b.applied[id] !== '');
    const p = { id, hide: null, timer: 0, b };
    // false once this preview is over (timed out, replaced, the step or the world changed): a ghost's
    // own camera moves and tweens check it, so nothing of it lands after the camera went back
    p.live = () => preview === p && bench === b && !b.disposed;
    preview = p;
    b.previewShot = def.shot || null;
    reframe(typing ? { cut: true } : { duration: 900 });
    if (!added) {
      setChip(t('extras.preview'));
      try {
        const hide = await def.show(b, { live: p.live });
        if (!p.live()) { if (hide) { try { hide(); } catch (err) { console.error(err); } } return; }
        p.hide = hide;
      } catch (err) { console.error('[workbench] ghost', err); }
    }
    if (preview === p) p.timer = setTimeout(() => { if (preview === p) endPreview(); }, PREVIEW_MS);
  }
  function endPreview({ reframe: back = true } = {}) {
    const p = preview;
    if (!p) return;
    preview = null;
    clearTimeout(p.timer);
    if (p.hide) { try { p.hide(); } catch (err) { console.error(err); } }
    setChip('');
    if (p.b && !p.b.disposed) {
      p.b.previewShot = null;
      if (back && bench === p.b) reframe({ duration: 1100 });
    }
  }
  /** The rag chip: its words go only once it has faded out (the 200 ms opacity transition has ended, or
   *  a moment later without one), so no empty pill ever shows. */
  let chipTimer = 0;
  const clearChip = () => { clearTimeout(chipTimer); if (!chip.classList.contains('is-on')) chip.textContent = ''; };
  chip.addEventListener('transitionend', (e) => { if (e.propertyName === 'opacity') clearChip(); });
  function setChip(text) {
    clearTimeout(chipTimer);
    if (text) {
      chip.textContent = text;
      chip.classList.add('is-on');
      return;
    }
    if (!chip.classList.contains('is-on')) return;
    chip.classList.remove('is-on');
    chipTimer = setTimeout(clearChip, 700);
  }

  /* ---- short screens (< 420 px tall, phones): the band hides, a round "peek" button opens a sheet ---- */
  function syncShort() {
    if (!shell || !shell.root) return;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const short = mqPhone.matches && vh < 420;
    shell.root.classList.toggle('wb-short', short);
    if (short) endPreview();
  }
  syncShort();
  const onVv = () => syncShort();
  window.addEventListener('resize', onVv);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onVv);
  offs.push(() => { window.removeEventListener('resize', onVv); if (window.visualViewport) window.visualViewport.removeEventListener('resize', onVv); });

  let sheet = null;
  peekBtn.addEventListener('click', () => {
    audio.sfx('tap');
    openPeek();
  });
  function openPeek() {
    if (sheet) return;
    const stageEl = h('div', { class: 'wb-sheet__stage', attrs: { 'aria-hidden': 'true' } });
    const reduced = prefersReducedMotion();
    const hint = h('p', { class: 'wb-sheet__hint', text: reduced || mode !== '3d' ? '' : t('wb.peekHint') });
    hint.hidden = reduced || mode !== '3d';
    const title = h('h2', { class: 'wb-sheet__title', text: t('wb.peekTitle') });
    const back = h('button', { class: 'btn btn-secondary wb-sheet__back', type: 'button', text: t('wb.peekClose') });
    const content = h('div', { class: 'wb-sheet__body' }, stageEl, title, hint, back);
    const m = openModal({ content, label: t('wb.peekTitle'), className: 'wb-sheet', onClose: () => closePeek() });
    back.addEventListener('click', () => m.close());
    sheet = { m, stageEl, orbit: null, yaw: 0 };
    if (mode === '3d' && stage && bench) {
      where = 'peek';
      stage.mount(stageEl);
      bench.frame(shotFor(bench), { cut: true });
      if (!reduced) sheet.orbit = orbit(stageEl);
    } else if (mode === '2d' && tile2d) {
      stageEl.appendChild(tile2d.el);
    }
  }
  function closePeek() {
    const s = sheet;
    if (!s) return;
    sheet = null;
    if (s.orbit) s.orbit();
    if (mode === '3d' && stage && where === 'peek') {
      where = 'band';
      stage.mount(host);
      reframe({ cut: true });
    } else if (mode === '2d' && tile2d) host.appendChild(tile2d.el);
  }
  /** The only orbit anywhere: a ±25° drag around the box, in the peek sheet. */
  function orbit(el) {
    let start = null;
    let yaw = 0;
    const down = (e) => { start = { x: e.clientX, yaw }; el.setPointerCapture && el.setPointerCapture(e.pointerId); };
    const move = (e) => {
      if (!start || !bench) return;
      yaw = Math.max(-25 * DEG, Math.min(25 * DEG, start.yaw - (e.clientX - start.x) * 0.006));
      const shot = shotFor(bench);
      bench.frame({ ...shot, dir: shot.dir.clone().applyAxisAngle(V(bench, 0, 1, 0), yaw) }, { cut: true });
      bench.render();
    };
    const up = () => { start = null; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  }

  /* ---- crafting: the finished box, full screen, one slow arc ---- */
  let pendingCraftMs = 0;
  function startCraft(b, ms) {
    const run = ++craftRun;
    if (b.poseAbort) b.poseAbort.abort();
    endPreview();
    b.extraShot = null;
    b.field = null;
    b.goal = goalFor(6);
    snapPose(b, b.goal);
    ensureLock(b).then((part) => {
      if (!part || run !== craftRun || b.disposed) return;
      part.object.visible = true;
      part.object.position.copy(lockRest(b));
      b.lockClosed = null;
      syncDials(b, b.draft());
      syncShackle(b, b.draft(), { silent: true });
      b.render();
    }).catch(() => {});
    // a device that can't keep up (or reduced motion) gets the finished box as one still frame (the
    // full-screen canvas costs more than the band or panel its speed was measured on)
    const canvas = stage.renderer.domElement;
    const still = b.reduced || (gate && gate.slow(canvas.width * canvas.height));
    const bows = [b.tie.meshes.bowA, b.tie.meshes.bowB].filter(Boolean);
    const arc = 20 * DEG;
    b.fw.rig.frame({ ...SHOTS.craft(b, still ? 0 : -arc / 2), safe: safeRect }, { cut: true });
    b.render();
    if (still) return;
    // one slow 20° arc around the finished box while the checklist runs; the bow pulls tight
    b.tween({
      duration: Math.max(900, ms || 4600),
      ease: EASE.inOutCubic,
      onUpdate: (e) => {
        if (run !== craftRun || b.disposed) return;
        b.fw.rig.frame({ ...SHOTS.craft(b, -arc / 2 + arc * e), safe: safeRect }, { cut: true });
        bows.forEach((m) => scaleAbout(m, b.tie.knot, 1 - 0.08 * e));
      },
    }).catch(() => {});
  }

  /* ---- the 2D path: the label art on a kraft tile ---- */
  let tile2d = null;
  let timer2d = 0;
  function start2d() {
    mode = '2d';
    settle(mode);
    host.classList.remove('is-3d');
    host.classList.add('is-2d');
    if (!tile2d) {
      const label = h('canvas', { class: 'wb-2d__label', attrs: { width: '640', height: '366' } });
      const tag = h('canvas', { class: 'wb-2d__tag', attrs: { width: '256', height: '128' } });
      const el = h('div', { class: 'wb-2d', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'wb-2d__tile' }, label, tag));
      tile2d = {
        el,
        label,
        tag,
        paper: paperCanvas({ size: 512, base: PALETTE.rag, fibres: 260, fibreDark: 0.05, mottle: 0.035, specks: 30, rand: makeRandom(41) }),
        mask: deckleMask({ width: 640, height: 366, edge: 0.03, rand: makeRandom(43) }),
        kraft: paperCanvas({ size: 256, base: PALETTE.kraft, fibres: 260, fibreDark: 0.12, mottle: 0.07, specks: 40, rand: makeRandom(159) }),
        key: '',
      };
      host.appendChild(el);
    }
    paint2d();
  }
  function schedule2d() {
    clearTimeout(timer2d);
    timer2d = setTimeout(paint2d, 60);
  }
  async function paint2d() {
    if (!tile2d || destroyed) return;
    const d = getDraft();
    const w = wordsFor(d.lang);
    const valid = step1Valid(d);
    const age = ageText(d);
    const pet = petText(d);
    const opts = {
      name: cleanName(d.recipient),
      forLine: w.for,
      forPos: w.forPos,
      stamp: age && field !== 'age' ? w.turning(age) : '',
      aka: pet ? w.aka(pet) : '',
      nameStyle: foilOn(d) ? 'foil-flat' : 'ink',
      pencil: !valid,
    };
    const from = firstName(d.sender);
    const tagOpts = { text: from ? w.from(from) : '', pencil: !valid };
    const key = JSON.stringify([opts, tagOpts]);
    if (key === tile2d.key) return;
    tile2d.key = key;
    try {
      await Promise.all([labelFonts(opts), ensureFont(`400 60px ${FONTS.hand}`, tagOpts.text || 'A')]);
      if (destroyed || key !== tile2d.key) return;
      paintLabel(tile2d.label.getContext('2d'), 640, 366, { ...opts, paper: tile2d.paper, mask: tile2d.mask, seed: 1 });
      paintTag(tile2d.tag.getContext('2d'), 256, 128, { ...tagOpts, paper: tile2d.kraft });
    } catch (err) { console.error('[workbench] 2D label', err); }
  }
  /** The crafting screen without WebGL: the same label art, larger, beside the slip. */
  function craft2d(el) {
    if (!tile2d) return;
    const label = h('canvas', { class: 'wb-2d__label', attrs: { width: '640', height: '366' } });
    label.getContext('2d').drawImage(tile2d.label, 0, 0);
    const tag = h('canvas', { class: 'wb-2d__tag', attrs: { width: '256', height: '128' } });
    tag.getContext('2d').drawImage(tile2d.tag, 0, 0);
    el.appendChild(h('div', { class: 'wb-2d wb-2d--craft', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'wb-2d__tile' }, label, tag)));
  }

  /* ---- public api ---- */
  const api = {
    get mode() { return mode; },
    get stage() { return stage; },
    get bench() { return bench; },
    ready,
    /** Resolves once the bench world being built (if any) is up. The hand-over needn't wait for it:
     *  handOver() cancels a build in progress, and a world finishing late never takes the view. */
    whenBuilt: () => (building && building.token === buildToken ? building.p.then(() => {}, () => {}) : Promise.resolve()),
    veilColor: ROOM,
    refresh() {
      if (destroyed) return;
      const n = getStep();
      if (mode === '2d') { step = n; schedule2d(); return; }
      if (n !== step || (bench && bench.step !== n)) { followStep(); return; }
      if (bench && isValid) {
        const hnd = STEP_HANDLERS[n];
        if (hnd && hnd.valid && Boolean(isValid()) !== bench.printed.valid) sync(new Set(['valid']));
      }
    },
    /** Crafting: the stage goes full screen into `el` (the 2D path paints its label art there). */
    craft(el, { ms = 4600 } = {}) {
      if (destroyed || !el) return;
      if (mode !== '3d' || !stage) { if (mode === '2d') craft2d(el); return; }
      where = 'craft';
      endPreview();
      closeSheet();
      stage.mount(el);
      stage.canvas.style.opacity = '1';
      pendingCraftMs = ms;
      if (bench) startCraft(bench, ms);
    },
    /** The preview takes the stage: the bench world goes (the kit stays). Null on the 2D path. */
    handOver() {
      if (destroyed || mode !== '3d' || !stage) return null;
      craftRun++;
      closeSheet();
      endPreview();
      where = 'away';
      buildToken++; // a bench still being built stops at its next step and lets its world go
      disposeBench();
      // the preview draws at its own tier's pixel ratio and frame rate
      stageOpts.dprMax = knobs.dpr;
      if (gate) gate.release();
      stage.canvas.style.opacity = '1';
      return stage;
    },
    /** Back to edit: the canvas returns to the band/panel and the bench world is built again. */
    resume() {
      if (destroyed || mode !== '3d' || !stage) return;
      if (where === 'band' || where === 'peek') return;
      craftRun++;
      const wasAway = where === 'away';
      where = 'band';
      stageOpts.dprMax = keyboard().open ? Math.min(1.25, benchDpr) : benchDpr;
      if (gate) gate.engage();
      if (wasAway || !bench) stage.canvas.style.opacity = '0';
      stage.mount(host);
      if (bench) {
        // back from the crafting screen: the box returns to this step's state
        const b = bench;
        [b.tie.meshes.bowA, b.tie.meshes.bowB].filter(Boolean).forEach((m) => scaleAbout(m, b.tie.knot, 1));
        b.step = 0;
        followStep(true);
        reframe({ cut: true });
      } else build();
    },
    pause(on) {
      if (destroyed || mode !== '3d' || !stage || where === 'away') return;
      if (gate) gate.paused = !!on;
      if (on) stage.stop();
      else renderSoon();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(syncTimer);
      clearTimeout(timer2d);
      clearTimeout(blurTimer);
      closeSheet();
      offs.splice(0).forEach((off) => { try { off(); } catch { /* ignore */ } });
      disposeBench();
      clearTimeout(chipTimer);
      chip.remove();
      peekBtn.remove();
      if (gate) { gate.dispose(); gate = null; }
      const s = stage;
      stage = null;
      // a film world may still be letting go of it (its dispose runs a moment later)
      if (s) setTimeout(() => s.dispose(), 400);
    },
  };
  function closeSheet() { if (sheet) sheet.m.close(); }

  // the path: the 3D bench when WebGL2 works (use3d(): ?gl= overrides), else the 2D label art
  if (use3d()) start3d();
  else start2d();
  return api;
}

/* ================================================================ the frame-rate cap
   The stage draws on every animation frame while something moves. On low and mid tiers the builder
   draws at most 30 times a second (spec §3.1, §6.8; high: every frame). A draw that comes too soon is
   skipped and the latest state is drawn when the next one is allowed (by the running loop, or by a
   timer when the loop has gone to sleep meanwhile), so a change is never lost.

   A device that really can't keep up gets its draws spaced out further, so the page keeps answering
   (typing, taps) while the box catches up. What a draw costs is measured from the draw to the next
   animation frame (a probe requestAnimationFrame): on a device that keeps up that is one display frame,
   whatever came before it, so a loop that slept, a pause in typing or a hidden tab never counts as a
   slow frame. One slow draw decides nothing (a shader compiling, a long task): two of the last three
   do. The measure starts afresh whenever the stage changes hands (release / engage). */
function installGate(stage, fps) {
  const r = stage.renderer;
  const orig = r.render.bind(r);
  const base = fps >= 60 ? 0 : 1000 / fps - 2;
  // paused: a sheet covers the bench; held: a world is being built (its shaders compile off the main thread)
  const g = { paused: false, held: false, heldBy: 0, on: true, last: 0, timer: 0, dirty: false, ticking: false, cost: 16, samples: [], px: 0, probe: 0, vis: 0 };
  const onVis = () => { g.vis++; };
  document.addEventListener('visibilitychange', onVis);
  // the stage runs the frame callbacks, then renders: dt > 0 is a tick of the running loop, 0 a renderOnce()
  stage.scope().onFrame((dt) => { g.ticking = dt > 0; return false; });
  // px: the drawing buffer's pixels when the draw was measured (a bigger canvas costs more: slow(px))
  function measure(ms, px) {
    g.px = px;
    g.samples.push(ms);
    if (g.samples.length > 3) g.samples.shift();
    const sorted = [...g.samples].sort((a, b) => a - b);
    g.cost = sorted.length < 2 ? 16 : sorted[sorted.length - 2];
  }
  function fresh() {
    g.samples = [];
    g.px = 0;
    g.cost = 16;
    if (g.probe) cancelAnimationFrame(g.probe);
    g.probe = 0;
  }
  // the 30 fps cap is the builder's (lifted while the preview borrows the stage); the spacing for a
  // device that can't keep up applies to whoever draws, so the page keeps answering taps on it
  const minGap = () => {
    const slow = g.cost > 120 ? Math.min(10000, g.cost * 2.5) : 0;
    return Math.max(g.on ? base : 0, slow);
  };
  function flush() {
    g.timer = 0;
    if (g.dirty && !stage.disposed && !g.paused && !g.held) stage.renderOnce();
  }
  r.render = (scene, camera) => {
    // only frames for the screen are spaced out: off-screen passes (the room environment's PMREM,
    // render targets) must always run, or metal and foil reflect a black room
    if (r.getRenderTarget() !== null) { orig(scene, camera); return; }
    if (g.paused || g.held) return;
    const now = performance.now();
    const wait = minGap() - (now - g.last);
    if (wait > 0) {
      g.dirty = true;
      // a running loop draws it on one of its next ticks; the timer is for a loop that sleeps first
      if (!g.timer) g.timer = setTimeout(flush, Math.ceil(wait) + (g.ticking ? 40 : 1));
      return;
    }
    g.last = now;
    g.dirty = false;
    orig(scene, camera);
    if (!g.probe && !document.hidden) {
      const vis = g.vis;
      const px = r.domElement.width * r.domElement.height;
      g.probe = requestAnimationFrame(() => {
        g.probe = 0;
        if (vis === g.vis && !document.hidden) measure(Math.min(4000, performance.now() - now), px);
      });
    }
  };
  g.release = () => { g.on = false; g.paused = false; g.held = false; g.heldBy = 0; fresh(); };
  g.engage = () => { g.on = true; fresh(); };
  /** Frames take far longer than a phone's budget (a software rasteriser, a struggling GPU). `px`: the
   *  canvas about to be drawn (the crafting screen is several times the band): the measured cost scales. */
  g.slow = (px = 0) => g.cost * (px && g.px ? Math.max(1, px / g.px) : 1) > 150;
  g.dispose = () => {
    document.removeEventListener('visibilitychange', onVis);
    clearTimeout(g.timer);
    if (g.probe) cancelAnimationFrame(g.probe);
    g.probe = 0;
    r.render = orig;
  };
  return g;
}

/* ================================================================ one view at a time, newest first
   The stage is lent to the preview and comes back (spec §6.10), and worlds are built asynchronously:
   a bench build that finishes after the hand-over, or a preview room that finishes after "Back to
   edit", would leave the stage showing a world that is about to go, and then nothing. Every scope that
   views the stage is stacked; when the one showing ends, the newest one still alive shows again. */
function installViewStack(stage) {
  const stack = []; // { s, scene, camera, view }
  const make = stage.scope;
  stage.scope = (...args) => {
    const s = make(...args);
    const view = s.view;
    const end = s.end;
    const remove = () => { const i = stack.findIndex((e) => e.s === s); if (i >= 0) stack.splice(i, 1); };
    s.view = (scene, camera) => {
      remove();
      if (scene) stack.push({ s, scene, camera, view });
      view(scene, camera);
    };
    s.end = () => {
      const top = stack.length > 0 && stack[stack.length - 1].s === s;
      remove();
      end();
      if (top && stack.length) { const e = stack[stack.length - 1]; e.view(e.scene, e.camera); }
    };
    return s;
  };
}
