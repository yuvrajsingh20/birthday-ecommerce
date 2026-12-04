/**
 * Scene order for the gift film. Each scene is a module (./<id>.js) plus a stylesheet
 * (/css/scenes/<id>.css). Both load on demand, so one failing scene never blocks the gift.
 *
 * The birthday video plays between the letter and the finale when one is configured (VIDEO_URL,
 * or public/video/birthday-wish.mp4). Without a video, the fireworks scene takes its place.
 */
import { getConfig } from '../../core/api.js';
import * as audio from '../../core/audio.js';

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
    else if (THEMES[music.theme]) {
      // Built-in theme: drop any hardcoded custom track so the seamless loop plays.
      audio.configure({ musicUrl: '', ...THEMES[music.theme] });
    }
  } catch { /* keep the defaults */ }
}

export const SCENE_IDS = ['archery', 'tree', 'cake', 'balloons', 'memories', 'letter', 'video', 'fireworks', 'finale'];

const cssLoads = new Map();

export function loadSceneCss(id) {
  if (!cssLoads.has(id)) {
    cssLoads.set(id, new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `/css/scenes/${id}.css`;
      link.onload = () => resolve(true);
      link.onerror = () => resolve(false);
      document.head.appendChild(link);
    }));
  }
  return cssLoads.get(id);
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
  const load = (id, attempt) => import(attempt ? `./${id}.js?retry=${attempt}` : `./${id}.js`);
  const mods = await Promise.all(list.map(async (id) => {
    loadSceneCss(id);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const mod = await load(id, attempt);
        await loadSceneCss(id);
        return mod.default;
      } catch (err) {
        // A brief network drop shouldn't cost the viewer a whole scene: try once more.
        if (attempt === 0) { await new Promise((r) => setTimeout(r, 800)); continue; }
        console.error(`[film] could not load scene "${id}"`, err);
      }
    }
    return null;
  }));
  return mods.filter(Boolean);
}
