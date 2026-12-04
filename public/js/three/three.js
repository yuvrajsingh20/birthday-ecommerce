/**
 * The one place app code imports Three.js from. The vendored bundle (scripts/vendor-three.mjs) is
 * Three.js r187 plus a few addons, as a single ES module: no CDN, no import map.
 *
 *   import * as THREE from '../three/three.js';
 *
 * Import this module dynamically (await import(...)) from code that runs before a 3D view is
 * actually needed, so phones only download it (~180 KB compressed) when it will be used.
 */
export * from '../../vendor/three/three.module.min.js';
