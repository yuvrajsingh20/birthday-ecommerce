/**
 * Scene "xgreet": the approved maroon Merry Christmas greeting.
 * Burgundy background, ivory 3D lettering, a Santa hat, evergreen corners, gold ornaments,
 * small lit trees and snowy hills. A continue button leads to the cake.
 */
import { h, fromHTML, animate, prefersReducedMotion } from '../../core/dom.js';
import { register } from '../../core/i18n.js';

register({
  en: {
    'xgreet.line1': 'Merry',
    'xgreet.line2': 'Christmas',
    'xgreet.aria': 'Merry Christmas',
    'xgreet.next': 'Keep going ✨',
  },
  hi: {
    'xgreet.line1': 'क्रिसमस',
    'xgreet.line2': 'मुबारक हो',
    'xgreet.aria': 'क्रिसमस मुबारक हो',
    'xgreet.next': 'आगे चलिए ✨',
  },
});

function branch(side) {
  const flip = side === 'right' ? 'transform="translate(320 0) scale(-1 1)"' : '';
  const needles = [];
  for (let i = 0; i < 16; i++) {
    const x = 8 + i * 18;
    const y = 18 + Math.sin(i * 0.7) * 10 + i * 2.2;
    needles.push(`<ellipse cx="${x}" cy="${y - 12}" rx="16" ry="6" transform="rotate(${-28 + (i % 3) * 8} ${x} ${y - 12})" fill="#1d5a3c"/>`);
    needles.push(`<ellipse cx="${x + 4}" cy="${y + 10}" rx="15" ry="5.5" transform="rotate(${24 - (i % 2) * 10} ${x + 4} ${y + 10})" fill="#174B35"/>`);
    needles.push(`<ellipse cx="${x}" cy="${y}" rx="13" ry="4.5" fill="#2c7a50" opacity=".85"/>`);
  }
  const lights = [[40, 30], [92, 42], [150, 36], [205, 58], [250, 48]].map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="7" fill="#ffd36b" opacity=".28"/><circle cx="${x}" cy="${y}" r="3.2" fill="#ffe29a"/>`).join('');
  return `<svg class="xg-branch xg-branch--${side}" viewBox="0 0 320 150" aria-hidden="true" focusable="false">
    <g ${flip}>
      <path d="M0 8C70 20 150 38 310 92" fill="none" stroke="#3b2418" stroke-width="5" stroke-linecap="round"/>
      ${needles.join('')}
      <g fill="#B51F32"><circle cx="70" cy="48" r="6"/><circle cx="82" cy="44" r="6"/><circle cx="76" cy="56" r="6"/></g>
      <g fill="#c62b3e"><circle cx="210" cy="70" r="5.5"/><circle cx="221" cy="66" r="5.5"/><circle cx="216" cy="77" r="5.5"/></g>
      ${lights}
    </g>
  </svg>`;
}

function ornament(kind, x) {
  if (kind === 'bauble') {
    return `<g class="xg-ornament" style="--x:${x}">
      <line x1="0" y1="0" x2="0" y2="54" stroke="#E8B85B" stroke-width="1.4"/>
      <rect x="-5" y="52" width="10" height="7" rx="2" fill="#E8B85B"/>
      <circle cx="0" cy="78" r="20" fill="url(#xg-gold)"/>
      <ellipse cx="-7" cy="70" rx="5" ry="8" fill="#fff6d0" opacity=".55"/>
    </g>`;
  }
  return `<g class="xg-ornament" style="--x:${x}">
    <line x1="0" y1="0" x2="0" y2="48" stroke="#E8B85B" stroke-width="1.4"/>
    <g transform="translate(0 72)" fill="none" stroke="#E8B85B" stroke-width="2.4" stroke-linecap="round">
      <path d="M0-22V22M-19-11L19 11M-19 11L19-11"/>
      <path d="M0-14l-5-4M0-14l5-4M0 14l-5 4M0 14l5 4M-12-7l-1-6M12 7l1 6M-12 7l-6 1M12-7l6-1"/>
    </g>
  </g>`;
}

function smallTree(side, id) {
  return `<svg class="xg-tree xg-tree--${side}" viewBox="0 0 120 170" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f7d52"/><stop offset="1" stop-color="#123d2a"/></linearGradient>
    </defs>
    <path d="M60 150h0v16" stroke="#5a3524" stroke-width="8"/>
    <path d="M60 18L94 70H78L104 112H86L112 150H8L34 112H16L42 70H26Z" fill="url(#${id})"/>
    <path d="M28 68Q60 58 92 68M20 110Q60 98 100 110M12 146Q60 134 108 146" fill="none" stroke="#fff1c2" stroke-width="1.2" opacity=".45"/>
    <g fill="#ffd36a">
      <circle cx="52" cy="52" r="3"/><circle cx="70" cy="64" r="3"/><circle cx="40" cy="92" r="3.2"/>
      <circle cx="76" cy="100" r="3"/><circle cx="56" cy="118" r="3.2"/><circle cx="30" cy="132" r="3"/><circle cx="88" cy="134" r="3"/>
    </g>
    <path d="M36 66Q60 78 84 64" fill="none" stroke="#ffe7a0" stroke-width="1.6"/>
    <path d="M24 108Q60 122 96 106" fill="none" stroke="#ffe7a0" stroke-width="1.6"/>
    <ellipse cx="60" cy="20" rx="18" ry="8" fill="#fff4ec" opacity=".9"/>
    <path d="M60 4l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffd36a"/>
  </svg>`;
}

function hat() {
  return `<svg class="xg-hat" viewBox="0 0 120 100" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="xg-hat-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e23a48"/><stop offset="1" stop-color="#9e1426"/></linearGradient>
    </defs>
    <path d="M22 78C28 40 48 14 78 12C96 11 104 24 98 36C92 48 78 46 74 38C70 52 62 66 58 78Z" fill="url(#xg-hat-red)"/>
    <path d="M34 62C42 36 58 22 76 20" fill="none" stroke="#ff8a90" stroke-width="4" stroke-linecap="round" opacity=".45"/>
    <rect x="12" y="70" width="56" height="18" rx="9" fill="#fff6ea"/>
    <circle cx="100" cy="34" r="11" fill="#fff8ef"/>
  </svg>`;
}

export default {
  id: 'xgreet',
  backdrop: 'none',
  chrome: 'dark',

  async play(stage, ctx) {
    const reduced = prefersReducedMotion();
    const uid = `xg${Math.random().toString(36).slice(2, 6)}`;
    const line1 = h('span', { class: 'xg-line xg-line--1' });
    const line2 = h('span', { class: 'xg-line xg-line--2' });
    const title = h('h2', { class: 'xg-title' }, h('span', { class: 'xg-line-wrap' }, line1, fromHTML(hat())), line2);
    const divider = fromHTML(`<svg class="xg-divider" viewBox="0 0 360 40" aria-hidden="true" focusable="false">
      <path d="M8 24C60 8 110 8 158 22" fill="none" stroke="#E8B85B" stroke-width="3" stroke-linecap="round"/>
      <path d="M352 24C300 8 250 8 202 22" fill="none" stroke="#E8B85B" stroke-width="3" stroke-linecap="round"/>
      <path d="M180 4l10 14h-6l9 12h-7l8 10h-28l8-10h-7l9-12h-6z" fill="#E8B85B"/>
    </svg>`);
    const ornaments = fromHTML(`<svg class="xg-ornaments" viewBox="0 0 400 130" preserveAspectRatio="xMidYMin meet" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="xg-gold" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff1b0"/><stop offset=".55" stop-color="#E8B85B"/><stop offset="1" stop-color="#a87422"/></radialGradient>
      </defs>
      <g transform="translate(28 0)">${ornament('flake')}</g>
      <g transform="translate(62 0)">${ornament('bauble')}</g>
      <g transform="translate(338 0)">${ornament('flake')}</g>
      <g transform="translate(372 0)">${ornament('bauble')}</g>
    </svg>`);
    const hills = fromHTML(`<svg class="xg-hills" viewBox="0 0 800 220" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M0 90C140 40 260 70 400 92S650 50 800 84V220H0Z" fill="#e7c3c4"/>
      <path d="M0 140C160 96 300 130 440 138S680 104 800 132V220H0Z" fill="#f3d6d2"/>
      <path d="M0 180C180 150 340 176 520 172S700 156 800 170V220H0Z" fill="#f8e4df"/>
    </svg>`);
    const silhouettes = fromHTML(`<svg class="xg-silhouettes" viewBox="0 0 800 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      ${[[40, 70], [90, 96], [150, 58], [650, 64], [710, 100], [770, 72]].map(([x, s]) => `<path d="M${x} ${120 - s}l${s * 0.28} ${s}h-${s * 0.56}z" fill="#2a0712" opacity=".75"/>`).join('')}
    </svg>`);

    const content = h('div', { class: 'xg-content' }, title, divider);
    content.setAttribute('role', 'img');
    const snowfall = h('div', { class: 'xg-snow', attrs: { 'aria-hidden': 'true' } });
    for (let i = 0; i < 22; i++) {
      const flake = h('span', { class: 'xg-flake' });
      flake.style.setProperty('--x', `${(i * 47) % 100}%`);
      flake.style.setProperty('--d', `${(7 + ((i * 13) % 60) / 10).toFixed(1)}s`);
      flake.style.setProperty('--delay', `${(-((i * 29) % 90) / 10).toFixed(1)}s`);
      flake.style.setProperty('--s', `${2 + (i % 3)}px`);
      flake.style.setProperty('--drift', `${((i % 5) - 2) * 10}px`);
      snowfall.append(flake);
    }

    stage.append(
      h('div', { class: 'xg-bg', attrs: { 'aria-hidden': 'true' } }),
      snowfall,
      fromHTML(branch('left')),
      fromHTML(branch('right')),
      ornaments,
      silhouettes,
      hills,
      fromHTML(smallTree('left', `${uid}l`)),
      fromHTML(smallTree('right', `${uid}r`)),
      content,
    );

    const render = () => {
      line1.textContent = ctx.t('xgreet.line1');
      line2.textContent = ctx.t('xgreet.line2');
      content.setAttribute('aria-label', ctx.t('xgreet.aria'));
      title.classList.toggle('is-deva', ctx.lang() === 'hi');
    };
    const fit = () => {
      for (const line of [line1, line2]) {
        line.style.fontSize = '';
        const avail = content.clientWidth - 32;
        const width = line.scrollWidth;
        if (width > avail && width > 0) {
          const base = parseFloat(getComputedStyle(line).fontSize);
          line.style.fontSize = `${Math.floor(base * (avail / width))}px`;
        }
      }
    };
    render();
    fit();
    ctx.onLang(() => { render(); fit(); });
    const fitObserver = new ResizeObserver(fit);
    fitObserver.observe(content);
    ctx.cleanup(() => fitObserver.disconnect());
    if (document.fonts) document.fonts.ready.then(() => { if (!signalAborted(ctx)) fit(); }).catch(() => {});
    function signalAborted(c) { return c.signal.aborted; }

    if (!reduced) {
      animate(content, [
        { opacity: 0, transform: 'translateY(16px) scale(0.94)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 900, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
    }

    await ctx.sleep(reduced ? 1200 : 3000);
    await ctx.continueButton({ label: () => ctx.t('xgreet.next') });
  },
};
