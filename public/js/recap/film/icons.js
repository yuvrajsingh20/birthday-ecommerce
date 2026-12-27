/**
 * The three surprises as little objects: a camera (the memories), a cassette (our song) and an envelope
 * (the message). Our own drawings, as SVG strings in an 80×80 box, made to be shown at about 94px. The
 * chooser and the scene where all three are opened both use them.
 */
const CREAM = '#fff4eb';

let made = 0;

const stops = (list) => list.map(([at, colour, alpha = 1]) => `<stop offset="${at}" stop-color="${colour}"${alpha < 1 ? ` stop-opacity="${alpha}"` : ''}/>`).join('');

/** One picture can be on the page twice, so the gradients of every call get ids of their own. */
function picture(draw) {
  made += 1;
  const defs = [];
  const add = (tag, place, list) => {
    const id = `rf-icon-${made}-${defs.length}`;
    defs.push(`<${tag} id="${id}" ${place}>${stops(list)}</${tag}>`);
    return `url(#${id})`;
  };
  /** Top to bottom, over the shape it paints. */
  const down = (...list) => add('linearGradient', 'x1="0" y1="0" x2="0" y2="1"', list);
  /** From a point outwards, in the drawing's own units. */
  const glow = (cx, cy, r, ...list) => add('radialGradient', `gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}"`, list);
  const floor = add('radialGradient', 'cx="0.5" cy="0.5" r="0.5"', [[0, '#1c0008', 0.42], [0.55, '#1c0008', 0.2], [1, '#1c0008', 0]]);
  const body = draw({ down, glow });
  return `<svg viewBox="0 0 80 80" aria-hidden="true" focusable="false"><defs>${defs.join('')}</defs><ellipse cx="40" cy="69.6" rx="27" ry="5.4" fill="${floor}"/>${body}</svg>`;
}

export function iconCamera() {
  return picture(({ down, glow }) => {
    const shell = down([0, '#e7627e'], [0.5, '#c33f54'], [1, '#a21c29']);
    const hump = down([0, '#f0a2b1'], [1, '#d9667c']);
    const ring = glow(33, 35, 27, [0, '#fdf1e4'], [0.55, '#f0dcc6'], [1, '#e2c6a6']);
    const glass = glow(38, 40.5, 14.5, [0, '#7a1a2d'], [0.45, '#5c1322'], [1, '#2a070e']);
    return `<path d="M24 25v-5q0-4.2 4.2-4.2h11.6q4.2 0 4.2 4.2v5z" fill="${hump}"/>
<rect x="11" y="22" width="58" height="42" rx="13" fill="${shell}"/>
<path d="M11.7 31.4C13.3 25.9 18.2 22 24 22h32c5.8 0 10.7 3.9 12.3 9.4-3.4 2-7.2 2.8-11.3 2.8H23c-4.1 0-7.9-.8-11.3-2.8z" fill="#fff" opacity=".15"/>
<path d="M17.2 31.3c1.7-2.8 4.9-4.7 10.4-4.9" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".42"/>
<rect x="54.6" y="28.2" width="8" height="5" rx="2.3" fill="${CREAM}"/>
<circle cx="40" cy="44" r="15" fill="${ring}"/>
<circle cx="40" cy="44" r="10" fill="${glass}"/>
<circle cx="36.3" cy="40.6" r="3" fill="#fff" opacity=".8"/>
<circle cx="42.8" cy="47.5" r="1.4" fill="#fff" opacity=".34"/>`;
  });
}

export function iconCassette() {
  return picture(({ down, glow }) => {
    const shell = down([0, '#fff8f2'], [0.18, '#f9ede0'], [1, '#e4c6a8']);
    const label = down([0, '#f5a9b8'], [1, '#e9637f']);
    const slot = down([0, '#5e0f1f'], [1, '#2c0a11']);
    const reel = (x) => {
      const red = glow(x - 1.6, 33.2, 8.5, [0, '#dd6580'], [0.55, '#bb3a50'], [1, '#8c1f30']);
      return `<circle cx="${x}" cy="35" r="6.5" fill="${red}"/><circle cx="${x - 1.9}" cy="32.5" r="1.4" fill="#ffd9e2" opacity=".75"/><circle cx="${x}" cy="35" r="2.6" fill="${CREAM}"/>`;
    };
    return `<rect x="9" y="18" width="62" height="46" rx="10" fill="${shell}"/>
<path d="M9.7 24.4C11 20.6 14.6 18 19 18h42c4.4 0 8 2.6 9.3 6.4-2.7 1.7-5.7 2.2-9.3 2.2H19c-3.6 0-6.6-.5-9.3-2.2z" fill="#fff" opacity=".5"/>
<rect x="15" y="24" width="50" height="22" rx="6" fill="${label}"/>
<rect x="22" y="29" width="36" height="12" rx="6" fill="${slot}"/>
${reel(30)}${reel(50)}
<path d="M26.6 54h26.8q.9 0 1.2.8L57.7 64H22.3l3.1-9.2q.3-.8 1.2-.8z" fill="#d7b28f"/>
<circle cx="31" cy="58.6" r="1.8" fill="#9f8067"/><circle cx="49" cy="58.6" r="1.8" fill="#9f8067"/>`;
  });
}

export function iconEnvelope() {
  return picture(({ down, glow }) => {
    const sheet = down([0, '#fffbf6'], [0.6, '#f4e6d6'], [1, '#f1dfcb']);
    const back = down([0, '#fde9ed'], [1, '#f2b8c3']);
    const flap = down([0, '#fbd5dc'], [1, '#f0aebc']);
    const wax = glow(37.2, 46.2, 12.5, [0, '#ec8196'], [0.42, '#d0506a'], [1, '#a22b3f']);
    return `<rect x="18" y="12" width="44" height="30" rx="4" fill="${sheet}"/>
<path d="M24 20.5h21.5M24 26h29" fill="none" stroke="#ead3bb" stroke-width="2.5" stroke-linecap="round"/>
<rect x="10" y="25" width="60" height="39" rx="6.5" fill="${back}"/>
<path d="M10.5 29.6C11.3 26.9 13.7 25 16.5 25h47c2.8 0 5.2 1.9 6 4.6L43.3 48.2a5.7 5.7 0 0 1-6.6 0z" fill="#8c2438" opacity=".1" transform="translate(0 1.1)"/>
<path d="M10.5 29.6C11.3 26.9 13.7 25 16.5 25h47c2.8 0 5.2 1.9 6 4.6L43.3 48.2a5.7 5.7 0 0 1-6.6 0z" fill="${flap}"/>
<path d="M40 56.2c-3.9-2.7-7.1-5.5-7.1-9 0-2.3 1.7-3.9 3.7-3.9 1.4 0 2.7.8 3.4 2.2.7-1.4 2-2.2 3.4-2.2 2 0 3.7 1.6 3.7 3.9 0 3.5-3.2 6.3-7.1 9z" fill="${wax}"/>
<ellipse cx="36.7" cy="46.3" rx="1.7" ry="1.1" fill="#fff" opacity=".62" transform="rotate(-24 36.7 46.3)"/>`;
  });
}
