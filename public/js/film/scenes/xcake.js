/**
 * Christmas cake, steps 3 to 5.
 * The approved chocolate cake appears with two unlit striped candles.
 * Each candle lights only when it is tapped.
 * After both are lit, the visitor blows them out with the microphone or a tap.
 * A knife cuts the cake and a slice is served, then the scene ends so Santa can arrive.
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate, abortError } from '../../core/dom.js';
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

function flame() {
  return fromHTML(`<span class="xc-flame" aria-hidden="true"><span class="xc-flame__glow"></span><span class="xc-flame__outer"></span><span class="xc-flame__mid"></span><span class="xc-flame__core"></span></span><span class="xc-cast" aria-hidden="true"></span>`);
}

function smoke() {
  return fromHTML(`<span class="xc-smoke" aria-hidden="true"><i></i><i></i><i></i></span>`);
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

function knife() {
  return fromHTML(`<svg class="xc-knife" viewBox="0 0 60 220" aria-hidden="true" focusable="false">
    <defs><linearGradient id="xc-blade" x1="0" x2="1"><stop offset="0" stop-color="#f7f7f7"/><stop offset=".5" stop-color="#c9ced6"/><stop offset="1" stop-color="#8e959f"/></linearGradient></defs>
    <path d="M22 8C22 2 38 2 38 8V78H22Z" fill="#5a2a1c"/>
    <path d="M20 76H40L38 206Q30 218 22 206Z" fill="url(#xc-blade)"/>
    <path d="M26 84V196" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>
  </svg>`);
}

function servedSlice() {
  return fromHTML(`<svg class="xc-slice" viewBox="0 0 240 190" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="xc-slice-face" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4a2314"/>
        <stop offset=".22" stop-color="#8a4b2c"/>
        <stop offset=".28" stop-color="#35170c"/>
        <stop offset=".52" stop-color="#4c2514"/>
        <stop offset=".58" stop-color="#8a4b2c"/>
        <stop offset=".64" stop-color="#35170c"/>
        <stop offset=".86" stop-color="#472214"/>
        <stop offset="1" stop-color="#2d130a"/>
      </linearGradient>
    </defs>
    <ellipse cx="120" cy="166" rx="112" ry="18" fill="#f8efe3"/>
    <ellipse cx="120" cy="162" rx="98" ry="13" fill="none" stroke="#E8B85B" stroke-width="2.5"/>
    <path d="M178 72Q205 86 204 112V137Q199 146 184 146L176 140V84Z" fill="#3a1a0d"/>
    <path d="M184 84Q198 92 198 112V136" fill="none" stroke="#5a2c18" stroke-width="3" opacity=".7"/>
    <path d="M48 66L118 104L184 70V82L118 116L48 78Z" fill="#f6e6d4"/>
    <path d="M48 78L118 116V156Q82 154 48 140Z" fill="url(#xc-slice-face)"/>
    <path d="M118 116L184 82V140Q151 154 118 156Z" fill="#35170c"/>
    <path d="M54 96L114 126" stroke="#9a5734" stroke-width="5" stroke-linecap="round" opacity=".85"/>
    <path d="M54 116L114 144" stroke="#9a5734" stroke-width="5" stroke-linecap="round" opacity=".8"/>
    <path d="M54 106L114 135" stroke="#f1dcc8" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
    <path d="M124 126L178 99" stroke="#7d4226" stroke-width="4" stroke-linecap="round" opacity=".8"/>
    <path d="M124 143L178 116" stroke="#7d4226" stroke-width="4" stroke-linecap="round" opacity=".75"/>
    <path d="M48 66L118 104L184 70" fill="none" stroke="#fff8ef" stroke-width="3" stroke-linejoin="round"/>
    <path d="M48 66Q74 48 118 52Q152 46 184 70L118 104Z" fill="#fff8ef"/>
    <path d="M184 70Q198 78 200 90Q192 96 188 90Q188 82 184 78Z" fill="#fff1e3"/>
    <path d="M62 70Q68 84 74 86Q78 78 76 68Z" fill="#fff1e3"/>
    <path d="M132 76Q136 90 143 91Q147 84 144 72Z" fill="#fff1e3"/>
    <path d="M84 62L108 54L122 65L98 75Z" fill="#174B35"/>
    <path d="M112 66L136 56L158 66L134 77Z" fill="#1f6242"/>
    <circle cx="108" cy="64" r="6" fill="#B51F32"/>
    <circle cx="120" cy="65" r="6" fill="#c4263a"/>
    <circle cx="114" cy="56" r="6" fill="#d3323f"/>
  </svg>`);
}

export async function playChristmasCake(stage, ctx) {
  const { signal } = ctx;
  const reduced = prefersReducedMotion();
  stage.classList.add('is-xcake');

  const prompt = h('p', { class: 'xc-prompt', attrs: { 'aria-live': 'polite' } });
  const art = h('img', {
    class: 'xc-cake-img',
    attrs: { src: '/img/christmas/cake-reference.png', alt: '', draggable: 'false', decoding: 'async' },
  });
  // The removed wedge is cut out of the cake picture. These faces line the two cut edges.
  const notch = fromHTML(`<svg class="xc-notch" viewBox="0 0 912 1024" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="xc-cut-left" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#7a3d22"/>
        <stop offset="1" stop-color="#4a2314"/>
      </linearGradient>
      <linearGradient id="xc-cut-right" x1="1" y1="0" x2="0" y2="0">
        <stop offset="0" stop-color="#65321c"/>
        <stop offset="1" stop-color="#3a1b0e"/>
      </linearGradient>
    </defs>
    <path d="M456 604L398 626L456 652Z" fill="#4a2414"/>
    <path d="M456 604L514 626L456 652Z" fill="#35180c"/>
    <path d="M398 626L456 652L456 760L438 756Z" fill="url(#xc-cut-left)"/>
    <path d="M514 626L456 652L456 760L474 756Z" fill="url(#xc-cut-right)"/>
    <path d="M410 674Q430 680 450 680" stroke="#9a5432" stroke-width="6" stroke-linecap="round" opacity=".85"/>
    <path d="M418 714Q434 719 450 719" stroke="#8c4a2b" stroke-width="6" stroke-linecap="round" opacity=".8"/>
    <path d="M428 744Q438 747 450 747" stroke="#9a5432" stroke-width="5" stroke-linecap="round" opacity=".75"/>
    <path d="M414 694Q432 700 450 700M423 730Q436 734 450 734" stroke="#efd8c2" stroke-width="3" stroke-linecap="round" opacity=".5"/>
    <path d="M462 680Q482 679 502 672" stroke="#7d4226" stroke-width="5" stroke-linecap="round" opacity=".8"/>
    <path d="M462 719Q478 718 494 712" stroke="#743c22" stroke-width="5" stroke-linecap="round" opacity=".75"/>
    <path d="M462 747Q474 746 484 742" stroke="#7d4226" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    <path d="M462 700Q480 699 498 692M462 734Q476 733 489 728" stroke="#e6ccb4" stroke-width="2.5" stroke-linecap="round" opacity=".45"/>
    <path d="M456 652L456 760" stroke="#1a0904" stroke-width="3" opacity=".7"/>
    <path d="M398 626L456 652L514 626" fill="none" stroke="#2a1209" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity=".75"/>
    <path d="M398 626Q392 642 398 650Q404 652 406 642Q405 634 402 627Z" fill="#fff1e3"/>
    <path d="M514 626Q520 642 514 650Q508 652 506 642Q507 634 510 627Z" fill="#fff1e3"/>
  </svg>`);
  const candles = [0, 1].map((i) => {
    const btn = h('button', {
      class: ['xc-candle', i === 0 ? 'is-left' : 'is-right'],
      type: 'button',
    }, flame(), smoke());
    return { btn, lit: false, i, side: i === 0 ? 'left' : 'right' };
  });
  const cake = h('div', { class: 'xc-cake' }, art, notch, ...candles.map((c) => c.btn), knife(), servedSlice());
  cake.setAttribute('role', 'group');
  art.alt = '';

  const tapBlow = h('button', { class: 'xc-action xc-action--tap', type: 'button' });
  const micBtn = h('button', { class: 'xc-action xc-action--mic', type: 'button' });
  const actions = h('div', { class: 'xc-actions' }, tapBlow, micBtn);
  actions.hidden = true;
  const ambient = h('div', { class: 'xc-ambient', attrs: { 'aria-hidden': 'true' } });
  for (let i = 0; i < 14; i++) {
    const speck = h('span', { class: i % 4 === 0 ? 'xc-spark' : 'xc-flake' });
    speck.style.setProperty('--x', `${(7 + i * 37) % 96}%`);
    speck.style.setProperty('--y', `${(9 + i * 23) % 88}%`);
    speck.style.setProperty('--d', `${(6 + (i % 5) * 1.3).toFixed(1)}s`);
    speck.style.setProperty('--delay', `${(-(i * 0.7)).toFixed(1)}s`);
    ambient.append(speck);
  }
  const wrap = h('div', { class: 'xc-wrap' }, prompt, cake, actions);
  stage.append(ambient, wrap);

  let phase = 'light';
  let leftLit = false;
  let rightLit = false;
  const render = () => {
    cake.setAttribute('aria-label', ctx.t('xcake.art'));
    candles.forEach((c) => {
      const key = c.btn.classList.contains('is-out') ? 'xcake.candleOut' : c.lit ? 'xcake.candleLit' : 'xcake.candle';
      c.btn.setAttribute('aria-label', ctx.t(key, { n: c.i + 1 }));
    });
    const lit = Number(leftLit) + Number(rightLit);
    if (phase === 'light') prompt.textContent = ctx.t(lit === 2 ? 'xcake.blow' : lit === 1 ? 'xcake.oneMore' : 'xcake.light');
    else if (phase === 'blow') prompt.textContent = ctx.t(micState === 'listening' ? 'xcake.listening' : micState === 'unavailable' ? 'xcake.micUnavailable' : 'xcake.blow');
    else if (phase === 'cut') prompt.textContent = ctx.t('xcake.cutting');
    else if (phase === 'done') prompt.textContent = ctx.t('xcake.served');
    tapBlow.textContent = ctx.t('xcake.tapBlow');
    micBtn.textContent = ctx.t('xcake.mic');
  };
  let micState = 'idle';
  render();
  ctx.onLang(render);

  animate(cake, [
    { opacity: 0, transform: 'translateY(28px) scale(0.94)' },
    { opacity: 1, transform: 'none' },
  ], { duration: reduced ? 200 : 800, essential: true });

  /* ---------- light each candle independently ---------- */
  let resolveLit;
  const allLit = new Promise((r) => { resolveLit = r; });
  const light = (c) => {
    if (phase !== 'light' || signal.aborted) return;
    if (c.side === 'left' ? leftLit : rightLit) return;
    if (c.side === 'left') leftLit = true;
    else rightLit = true;
    c.lit = true;
    c.btn.classList.add('is-lit');
    c.btn.setAttribute('aria-disabled', 'true');
    try { ctx.audio.sfx('light'); } catch { /* optional */ }
    vibrate(8);
    const r = c.btn.getBoundingClientRect();
    if (!reduced) ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.top + 8, count: 7, radius: 20, colors: ['#fff6c8', '#ffd166', '#ffffff'] });
    render();
    if (leftLit && rightLit) resolveLit();
  };
  for (const c of candles) {
    ctx.listen(c.btn, 'click', (e) => {
      e.stopPropagation();
      light(c);
    });
  }
  await untilAbort(allLit, signal);
  if (signal.aborted) throw abortError();

  /* ---------- blow: only once both candles are lit ---------- */
  if (!(leftLit && rightLit)) return;
  phase = 'blow';
  render();
  // Let both flames be seen together before the blow controls appear.
  await ctx.sleep(reduced ? 150 : 650);
  for (const c of candles) {
    c.btn.tabIndex = -1;
    c.btn.disabled = true;
  }
  actions.hidden = false;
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
  ctx.listen(cake, 'click', (e) => {
    if (phase !== 'blow') return;
    if (e.target.closest('.xc-candle')) return;
    blow();
  });

  const micSupported = !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  if (!micSupported) micBtn.hidden = true;

  let asking = false;
  ctx.listen(micBtn, 'click', async () => {
    if (asking || blowDone || phase !== 'blow' || !micSupported) return;
    asking = true;
    micBtn.disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (signal.aborted || blowDone) { stopMic(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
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
  if (signal.aborted) throw abortError();
  actions.hidden = true;
  phase = 'out';
  stage.classList.add('is-blown');
  try { ctx.audio.sfx('whoosh'); } catch { /* optional */ }
  for (const c of candles) {
    c.btn.classList.remove('is-lit');
    c.btn.classList.add('is-out');
  }
  render();
  await ctx.sleep(reduced ? 300 : 950);

  /* ---------- cut and serve ---------- */
  phase = 'cut';
  render();
  stage.classList.add('is-cutting');
  try { ctx.audio.sfx('slice'); } catch { /* optional */ }
  await ctx.sleep(reduced ? 250 : 900);
  stage.classList.add('is-cut');
  await ctx.sleep(reduced ? 250 : 1300);
  phase = 'done';
  render();
  if (!reduced) {
    const r = cake.getBoundingClientRect();
    ctx.fx.sparkles({ x: r.left + r.width * 0.78, y: r.top + r.height * 0.72, count: 10, radius: 36, colors: ['#fff1b8', '#E8B85B', '#ffffff'] });
  }
  await ctx.sleep(reduced ? 300 : 700);
}
