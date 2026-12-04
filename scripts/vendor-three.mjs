/**
 * Rebuilds public/vendor/three/three.module.min.js: Three.js plus the few addons the 3D scenes use,
 * bundled and minified into ONE browser ES module. Three.js stopped shipping minified builds, and the
 * app has no build step and a CSP of script-src 'self' (no CDN, no import map for the addons' bare
 * "three" imports), so the bundle is made once here and committed.
 *
 *   node scripts/vendor-three.mjs            (needs network access for npm; nothing is installed in the project)
 *
 * To use another Three.js release, change THREE_VERSION, rebuild, and check the film still plays.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const THREE_VERSION = '0.187.0';
const ESBUILD_VERSION = '0.28.2';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'vendor', 'three', 'three.module.min.js');

// Everything the app may import from '/js/three/three.js'. Addons are listed explicitly.
const ENTRY = `
export * from 'three';
export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
export { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
`;

const BANNER = `/**
 * three.js r${THREE_VERSION.split('.')[1]} (+ addons: RoundedBoxGeometry, BufferGeometryUtils, SVGLoader, RoomEnvironment,
 * SimplexNoise, MeshSurfaceSampler), bundled by scripts/vendor-three.mjs.
 * @license MIT. Copyright © 2010-2025 three.js authors. https://github.com/mrdoob/three.js/blob/dev/LICENSE
 */`;

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'vendor-three-'));
try {
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: work, stdio: ['ignore', 'pipe', 'inherit'] }).toString();
  run('npm', ['init', '-y']);
  run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', `three@${THREE_VERSION}`, `esbuild@${ESBUILD_VERSION}`]);
  fs.writeFileSync(path.join(work, 'entry.js'), ENTRY);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  run(path.join(work, 'node_modules', '.bin', 'esbuild'), [
    'entry.js', '--bundle', '--format=esm', '--minify', '--target=es2020',
    '--legal-comments=none', `--banner:js=${BANNER}`, `--outfile=${OUT}`,
  ]);
  const size = fs.statSync(OUT).size;
  console.log(`wrote ${path.relative(ROOT, OUT)} (${(size / 1024).toFixed(0)} KB)`);
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
