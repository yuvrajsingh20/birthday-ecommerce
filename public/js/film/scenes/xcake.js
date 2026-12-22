/**
 * Christmas cake, steps 3 to 5.
 * The approved 3D cake (a real cut-out of cake-reference.png) rises in with two unlit candy-cane candles.
 * Each candle lights only when it is tapped. After both are lit, the visitor blows them out with the
 * microphone (only after choosing it) or a tap. Smoke rises from both wicks, a knife makes two cuts,
 * the wedge comes out of the cake and is served on a plate, then the scene ends so Santa can arrive.
 *
 * Layout: the cake <img> sits in normal flow with width/height attributes, so .xc-cake always takes its
 * size from the picture (a browser that drops a dvh width falls back to vh/vw widths, never to 0 x 0).
 * Candles, flames, smoke, knife, cut and slice are placed in % of that picture box.
 */
import { h, prefersReducedMotion, vibrate, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';

register({
  en: {
    'xcake.art': 'A chocolate Christmas cake with white icing, a Merry Christmas topper and two unlit candles',
    'xcake.light': 'Tap each candle to light it',
    'xcake.oneMore': 'Tap the other candle to light it',
    'xcake.candle': 'Light candle {n}',
    'xcake.candleLit': 'Candle {n} is lit',
    'xcake.candleOut': 'Candle {n} is out',
    'xcake.blow': 'Blow out the candles',
    'xcake.tapBlow': 'Tap to blow out the candles',
    'xcake.mic': 'Use microphone to blow',
    'xcake.listening': 'Listening… blow toward your phone',
    'xcake.micUnavailable': 'Microphone unavailable. Tap to blow out the candles.',
    'xcake.cutting': 'Cutting a slice…',
    'xcake.served': 'A slice for you',
  },
  hi: {
    'xcake.art': 'सफ़ेद आइसिंग, मैरी क्रिसमस टॉपर और दो बिना जली मोमबत्तियों वाला चॉकलेट क्रिसमस केक',
    'xcake.light': 'हर मोमबत्ती को जलाने के लिए उस पर टैप कीजिए',
    'xcake.oneMore': 'दूसरी मोमबत्ती जलाने के लिए उस पर टैप कीजिए',
    'xcake.candle': 'मोमबत्ती {n} जलाइए',
    'xcake.candleLit': 'मोमबत्ती {n} जल गई है',
    'xcake.candleOut': 'मोमबत्ती {n} बुझ गई है',
    'xcake.blow': 'मोमबत्तियाँ बुझाइए',
    'xcake.tapBlow': 'मोमबत्तियाँ बुझाने के लिए टैप कीजिए',
    'xcake.mic': 'फूँक मारने के लिए माइक्रोफ़ोन इस्तेमाल कीजिए',
    'xcake.listening': 'सुन रहे हैं… फ़ोन की ओर फूँक मारिए',
    'xcake.micUnavailable': 'माइक्रोफ़ोन उपलब्ध नहीं है। मोमबत्तियाँ बुझाने के लिए टैप कीजिए।',
    'xcake.cutting': 'टुकड़ा काटा जा रहा है…',
    'xcake.served': 'आपके लिए एक टुकड़ा',
  },
});

/*
 * Raster art in /img/christmas/film/cake/ (WebP with real alpha), all in the same pixel space:
 *   cake.webp    976 x 1129  cake-reference.png lifted from its background (Vision subject cut-out), trimmed
 *                            to cake + stand (reference px x 176..734, y 246..891) and upscaled 1.75x.
 *   cut.webp     291 x 438   the gap left by the slice: both cut faces (sponge, two filling bands, icing cap)
 *                            and the stand plate under it, rendered from the cake's own colours and bands.
 *                            Sits at (343, 500) = (35.143%, 44.287%).
 *   slice.webp   291 x 438   the wedge exactly as it sits in the cake (same rect as cut.webp).
 *   holly.webp   390 x 150   holly and berries, which stay on the cake; at (306, 428) = (31.352%, 37.910%).
 *   served.webp, plate.webp  the slice turned to show its layers, and an ivory plate with a gold ring.
 *   knife.webp, flame.webp, smoke.webp  sprites at the same pixel density.
 * Measured on cake.webp's pixels (x, y in px, then % of 976 x 1129):
 *   wick tips       left (245.4, 123) = (25.147%, 10.895%)   right (738.5, 124) = (75.666%, 10.983%)
 *   candle wax tops y 159 = 14.08%; gold holders y 443..473 = 39.2%..41.9%
 *   cut lines       x 367.1 / 609.4 = 37.62% / 62.44%, from the top rim y 598 (52.95%) to the stand y 919 (81.37%)
 * The flame sprite's base is its bottom edge; it is set 5 px below the wick tip so the blue root wraps it.
 * cake.css holds these numbers as percentages.
 */
const ART_DIR = '/img/christmas/film/cake/';
const ART = {
  cake: ['cake.webp', 976, 1129],
  cut: ['cut.webp', 291, 438],
  piece: ['slice.webp', 291, 438],
  holly: ['holly.webp', 390, 150],
  plate: ['plate.webp', 349, 134],
  served: ['served.webp', 236, 235],
  knife: ['knife.webp', 96, 540],
  flame: ['flame.webp', 72, 200],
  smoke: ['smoke.webp', 90, 300],
};
const DECODE_WAIT = 1500;
const ART_WAIT = 10000;
const ART_RETRY_WAIT = 6000;
const ART_FADE = 600; // .xc-art fades in over 0.5 s once decoded

const warmed = new Map();
/** Fetch and decode the cake art ahead of time (cake.js preload calls this while the greeting plays). */
export function preloadChristmasCake() {
  for (const [file] of Object.values(ART)) {
    if (warmed.has(file)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = ART_DIR + file;
    warmed.set(file, img); // keep a reference so the decoded picture stays in the memory cache
    if (img.decode) img.decode().catch(() => {});
  }
}

function picture(key, cls) {
  const [file, width, height] = ART[key];
  return h('img', {
    class: cls,
    attrs: { src: ART_DIR + file, width, height, alt: '', draggable: 'false', decoding: 'async' },
  });
}

/** Resolve with the promise, or reject when the scene is torn down. */
function untilAbort(promise, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then((value) => {
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    }, (err) => {
      signal.removeEventListener('abort', onAbort);
      reject(err);
    });
  });
}

/** Resolves once the picture is decoded and can paint (or has failed: never blocks the film). */
function decoded(img, ctx, loading = img.complete ? Promise.resolve() : settled(img, ctx)) {
  // The load event is the source of truth: some engines reject decode() early (or spuriously), or never
  // settle it, while the picture loads fine, so decode() only smooths the first paint of a loaded picture.
  return loading.then(() => {
    if (!img.decode || !img.naturalWidth) return undefined;
    return new Promise((resolve) => {
      const id = setTimeout(resolve, 600);
      ctx.cleanup(() => clearTimeout(id));
      img.decode().catch(() => {}).then(resolve);
    });
  });
}

/** The next load or error of the picture. */
function settled(img, ctx) {
  return new Promise((resolve) => {
    ctx.listen(img, 'load', resolve, { once: true });
    ctx.listen(img, 'error', resolve, { once: true });
  });
}

/** Wait until every picture is decoded (so nothing appears as an empty box), at most `ms`. */
function decodedOrTimeout(waits, ctx, ms = DECODE_WAIT) {
  const cap = new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    ctx.cleanup(() => clearTimeout(id));
  });
  return untilAbort(Promise.race([Promise.all(waits), cap]), ctx.signal);
}

export async function playChristmasCake(stage, ctx) {
  const { signal } = ctx;
  const reduced = prefersReducedMotion();
  const sfx = (name) => { try { ctx.audio.sfx(name); } catch { /* optional */ } };
  stage.classList.add('is-xcake');
  preloadChristmasCake();

  const prompt = h('p', { class: 'xc-prompt', attrs: { 'aria-live': 'polite' } });
  const art = picture('cake', 'xc-art');
  const layers = [
    h('span', { class: 'xc-cutline xc-cutline--l', attrs: { 'aria-hidden': 'true' } }),
    h('span', { class: 'xc-cutline xc-cutline--r', attrs: { 'aria-hidden': 'true' } }),
    picture('cut', 'xc-layer xc-cut'),
    picture('piece', 'xc-layer xc-piece'),
    picture('holly', 'xc-layer xc-holly'),
    picture('plate', 'xc-layer xc-plate'),
    picture('served', 'xc-layer xc-served'),
  ];
  const candles = ['l', 'r'].map((side, i) => {
    const btn = h('button', { class: ['xc-candle', side === 'l' ? 'is-left' : 'is-right'], type: 'button' });
    btn.disabled = true; // until the picture is decoded and on screen
    const wick = h('span', { class: `xc-wick xc-wick--${side}`, attrs: { 'aria-hidden': 'true' } });
    const fire = h('span', { class: `xc-fire xc-fire--${side}`, attrs: { 'aria-hidden': 'true' } },
      h('span', { class: 'xc-fire__glow' }), picture('flame', 'xc-flame'));
    const cast = h('span', { class: `xc-cast xc-cast--${side}`, attrs: { 'aria-hidden': 'true' } });
    const smoke = picture('smoke', `xc-layer xc-smoke xc-smoke--${side}`);
    return { btn, wick, fire, cast, smoke, side, i, lit: false };
  });
  const knife = picture('knife', 'xc-layer xc-knife');
  const knifeClip = h('span', { class: 'xc-knife-clip', attrs: { 'aria-hidden': 'true' } }, knife);
  const cake = h('div', { class: 'xc-cake', attrs: { role: 'group' } },
    art, ...layers,
    ...candles.map((c) => c.cast), ...candles.map((c) => c.wick), ...candles.map((c) => c.fire), ...candles.map((c) => c.smoke),
    knifeClip, ...candles.map((c) => c.btn));

  const tapBlow = h('button', { class: 'xc-action xc-action--tap', type: 'button' });
  const micBtn = h('button', { class: 'xc-action xc-action--mic', type: 'button' });
  const actions = h('div', { class: 'xc-actions' }, tapBlow, micBtn);
  const ambient = h('div', { class: 'xc-ambient', attrs: { 'aria-hidden': 'true' } });
  for (let i = 0; i < 9; i++) {
    const speck = h('span', { class: i % 3 === 0 ? 'xc-spark' : 'xc-flake' });
    speck.style.setProperty('--x', `${(6 + i * 41) % 94}%`);
    speck.style.setProperty('--y', `${(8 + i * 29) % 86}%`);
    speck.style.setProperty('--d', `${(5.5 + (i % 4) * 1.4).toFixed(1)}s`);
    speck.style.setProperty('--delay', `${(-(i * 0.9)).toFixed(1)}s`);
    ambient.append(speck);
  }
  const wrap = h('div', { class: 'xc-wrap is-loading' }, prompt, cake, actions);
  stage.append(ambient, wrap);

  let phase = 'load';
  let micState = 'idle';
  const render = () => {
    cake.setAttribute('aria-label', ctx.t('xcake.art'));
    for (const c of candles) {
      const key = c.btn.classList.contains('is-out') ? 'xcake.candleOut' : c.lit ? 'xcake.candleLit' : 'xcake.candle';
      c.btn.setAttribute('aria-label', ctx.t(key, { n: c.i + 1 }));
    }
    const lit = candles.filter((c) => c.lit).length;
    let text = '';
    if (phase === 'load' || phase === 'light') text = ctx.t(lit === 1 ? 'xcake.oneMore' : 'xcake.light');
    else if (phase === 'lit') text = ctx.t('xcake.blow');
    else if (phase === 'blow') text = ctx.t(micState === 'listening' ? 'xcake.listening' : micState === 'unavailable' ? 'xcake.micUnavailable' : 'xcake.blow');
    else if (phase === 'cut') text = ctx.t('xcake.cutting');
    else if (phase === 'done') text = ctx.t('xcake.served');
    prompt.textContent = text;
    tapBlow.textContent = ctx.t('xcake.tapBlow');
    micBtn.textContent = ctx.t('xcake.mic');
  };
  render();
  ctx.onLang(render);

  /* ---------- the pictures are decoded before anything appears; the candles wait for the cake itself */
  let artShownAt = 0;
  // Only a picture that really decoded is shown: a failed request must never leave candles on an empty stage.
  const showArt = () => {
    if (!art.naturalWidth || artShownAt) return;
    artShownAt = performance.now();
    cake.classList.add('has-art');
  };
  const artReady = decoded(art, ctx).then(showArt);
  const waits = [artReady, ...Array.from(cake.querySelectorAll('img')).filter((img) => img !== art).map((img) => decoded(img, ctx))];
  await decodedOrTimeout(waits, ctx);
  wrap.classList.remove('is-loading');
  wrap.classList.add('is-in');
  await ctx.sleep(reduced ? 200 : 700);
  // On a very slow line the cap above can win: no candle can be lit before the cake is on screen
  // (a request that never settles still cannot hold the film for more than ART_WAIT).
  await decodedOrTimeout([artReady], ctx, ART_WAIT);
  if (!artShownAt && art.complete) {
    // The request failed: ask once more after a moment, bypassing a bad cached copy.
    await ctx.sleep(800);
    const again = settled(art, ctx);
    art.src = `${ART_DIR}${ART.cake[0]}?retry=1`;
    await decodedOrTimeout([decoded(art, ctx, again).then(showArt)], ctx, ART_RETRY_WAIT);
  }
  // Still no cake: move on to Santa rather than offer candles that would float over an empty stage.
  if (!artShownAt) return;
  // A late picture is still fading in: the candles wait until the whole cake is visible.
  const fading = (reduced ? 300 : ART_FADE) - (performance.now() - artShownAt);
  if (fading > 0) await ctx.sleep(fading);
  phase = 'light';
  wrap.classList.add('is-ready', 'is-lighting');
  for (const c of candles) c.btn.disabled = false;
  render();

  /* ---------- light each candle independently */
  let resolveLit;
  const allLit = new Promise((r) => { resolveLit = r; });
  const light = (c) => {
    if (phase !== 'light' || signal.aborted || c.lit) return;
    c.lit = true;
    c.btn.classList.add('is-lit');
    c.btn.setAttribute('aria-disabled', 'true');
    cake.classList.add(`is-lit-${c.side}`);
    sfx('light');
    vibrate(8);
    if (!reduced) {
      const r = c.fire.getBoundingClientRect();
      ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.bottom - r.height * 0.3, count: 6, radius: 16, colors: ['#fff6c8', '#ffd166', '#ffffff'] });
    }
    render();
    if (candles.every((x) => x.lit)) resolveLit();
  };
  for (const c of candles) {
    ctx.listen(c.btn, 'click', (e) => {
      e.stopPropagation();
      light(c);
    });
  }
  await untilAbort(allLit, signal);

  /* ---------- blow: only once both candles are lit */
  phase = 'lit';
  wrap.classList.remove('is-lighting');
  render();
  // Let both flames be seen together before the blow controls appear.
  await ctx.sleep(reduced ? 150 : 650);
  for (const c of candles) {
    c.btn.tabIndex = -1;
    c.btn.disabled = true;
  }
  phase = 'blow';
  actions.classList.add('is-shown');
  render();

  let stream = null;
  let audioCtx = null;
  let micRaf = 0;
  const stopMic = () => {
    if (micRaf) cancelAnimationFrame(micRaf);
    micRaf = 0;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  };
  ctx.cleanup(stopMic);

  let resolveBlow;
  const blown = new Promise((r) => { resolveBlow = r; });
  let blowDone = false;
  const blow = () => {
    if (blowDone || phase !== 'blow') return;
    blowDone = true;
    stopMic();
    resolveBlow();
  };
  ctx.listen(tapBlow, 'click', blow);
  ctx.listen(cake, 'click', () => { if (phase === 'blow') blow(); });

  const micSupported = !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  if (!micSupported) micBtn.hidden = true;

  let asking = false;
  ctx.listen(micBtn, 'click', async () => {
    if (asking || blowDone || phase !== 'blow' || !micSupported) return;
    asking = true;
    micBtn.disabled = true;
    try {
      // Local analysis only: nothing is recorded, stored or sent.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (signal.aborted || blowDone) { stopMic(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      if (signal.aborted || blowDone || !audioCtx) { stopMic(); return; }
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      micState = 'listening';
      render();

      let baseline = 0;
      let samples = 0;
      const startedAt = performance.now();
      let loudSince = 0;
      const tick = () => {
        if (blowDone || signal.aborted || !audioCtx) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const elapsed = performance.now() - startedAt;
        if (elapsed < 500) {
          baseline += rms;
          samples++;
        }
        const base = samples ? baseline / samples : 0.02;
        const threshold = Math.max(0.08, base * 3.2);
        // A blow is a sustained sound (about a third of a second), not a click or a word.
        if (elapsed >= 500 && rms > threshold) {
          if (!loudSince) loudSince = performance.now();
          if (performance.now() - loudSince >= 320) {
            blow();
            return;
          }
        } else {
          loudSince = 0;
        }
        micRaf = requestAnimationFrame(tick);
      };
      micRaf = requestAnimationFrame(tick);
    } catch {
      stopMic();
      micState = 'unavailable';
      micBtn.hidden = true;
      render();
    } finally {
      asking = false;
    }
  });

  await untilAbort(blown, signal);
  actions.classList.remove('is-shown');
  phase = 'out';
  wrap.classList.add('is-blown');
  sfx('whoosh');
  for (const c of candles) {
    c.btn.classList.remove('is-lit');
    c.btn.classList.add('is-out');
  }
  render();
  await ctx.sleep(reduced ? 350 : 1150);

  /* ---------- the knife makes two cuts, then the slice comes out and is served */
  phase = 'cut';
  render();
  wrap.classList.add('is-cutting');
  if (reduced) {
    sfx('slice');
    await ctx.sleep(900);
  } else {
    await ctx.sleep(420);
    sfx('slice');
    await ctx.sleep(1010);
    sfx('slice');
    await ctx.sleep(820);
  }
  wrap.classList.add('is-serving');
  await ctx.sleep(reduced ? 450 : 1650);
  phase = 'done';
  wrap.classList.add('is-served');
  render();
  sfx('sparkle');
  if (!reduced) {
    const r = stage.querySelector('.xc-served').getBoundingClientRect();
    ctx.fx.sparkles({ x: r.left + r.width * 0.5, y: r.top + r.height * 0.35, count: 8, radius: 30, colors: ['#fff1b8', '#E8B85B', '#ffffff'] });
  }
  // Let the served slice and "A slice for you" be enjoyed before Santa arrives.
  await ctx.sleep(reduced ? 1200 : 1600);
}
