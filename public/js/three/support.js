/**
 * Can this device run the 3D views, and how hard should they work? Cheap to call (no Three.js
 * import, one throwaway WebGL2 context, result cached).
 *
 * webglSupport() -> {
 *   ok: boolean,               // false: play the classic (DOM) scenes instead (no WebGL2, or a software
 *                              // rasteriser: the box world is too heavy to draw on the CPU)
 *   tier: 'low'|'mid'|'high',  // drives DPR cap, shadows, particle counts
 *   reason: string,            // why it is not ok / why it is low (for logs)
 *   maxTexture: number,
 *   software: boolean,         // a software rasteriser (SwiftShader, llvmpipe)
 * }
 *
 * Overrides for testing: ?gl=off (classic scenes), ?gl=low|mid|high (force a tier), and
 * localStorage 'bd.gl' with the same values.
 */
let cached = null;

const LOW_GPU = /(Mali-[2-4]\d{2}|Mali-T[67]|Adreno \(TM\) [2-4]\d{2}|Adreno \(TM\) 50\d|PowerVR SGX|PowerVR Rogue GE|Intel\(R\) HD Graphics [2-4]\d{3}|GC[0-9]{3,4})/i;
const SOFTWARE = /(SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render)/i;

function override() {
  let v = '';
  try { v = new URLSearchParams(location.search).get('gl') || ''; } catch { /* ignore */ }
  if (!v) { try { v = localStorage.getItem('bd.gl') || ''; } catch { /* ignore */ } }
  return ['off', 'low', 'mid', 'high'].includes(v) ? v : '';
}

export function webglSupport() {
  if (cached) return cached;
  const forced = override();
  if (forced === 'off') return (cached = { ok: false, tier: 'low', reason: 'forced off', maxTexture: 0, software: false });

  let gl = null;
  let canvas = null;
  try {
    canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false });
  } catch { gl = null; }
  if (!gl) return (cached = { ok: false, tier: 'low', reason: 'no webgl2', maxTexture: 0, software: false });

  let renderer = '';
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '';
  } catch { /* some browsers hide it */ }
  const maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048;
  try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
  canvas.width = canvas.height = 1;

  const software = SOFTWARE.test(renderer);
  const mem = Number(navigator.deviceMemory) || 4;
  const cores = Number(navigator.hardwareConcurrency) || 4;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const small = Math.min(screen.width || 0, screen.height || 0) > 0 && Math.min(screen.width, screen.height) < 360;

  // No GPU (blocklisted driver, headless browser): the classic scenes run far better than a CPU-drawn
  // 3D world. ?gl=low|mid|high still forces the 3D path (for testing).
  if (software && !forced) return (cached = { ok: false, tier: 'low', reason: 'software renderer', maxTexture, software });
  let tier = 'mid';
  let reason = '';
  if (software) { tier = 'low'; reason = 'software renderer'; }
  else if (LOW_GPU.test(renderer)) { tier = 'low'; reason = 'older GPU'; }
  else if (mem <= 2 || cores <= 4) { tier = 'low'; reason = 'low memory or cores'; }
  else if (saveData) { tier = 'low'; reason = 'data saver'; }
  else if (maxTexture < 4096) { tier = 'low'; reason = 'small max texture'; }
  else if (mem >= 8 && cores >= 8 && !small) tier = 'high';
  if (forced) { tier = forced; reason = 'forced'; }

  return (cached = { ok: true, tier, reason, maxTexture, software });
}

/** Per-tier knobs shared by every 3D view. Scenes read these instead of inventing their own. */
export const TIERS = Object.freeze({
  low: Object.freeze({ dpr: 1, shadows: false, shadowMap: 0, antialias: false, particles: 0.4, segments: 0.6 }),
  mid: Object.freeze({ dpr: 1.6, shadows: true, shadowMap: 1024, antialias: true, particles: 0.75, segments: 0.85 }),
  high: Object.freeze({ dpr: 2, shadows: true, shadowMap: 2048, antialias: true, particles: 1, segments: 1 }),
});
