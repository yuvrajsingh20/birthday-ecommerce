/**
 * Image-based lighting without image files: the bundled RoomEnvironment, prefiltered once per
 * renderer (PMREM). Metals (brass, foil) need it to read as metal; paper barely uses it.
 *
 *   const env = roomEnvironment(THREE, renderer);   // cached; scene.environment = env or material.envMap = env
 */
const cache = new WeakMap();

export function roomEnvironment(THREE, renderer) {
  let tex = cache.get(renderer);
  if (tex) return tex;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.RoomEnvironment();
  tex = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  pmrem.dispose();
  cache.set(renderer, tex);
  return tex;
}
