/**
 * Dev-only probe of the 3D film world inside the real player: the box on its table, the camera fitted
 * above the DOM title, a DOM button anchored over the brass lock (keyboard + screen readers), and a
 * Continue that ends the scene. /dev/film.html?scene=_probe&autostart=1&gl=high
 */
export default {
  id: 'probe',
  backdrop: 'none',
  chrome: 'dark',
  async play(stage, ctx) {
    const fw = await ctx.world();
    const s = await ctx.three();
    const T = fw.THREE;
    const title = document.createElement('h2');
    title.className = 'scene-title';
    title.textContent = `For ${ctx.names.toFirst}`;
    title.style.cssText = 'position:relative;z-index:2;margin:0;color:#F2E8D5;font-family:Eczar,serif;font-weight:800;font-size:clamp(28px,6vw,48px)';
    stage.appendChild(title);
    await fw.frame({ center: new T.Vector3(0.05, 0.72, 0.12), radius: 0.95, dir: new T.Vector3(0.3, 0.75, 0.8), safe: () => ({ top: 150, bottom: 120, left: 12, right: 12 }) }, { duration: 900 });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'probe-lock';
    btn.setAttribute('aria-label', 'Spin the dials');
    btn.style.cssText = 'border:2px dashed rgba(242,232,213,.6);border-radius:12px;background:transparent;z-index:3';
    stage.appendChild(btn);
    s.anchor(btn, fw.lock.object, { size: 0.42, minPx: 44 });
    ctx.listen(btn, 'click', () => { fw.lock.setDigits(String(Math.floor(1000 + Math.random() * 9000))); ctx.audio.sfx('ratchet'); });
    await ctx.sleep(400);
    btn.click();
    window.__probe = { anchored: btn.style.transform, size: btn.style.width };
    await ctx.continueButton({ label: 'Continue' });
  },
};
