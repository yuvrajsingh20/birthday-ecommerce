/**
 * Scene order for the gift film. Each scene is a module (./<id>.js) plus a stylesheet
 * (/css/scenes/<id>.css). Both load on demand, so one failing scene never blocks the gift.
 *
 * The birthday video plays between the letter and the finale when one is configured (VIDEO_URL,
 * or public/video/birthday-wish.mp4). Without a video, the fireworks scene takes its place.
 * The Christmas film has its own clip in the same place (CHRISTMAS_CLIP).
 */
import { getConfig } from '../../core/api.js';
import * as audio from '../../core/audio.js';
import { CHRISTMAS_SONG } from '../../core/audio.js';
import { isChristmas } from '../../core/occasion.js';

/** Built-in soundtracks (see scripts/make-music.mjs and public/audio/manifest.json). */
const THEMES = {
  acoustic: { themeUrl: '/audio/theme-acoustic.mp3', themeLoopSeconds: 82.1053 },
  musicbox: { themeUrl: '/audio/theme.mp3', themeLoopSeconds: 96 },
};

/**
 * The Christmas film has one soundtrack, CHRISTMAS_SONG (public/audio/christmas-main.mp3), from the
 * first tap to the finale: no carol, no birthday theme, no song from the server. Call this as soon as
 * a Christmas page's code runs: the song starts buffering at once, so the tap that starts the film
 * ("Unwrap it", the preview, the harness's Start) plays it without a wait. Its sound effects are kept
 * under it (softSfx). Safe to call again.
 */
export function useChristmasMusic() {
  audio.configure({ songUrl: CHRISTMAS_SONG, softSfx: true });
  audio.preload('theme');
}

/**
 * Point the audio engine at the right music: the Christmas song, or for a birthday the configured
 * track or one of the built-in themes.
 */
export function useConfiguredMusic(cfg) {
  if (isChristmas()) { useChristmasMusic(); return; }
  const music = (cfg && cfg.music) || {};
  audio.configure({ songUrl: null, softSfx: false }); // nothing to undo on a birthday page
  // Built-in theme: drop any hardcoded custom track so the seamless loop plays.
  if (music.url) audio.configure({ musicUrl: music.url });
  else if (THEMES[music.theme]) audio.configure({ musicUrl: '', ...THEMES[music.theme] });
}

async function applyMusicConfig() {
  // Christmas needs nothing from the server, so its film doesn't wait for an answer.
  if (isChristmas()) { useChristmasMusic(); return; }
  let cfg = null;
  try { cfg = await getConfig(); } catch { /* keep the defaults */ }
  useConfiguredMusic(cfg);
}

export const SCENE_IDS = ['archery', 'tree', 'cake', 'balloons', 'memories', 'letter', 'video', 'fireworks', 'finale'];
/**
 * The Christmas film:
 *   xtree    the star rises and the tree lights from top to bottom
 *   xgreet   Merry Christmas greeting
 *   cake     the cake, two candles to light, blow out and cut
 *   xsanta   Santa in the centre, with the reasons inside the presents
 *   memories the photo slideshow
 *   letter   the envelope and the personalized letter
 *   video    the Christmas clip, after the letter
 *   finale   the existing ending
 * To drop the clip, take 'video' out.
 */
export const CHRISTMAS_IDS = ['xtree', 'xgreet', 'cake', 'xsanta', 'memories', 'letter', 'video', 'finale'];
/** The clip in the Christmas film. VIDEO_URL is the birthday one and never changes this. */
const CHRISTMAS_CLIP = '/video/christmas-wish.mp4';

const cssLoads = new Map();

export function loadSceneCss(id) {
  // /christmas has the tree's stylesheet in its <head> already.
  if (document.querySelector(`head > link[rel="stylesheet"][href^="/css/scenes/${id}.css?"]`)) return Promise.resolve(true);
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

/** The film's video: the Christmas clip, or the configured birthday one (null when there is none). */
export async function videoUrl() {
  if (isChristmas()) return CHRISTMAS_CLIP;
  try {
    const cfg = await getConfig();
    return (cfg && cfg.video && cfg.video.url) || null;
  } catch {
    return null;
  }
}

export async function loadScenes(ids = SCENE_IDS) {
  const music = applyMusicConfig(); // alongside the scenes, not before them: a birthday asks the server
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
  await music;
  return mods.filter(Boolean);
}
