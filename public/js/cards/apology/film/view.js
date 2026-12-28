/**
 * The window itself, drawn: what is outside, the frame, the wall it is in and the wooden sill. (0, 0) is the middle of
 * the window, on the line things on the sill stand on.
 *
 *   OUTSIDE   { grey, clear }: the same view in the rain and after it. They lie on each other. In the clear one is the
 *             sun (.ap-sun), behind the clouds and the hills
 *   BEADS     drops that stay on the glass
 *   FRAME     the frame and the niche
 *   SILL      the light that falls through the two panes onto the wood
 */
const svg = (cls, box, inside) => `<svg class="${cls}" viewBox="${box}" preserveAspectRatio="none" aria-hidden="true">${inside}</svg>`;

/** The view: trees far away, and the roofs of the lane with a water tank, as in any small town. */
const HILLS = 'M-151 -138C-126 -156 -104 -152 -88 -142C-72 -160 -46 -162 -30 -146C-10 -160 14 -158 30 -148C52 -166 86 -164 104 -148C120 -156 138 -154 151 -146V-10H-151Z';
const TREE = 'M-151 -96C-146 -114 -126 -118 -118 -108C-108 -122 -84 -118 -82 -102C-70 -104 -60 -94 -62 -84L-62 -10H-151Z';
const ROOFS = 'M36 -10V-92H62V-104H98V-92H112V-78H151V-10Z';
const TANK = 'M70 -122H92V-106H70ZM68 -125H94V-121H68ZM73 -106H76V-103H73ZM86 -106H89V-103H86Z';
const WINDOWS = 'M46 -80H54V-66H46ZM62 -80H70V-66H62ZM78 -80H86V-66H78ZM120 -66H128V-54H120ZM136 -66H144V-54H136Z';
const view = (name, more = '') => svg(`ap-out is-${name}`, '-151 -392 302 382', `${more}<path class="is-far" d="${HILLS}"/><path class="is-tree" d="${TREE}"/><path class="is-roof" d="${ROOFS}"/><path class="is-tank" d="${TANK}"/><path class="is-pane" d="${WINDOWS}"/>`);

export const OUTSIDE = {
  grey: view('grey'),
  clear: view('clear', '<circle class="ap-sun" cx="77" cy="-244" r="27.5"/><path class="is-cloud" d="M-128 -300C-128 -312 -112 -316 -104 -308C-98 -322 -74 -322 -70 -306C-58 -310 -46 -302 -48 -292H-124C-128 -294 -129 -297 -128 -300ZM20 -214C20 -223 32 -226 38 -220C43 -230 60 -230 63 -218C72 -221 81 -215 80 -207H24C20 -209 19 -212 20 -214Z"/>'),
};

const DOTS = [[-138, -352, 2.6], [-118, -318, 3.4], [-128, -248, 2.2], [-104, -372, 2], [-92, -282, 2.8], [-134, -188, 3], [-76, -344, 2.4], [-60, -262, 2], [-108, -214, 2.4], [-44, -372, 3], [-24, -318, 2.2], [-18, -238, 3.2], [-34, -196, 2], [-120, -150, 2], [22, -356, 2.6], [40, -304, 3.4], [26, -262, 2], [58, -340, 2], [72, -278, 2.8], [48, -222, 2.4], [94, -362, 3], [108, -312, 2.2], [88, -236, 3.4], [130, -346, 2.4], [138, -276, 3], [118, -222, 2], [32, -168, 2.6], [70, -186, 2], [134, -178, 2.8], [104, -164, 2]];
export const BEADS = svg('ap-beads', '-151 -392 302 382', DOTS.map(([x, y, r]) => `<ellipse class="is-bead" cx="${x}" cy="${y}" rx="${r}" ry="${(r * 1.2).toFixed(1)}"/><circle class="is-gleam" cx="${(x - r * 0.3).toFixed(1)}" cy="${(y - r * 0.4).toFixed(1)}" r="${(r * 0.36).toFixed(1)}"/>`).join(''));

export const FRAME = svg('ap-frame', '-190 -430 380 446', `
  <path class="is-niche-top" d="M-184 -424H184L165 -406H-165Z"/>
  <path class="is-niche-left" d="M-184 -424L-165 -406V-14L-184 3Z"/>
  <path class="is-niche-right" d="M184 -424L165 -406V-14L184 3Z"/>
  <path class="is-niche-sun" d="M165 -372L184 -388V3L165 -14Z"/>
  <path class="is-wood" fill-rule="evenodd" d="M-165 -406H165V-13H-165ZM-151 -392V-26H-6V-392ZM6 -392V-26H151V-392Z"/>
  <path class="is-wood" d="M-151 -309H-6V-299H-151ZM6 -309H151V-299H6Z"/>
  <path class="is-dark" d="M-151 -392H-6V-388H-147V-309H-151ZM6 -392H151V-388H10V-309H6ZM-151 -299H-6V-295.500H-147V-26H-151ZM6 -299H151V-295.500H10V-26H6Z"/>
  <path class="is-dark" d="M162 -406H165V-13H162ZM-165 -16H165V-13H-165Z"/>
  <path class="is-line" d="M-6 -392V-26M151 -392V-26M-151 -26H-6M6 -26H151"/>
  <path class="is-brass" d="M-3.500 -246H3.500V-218H-3.500Z"/><path class="is-brass-lit" d="M-3.500 -246H-1V-218H-3.500Z"/>
  <path class="is-brass" d="M-2 -235C6 -239 20 -238 26 -234C28 -232 27 -229 24 -229C16 -230 8 -228 -1 -227Z"/>`);

export const SILL = svg('ap-sill-sun', '-190 -14 440 30', '<path d="M-147 -14H-10L38 16H-99ZM10 -14H147L195 16H58Z"/>');
