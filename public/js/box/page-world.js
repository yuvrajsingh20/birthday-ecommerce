/**
 * The 3D box world for a page (the recipient's gift page, or the creator's preview): one WebGL canvas
 * in a fixed layer behind the lock screen and the gate, which the film then adopts (no cut, no second
 * context).
 *
 *   const w3d = await makePageWorld(gift, { lang });   // null if the device can't run it
 *   showLock({ ..., world: w3d && w3d.world });
 *   createPlayer({ ..., stage3d: w3d && w3d.stage, world: w3d && w3d.world });  then w3d.release()
 *   w3d.dispose()   when the page part goes away. Before release(): frees the world and the canvas.
 *                   After release(): the player owns (and has freed) the world; this frees the canvas.
 *
 * `gift` may be partial (the lock screen only knows the public meta: names + PIN length); give the
 * world the full gift with world.setGift() once it is known.
 *
 * Builder (one WebGL context per page): pass the workbench's stage as { stage } and its canvas is reused
 * (moved into the page layer) instead of making a second context. A stage passed in is never disposed
 * here: its owner (the workbench) keeps it, and gets it back with stage.mount(itsHost) afterwards.
 */
import { h } from '../core/dom.js';
import { use3d } from '../film/scenes/index.js';

export async function makePageWorld(gift, { lang = 'en', mount = document.body, stage: given = null } = {}) {
  if (!given && !use3d()) return null;
  const host = h('div', { class: 'world-layer', attrs: { 'aria-hidden': 'true' } });
  mount.appendChild(host);
  let stage = given;
  let world = null;
  try {
    if (stage) stage.mount(host);
    else {
      const { createStage } = await import('../three/stage.js');
      stage = await createStage(host, { className: 'world-layer__canvas' });
    }
    const { createFilmWorld } = await import('./film-world.js');
    world = await createFilmWorld(stage, gift, { lang });
  } catch (err) {
    console.error('[world] 3D unavailable, using the classic screens', err);
    if (world) world.dispose();
    if (stage && !given) stage.dispose();
    host.remove();
    return null;
  }
  let released = false;
  return {
    stage,
    world,
    host,
    /** The film has adopted the canvas: drop the now-empty page layer. */
    release() { released = true; host.remove(); },
    /** True when the stage came from the caller (the workbench): it is not disposed here. */
    borrowed: Boolean(given),
    dispose() {
      if (!released) { host.remove(); world.dispose(); }
      if (!given) stage.dispose();
    },
  };
}
