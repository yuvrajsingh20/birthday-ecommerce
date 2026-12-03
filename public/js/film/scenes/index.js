/**
 * Scene order for the gift film. Each scene is a module (./<id>.js) plus a stylesheet
 * (/css/scenes/<id>.css). Both load on demand, so one failing scene never blocks the gift.
 *
 * The birthday video plays between the letter and the finale when one is configured (VIDEO_URL,
 * or public/video/birthday-wish.mp4). Without a video, the fireworks scene takes its place.
 */
import { getConfig } from '../../core/api.js';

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
  let list = ids;
  if (list.includes('video') || list.includes('fireworks')) {
    const video = await videoUrl();
    // No video: drop that scene. A video: it replaces the fireworks when both are queued.
    list = list.filter((id) => (id === 'video' ? !!video : id === 'fireworks' ? !(video && list.includes('video')) : true));
  }
  const mods = await Promise.all(list.map(async (id) => {
    try {
      const [mod] = await Promise.all([import(`./${id}.js`), loadSceneCss(id)]);
      return mod.default;
    } catch (err) {
      console.error(`[film] could not load scene "${id}"`, err);
      return null;
    }
  }));
  return mods.filter(Boolean);
}
