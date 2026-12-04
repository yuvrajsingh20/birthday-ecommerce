/**
 * Scene order for the gift film. Each scene is a module (./<id>.js) plus a stylesheet
 * (/css/scenes/<id>.css). Both load on demand, so one failing scene never blocks the gift.
 *
 * Scenes listed in SCENES_3D also have a 3D version (../scenes3d/<id>.js + /css/scenes3d/<id>.css),
 * played when the device can run WebGL2 (three/support.js). A 3D scene carries fallback(), which
 * loads the classic version: the player uses it when the 3D one can't run.
 *
 * The birthday video plays between the letter and the finale when one is configured (VIDEO_URL,
 * or public/video/birthday-wish.mp4). Without a video, the fireworks scene takes its place.
 */
import { getConfig } from '../../core/api.js';
import * as audio from '../../core/audio.js';
import { webglSupport } from '../../three/support.js';

/** Built-in soundtracks (see scripts/make-music.mjs and public/audio/manifest.json). */
const THEMES = {
  acoustic: { themeUrl: '/audio/theme-acoustic.mp3', themeLoopSeconds: 82.1053 },
  musicbox: { themeUrl: '/audio/theme.mp3', themeLoopSeconds: 96 },
};

/** Point the audio engine at the configured music: a licensed track, or one of the built-in themes. */
async function applyMusicConfig() {
  try {
    const cfg = await getConfig();
    const music = (cfg && cfg.music) || {};
    if (music.url) audio.configure({ musicUrl: music.url });
    else if (THEMES[music.theme]) audio.configure(THEMES[music.theme]);
  } catch { /* keep the defaults */ }
}

export const SCENE_IDS = ['archery', 'tree', 'cake', 'balloons', 'memories', 'letter', 'video', 'fireworks', 'finale'];

/** Scenes that have a 3D version in ../scenes3d/. */
export const SCENES_3D = new Set([]);

// Dev harness only (/dev/...): ?s3d=cake,letter also plays those scenes' 3D versions, so a 3D scene
// can be tried before it is listed above.
try {
  if (location.pathname.startsWith('/dev/')) {
    for (const id of (new URLSearchParams(location.search).get('s3d') || '').split(',')) if (SCENE_IDS.includes(id)) SCENES_3D.add(id);
  }
} catch { /* no location (tests) */ }

// QA on a real device before the switch flips: localStorage 'bd.scenes3d' = 'all' or 'cake,letter'
// plays those scenes in 3D on any page (and turns on the 3D lock, gate and workbench with them).
try {
  const ls = localStorage.getItem('bd.scenes3d') || '';
  for (const id of (ls === 'all' ? SCENE_IDS : ls.split(','))) if (SCENE_IDS.includes(id)) SCENES_3D.add(id);
} catch { /* no storage */ }

/**
 * One switch for the whole box (spec §7.2): the 3D lock, gate, workbench and film ship together, so
 * they are on only when every scene has a 3D version, or when a tester asks for 3D explicitly
 * (?gl=low|mid|high or localStorage 'bd.gl' forcing a tier, 'bd.scenes3d', or ?s3d= on /dev/).
 */
export function box3dOn() {
  if (SCENE_IDS.every((id) => SCENES_3D.has(id))) return true;
  try {
    const q = new URLSearchParams(location.search);
    const tiers = ['low', 'mid', 'high'];
    if (tiers.includes(q.get('gl') || '')) return true;
    if (tiers.includes(localStorage.getItem('bd.gl') || '')) return true;
    if (localStorage.getItem('bd.scenes3d')) return true;
    if (location.pathname.startsWith('/dev/') && q.get('s3d')) return true;
  } catch { /* no location or storage */ }
  return false;
}

/** True when this device should get the 3D box (WebGL2 works, the box is switched on; ?gl=off: never). */
export function use3d() {
  try { return webglSupport().ok && box3dOn(); } catch { return false; }
}

const cssLoads = new Map();

function loadCss(href) {
  if (!cssLoads.has(href)) {
    cssLoads.set(href, new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = () => resolve(true);
      link.onerror = () => resolve(false);
      document.head.appendChild(link);
    }));
  }
  return cssLoads.get(href);
}

export function loadSceneCss(id) {
  return loadCss(`/css/scenes/${id}.css`);
}

/** The configured birthday video URL, or null. */
export async function videoUrl() {
  try {
    const cfg = await getConfig();
    return (cfg && cfg.video && cfg.video.url) || null;
  } catch {
    return null;
  }
}

export async function loadScenes(ids = SCENE_IDS) {
  await applyMusicConfig();
  let list = ids;
  if (list.includes('video') || list.includes('fireworks')) {
    const video = await videoUrl();
    // No video: drop that scene. A video: it replaces the fireworks when both are queued.
    list = list.filter((id) => (id === 'video' ? !!video : id === 'fireworks' ? !(video && list.includes('video')) : true));
  }
  const three = use3d();
  const mods = await Promise.all(list.map(async (id) => {
    if (three && SCENES_3D.has(id)) {
      const mod = await loadVariant(id, '3d');
      if (mod) return { ...mod, fallback: () => classicScene(id) };
    }
    return loadVariant(id, 'classic');
  }));
  return mods.filter(Boolean);
}

const classicLoads = new Map();
/** The classic version of a scene (for a 3D scene that can't run). Never rejects to a missing scene. */
function classicScene(id) {
  if (!classicLoads.has(id)) {
    classicLoads.set(id, loadVariant(id, 'classic').then((mod) => mod || { id, backdrop: 'night', chrome: 'dark', play: async () => {} }));
  }
  return classicLoads.get(id);
}

async function loadVariant(id, variant) {
  const dir = variant === '3d' ? '../scenes3d' : '.';
  const css = variant === '3d' ? `/css/scenes3d/${id}.css` : `/css/scenes/${id}.css`;
  const load = (attempt) => import(attempt ? `${dir}/${id}.js?retry=${attempt}` : `${dir}/${id}.js`);
  loadCss(css);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const mod = await load(attempt);
      await loadCss(css);
      return mod.default;
    } catch (err) {
      // A brief network drop shouldn't cost the viewer a whole scene: try once more.
      if (attempt === 0) { await new Promise((r) => setTimeout(r, 800)); continue; }
      console.error(`[film] could not load ${variant} scene "${id}"`, err);
    }
  }
  return null;
}
