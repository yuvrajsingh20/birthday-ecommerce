/**
 * Scene "xsanta": Santa arrives in the centre with a large gift bag.
 * Wrapped presents around him hold the reasons the sender wrote. Tap a present to read its reason.
 * When every reason has been read, Continue leads to the photo slideshow.
 */
import { h, fromHTML, animate, prefersReducedMotion, vibrate, clamp, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { WRAPS, giftBody, giftLid } from '../../art/santa.js';

register({
  en: {
    'xsanta.title': 'Santa is here!',
    'xsanta.open': 'Tap the presents to open them',
    'xsanta.done': 'Every gift is open',
    'xsanta.empty': 'Santa brought his gifts for you',
    'xsanta.gift': 'Open present {n}',
    'xsanta.next': 'Keep going ✨',
    'xsanta.art': 'Santa standing with a large gift bag',
  },
  hi: {
    'xsanta.title': 'सांता आ गए!',
    'xsanta.open': 'तोहफ़े खोलने के लिए उन पर टैप कीजिए',
    'xsanta.done': 'सारे तोहफ़े खुल गए',
    'xsanta.empty': 'सांता आपके लिए तोहफ़े लाए हैं',
    'xsanta.gift': 'तोहफ़ा {n} खोलिए',
    'xsanta.next': 'आगे चलिए ✨',
    'xsanta.art': 'बड़े तोहफ़ों के थैले के साथ खड़े सांता',
  },
});

function santaArt(id) {
  return `<svg class="xs-santa__art" viewBox="0 0 360 460" role="img" aria-label="">
    <defs>
      <linearGradient id="${id}-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e23b48"/><stop offset=".55" stop-color="#B51F32"/><stop offset="1" stop-color="#7d1020"/></linearGradient>
      <linearGradient id="${id}-sack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9904c"/><stop offset=".6" stop-color="#94602c"/><stop offset="1" stop-color="#5e3818"/></linearGradient>
      <radialGradient id="${id}-skin" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffe0c8"/><stop offset="1" stop-color="#f0b48e"/></radialGradient>
      <linearGradient id="${id}-fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e4dcd4"/></linearGradient>
    </defs>
    <ellipse cx="180" cy="444" rx="150" ry="14" fill="#260611" opacity=".45"/>

    <!-- gift bag -->
    <g transform="translate(222 214) scale(1.1) translate(-236 -214)">
      <path d="M236 250C250 214 330 206 344 246C356 300 352 390 330 424C300 442 250 440 232 420C218 380 220 300 236 250Z" fill="url(#${id}-sack)"/>
      <path d="M250 270C270 250 320 250 334 276" fill="none" stroke="#e2b57a" stroke-width="5" opacity=".45" stroke-linecap="round"/>
      <path d="M244 246C252 226 270 220 282 232C292 214 316 214 326 232C334 224 342 232 342 246Z" fill="#7a4a20"/>
      <path d="M276 226C272 206 292 198 300 214" fill="none" stroke="#E8B85B" stroke-width="6" stroke-linecap="round"/>
      <rect x="286" y="300" width="34" height="34" rx="4" fill="#B51F32" transform="rotate(12 303 317)"/>
      <rect x="300" y="300" width="6" height="34" fill="#E8B85B" transform="rotate(12 303 317)"/>
      <rect x="250" y="350" width="30" height="28" rx="4" fill="#174B35" transform="rotate(-10 265 364)"/>
    </g>

    <!-- legs and boots -->
    <path d="M112 350H160V414H112Z" fill="url(#${id}-red)"/>
    <path d="M178 350H226V414H178Z" fill="url(#${id}-red)"/>
    <path d="M104 430V410C104 400 112 396 124 396H160C166 396 168 402 168 410V432C168 440 160 442 150 442H112C104 442 104 438 104 430Z" fill="#1d1214"/>
    <path d="M172 430V410C172 400 180 396 192 396H228C240 396 246 404 246 416V432C246 440 238 442 228 442H180C174 442 172 438 172 430Z" fill="#1d1214"/>
    <path d="M112 404H160M178 404H228" stroke="#3a2a2c" stroke-width="3"/>

    <!-- coat -->
    <path d="M92 190C110 160 140 150 170 150C204 150 232 162 246 192C258 240 256 310 246 362H94C82 310 80 238 92 190Z" fill="url(#${id}-red)"/>
    <path d="M160 160H180V360H160Z" fill="url(#${id}-fur)"/>
    <path d="M92 344H248V370H92Z" fill="url(#${id}-fur)"/>
    <rect x="96" y="286" width="146" height="24" rx="3" fill="#171012"/>
    <rect x="154" y="281" width="32" height="34" rx="5" fill="none" stroke="#E8B85B" stroke-width="5"/>
    <circle cx="170" cy="200" r="4" fill="#E8B85B"/>
    <circle cx="170" cy="230" r="4" fill="#E8B85B"/>
    <circle cx="170" cy="260" r="4" fill="#E8B85B"/>

    <!-- arms -->
    <path d="M98 196C70 220 58 262 66 300C70 316 92 316 96 300C98 270 106 244 120 226Z" fill="url(#${id}-red)"/>
    <path d="M240 196C262 214 276 236 282 262C286 278 266 288 258 274C250 252 240 236 226 224Z" fill="url(#${id}-red)"/>
    <ellipse cx="80" cy="306" rx="17" ry="13" fill="url(#${id}-fur)"/>
    <ellipse cx="270" cy="276" rx="16" ry="13" fill="url(#${id}-fur)"/>
    <circle cx="80" cy="318" r="12" fill="#2a1c1c"/>
    <circle cx="272" cy="286" r="12" fill="#2a1c1c"/>

    <!-- head -->
    <circle cx="170" cy="112" r="48" fill="url(#${id}-skin)"/>
    <ellipse cx="152" cy="108" rx="5" ry="6" fill="#2b1a16"/>
    <ellipse cx="188" cy="108" rx="5" ry="6" fill="#2b1a16"/>
    <circle cx="154" cy="106" r="1.6" fill="#fff"/>
    <circle cx="190" cy="106" r="1.6" fill="#fff"/>
    <ellipse cx="140" cy="126" rx="10" ry="6" fill="#f29a8e" opacity=".45"/>
    <ellipse cx="200" cy="126" rx="10" ry="6" fill="#f29a8e" opacity=".45"/>
    <ellipse cx="170" cy="124" rx="11" ry="9" fill="#ef9b86"/>
    <!-- beard and moustache -->
    <path d="M124 128C122 170 132 214 170 226C208 214 218 170 216 128C204 146 190 150 170 146C150 150 136 146 124 128Z" fill="url(#${id}-fur)"/>
    <path d="M138 132C150 124 162 130 170 136C178 130 190 124 202 132C194 144 182 144 170 140C158 144 146 144 138 132Z" fill="#fff"/>
    <path d="M140 166Q170 184 200 166M146 190Q170 204 194 190" fill="none" stroke="#d9d0c8" stroke-width="3" stroke-linecap="round"/>
    <!-- hat -->
    <path d="M116 92C120 48 146 22 178 24C214 26 236 48 244 70C226 62 210 66 204 78C186 70 150 72 116 92Z" fill="url(#${id}-red)"/>
    <path d="M236 62C258 66 270 86 262 104" fill="none" stroke="url(#${id}-red)" stroke-width="22" stroke-linecap="round"/>
    <path d="M110 84C140 70 196 70 228 86L226 106C194 92 142 92 112 106Z" fill="url(#${id}-fur)"/>
    <circle cx="264" cy="108" r="15" fill="#fffaf2"/>
  </svg>`;
}

/**
 * Places for Santa and the presents. Santa stays centred. Presents sit to either side and
 * along the bottom, without covering Santa's face.
 * Returns boxes in pixels relative to the stage area.
 */
export function arrangeSanta(w, h, n) {
  const count = Math.max(0, Math.min(5, n));
  const landscape = w > h * 1.25;
  const santaH = Math.min(h * (landscape ? 0.7 : 0.46), w * (landscape ? 0.5 : 0.86), 430);
  const santaW = santaH * (360 / 460);
  const sizeGuess = clamp(Math.min(w * 0.2, h * 0.16, santaW * 0.34), 48, 112);
  const lowerRoom = !landscape && count >= 3 ? sizeGuess + 8 : 0;
  const groupH = santaH + lowerRoom;
  const santa = {
    x: (w - santaW) / 2,
    y: landscape ? (h - santaH) / 2 : Math.max(0, (h - groupH) / 2 - h * 0.04),
    w: santaW,
    h: santaH,
  };
  const gifts = [];
  if (!count) return { santa, gifts };

  const size = landscape
    ? clamp(Math.min(w * 0.09, h * 0.42, santaW * 0.42), 32, 88)
    : clamp(Math.min(w * 0.2, h * 0.16, santaW * 0.34), 48, 112);
  const gap = 8;
  const sideY = Math.max(2, Math.min(santa.y + santa.h - size, h - size - 2));
  const upperY = Math.max(2, sideY - size - gap);
  const slots = landscape
    ? [
      { x: santa.x - size - gap, y: sideY },
      { x: santa.x + santa.w + gap, y: sideY },
      { x: santa.x - size - gap, y: upperY },
      { x: santa.x + santa.w + gap, y: upperY },
      { x: santa.x - size * 2 - gap * 2, y: sideY },
    ]
    : [
      { x: Math.max(4, santa.x - size * 0.55), y: santa.y + santa.h * 0.62 },
      { x: Math.min(w - size - 4, santa.x + santa.w - size * 0.45), y: santa.y + santa.h * 0.62 },
      { x: w / 2 - size * 1.6, y: Math.min(h - size - 4, santa.y + santa.h + 6) },
      { x: w / 2 + size * 0.6, y: Math.min(h - size - 4, santa.y + santa.h + 6) },
      { x: w / 2 - size / 2, y: Math.min(h - size - 4, santa.y + santa.h + 6) },
    ];

  // Bottom row: spread the lower presents evenly when there are several.
  const chosen = slots.slice(0, count);
  if (!landscape && count >= 3) {
    const lower = count - 2;
    const gap = 10;
    const rowW = lower * size + (lower - 1) * gap;
    const y = Math.min(h - size - 2, santa.y + santa.h + 4);
    for (let i = 0; i < lower; i++) {
      chosen[i + 2] = { x: (w - rowW) / 2 + i * (size + gap), y };
    }
  }
  for (const s of chosen) {
    gifts.push({
      x: clamp(s.x, 2, Math.max(2, w - size - 2)),
      y: clamp(s.y, 2, Math.max(2, h - size - 2)),
      w: size,
      h: size,
    });
  }
  return { santa, gifts };
}

export default {
  id: 'xsanta',
  backdrop: 'none',
  chrome: 'dark',

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const uid = `xs${Math.random().toString(36).slice(2, 7)}`;
    const reasons = (ctx.gift.reasons || []).map((r) => String(r || '').trim()).filter(Boolean).slice(0, WRAPS.length);
    const decorative = reasons.length === 0;
    const giftCount = decorative ? 3 : reasons.length;

    const title = h('h2', { class: 'xs-title' });
    const prompt = h('p', { class: 'xs-prompt', attrs: { 'aria-live': 'polite' } });
    const head = h('header', { class: 'xs-head' }, title, prompt);
    const santa = h('div', { class: 'xs-santa' }, fromHTML(santaArt(uid)));
    const glow = h('div', { class: 'xs-glow', attrs: { 'aria-hidden': 'true' } });
    const list = h('ul', { class: 'xs-gifts', attrs: { role: 'list' } });
    const notes = h('ul', { class: 'xs-notes', attrs: { role: 'list', 'aria-live': 'polite' } });
    const area = h('div', { class: 'xs-area' }, glow, santa, list, notes);
    const ground = fromHTML(`<svg class="xs-ground" viewBox="0 0 800 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70C160 30 300 60 430 66S680 34 800 58V160H0Z" fill="#6b2034"/><path d="M0 110C180 80 360 112 540 104S700 90 800 100V160H0Z" fill="#7d2a40"/></svg>`);
    const ambient = h('div', { class: 'xs-ambient', attrs: { 'aria-hidden': 'true' } });
    for (let i = 0; i < 18; i++) {
      const speck = h('span', { class: i % 5 === 0 ? 'xs-spark' : 'xs-flake' });
      speck.style.setProperty('--x', `${(5 + i * 29) % 96}%`);
      speck.style.setProperty('--y', `${(8 + i * 17) % 90}%`);
      speck.style.setProperty('--d', `${(7 + (i % 5) * 1.4).toFixed(1)}s`);
      speck.style.setProperty('--delay', `${(-(i * 0.61)).toFixed(2)}s`);
      ambient.append(speck);
    }
    stage.append(h('div', { class: 'xs-bg', attrs: { 'aria-hidden': 'true' } }), ambient, ground, head, area);

    const items = Array.from({ length: giftCount }, (_, i) => {
      const art = h('span', { class: 'xs-gift', attrs: { 'aria-hidden': 'true' } },
        h('span', { class: 'xs-gift__part' }, fromHTML(giftBody(`${uid}-g${i}`, i))),
        h('span', { class: 'xs-gift__part is-lid' }, fromHTML(giftLid(`${uid}-g${i}`, i))));
      const btn = h('button', { class: 'xs-gift-btn', type: 'button' }, art);
      if (decorative) {
        btn.disabled = true;
        btn.tabIndex = -1;
      }
      const note = h('li', { class: 'xs-note' });
      if (!decorative) note.textContent = reasons[i];
      const cell = h('li', { class: 'xs-cell' }, btn);
      list.append(cell);
      notes.append(note);
      return { i, btn, cell, note, open: false };
    });

    let allOpened = false;
    const render = () => {
      title.textContent = ctx.t('xsanta.title');
      prompt.textContent = ctx.t(decorative ? 'xsanta.empty' : allOpened ? 'xsanta.done' : 'xsanta.open');
      santa.querySelector('svg').setAttribute('aria-label', ctx.t('xsanta.art'));
      items.forEach((it) => it.btn.setAttribute('aria-label', decorative ? ctx.t('xsanta.art') : ctx.t('xsanta.gift', { n: it.i + 1 })));
    };
    render();
    ctx.onLang(render);

    function layout() {
      const w = area.clientWidth;
      const hgt = area.clientHeight;
      if (!w || !hgt) return;
      const plan = arrangeSanta(w, hgt, giftCount);
      Object.assign(santa.style, {
        left: `${plan.santa.x}px`,
        top: `${plan.santa.y}px`,
        width: `${plan.santa.w}px`,
        height: `${plan.santa.h}px`,
      });
      Object.assign(glow.style, {
        left: `${plan.santa.x + plan.santa.w / 2}px`,
        top: `${plan.santa.y + plan.santa.h * 0.45}px`,
        width: `${plan.santa.w * 1.5}px`,
        height: `${plan.santa.h * 1.1}px`,
      });
      plan.gifts.forEach((g, i) => {
        const cell = items[i].cell;
        Object.assign(cell.style, { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` });
      });
    }
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(area);
    ctx.cleanup(() => ro.disconnect());

    if (!reduced) {
      animate(santa, [
        { opacity: 0, transform: 'translateY(40px) scale(0.86)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 900, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      items.forEach((it, i) => animate(it.cell, [
        { opacity: 0, transform: 'translateY(-30px) scale(0.6)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 650, delay: 450 + i * 130, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)' }));
    }
    try { ctx.audio.sfx('jingle'); } catch { /* optional */ }
    await ctx.sleep(reduced ? 300 : 700 + items.length * 130);

    if (!decorative) {
      let opened = 0;
      let resolveAll;
      const all = new Promise((r) => { resolveAll = r; });
      const openGift = (it) => {
        if (it.open) return;
        it.open = true;
        opened++;
        it.btn.disabled = true;
        it.cell.classList.add('is-open');
        it.note.classList.add('is-on');
        try {
          ctx.audio.sfx('pop', { pitch: 0.92 + opened * 0.07 });
          ctx.audio.sfx('paper');
        } catch { /* optional */ }
        vibrate(10);
        const r = it.btn.getBoundingClientRect();
        if (!reduced) ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 10, radius: 40, colors: ['#FFF0D9', '#E8B85B', '#ffffff'] });
        layout();
        if (opened === items.length) {
          allOpened = true;
          render();
          resolveAll();
        }
      };
      for (const it of items) {
        ctx.listen(it.btn, 'click', () => openGift(it));
      }
      ctx.listen(document, 'keydown', (e) => {
        if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
        if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) return;
        const next = items.find((it) => !it.open);
        if (!next) return;
        e.preventDefault();
        openGift(next);
      });
      await new Promise((resolve, reject) => {
        if (signal.aborted) { reject(abortError()); return; }
        const onAbort = () => reject(abortError());
        signal.addEventListener('abort', onAbort, { once: true });
        all.then(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        });
      });
      await ctx.sleep(reduced ? 200 : 500);
    } else {
      await ctx.sleep(reduced ? 600 : 1400);
    }

    await ctx.continueButton({ label: () => ctx.t('xsanta.next') });
  },
};
