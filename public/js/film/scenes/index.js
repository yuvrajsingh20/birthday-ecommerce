/**
 * Scene order for the gift film. Each scene is a module (./<id>.js) plus a stylesheet
 * (/css/scenes/<id>.css). Both load on demand, so one failing scene never blocks the gift.
 */
export const SCENE_IDS = ['archery', 'tree', 'cake', 'balloons', 'memories', 'letter', 'fireworks', 'finale'];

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

export async function loadScenes(ids = SCENE_IDS) {
  const mods = await Promise.all(ids.map(async (id) => {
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
