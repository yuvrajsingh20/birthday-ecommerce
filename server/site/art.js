/**
 * The paper things on the public pages, drawn as flat SVG: an envelope, a ticket, a gift tag, a
 * record, a cassette, a sealed letter. They are cut from the three card colours plus white and ink:
 * the fill classes (.b blue, .p peach, .l lavender, .w white, .i ink) are in public/css/site.css, so
 * a drawing follows the palette. All of them are decoration, so they are hidden from screen readers.
 */

/** The year on the record's sleeve. Change it together with content/pages/yearly-recaps.html. */
const RECAP_YEAR = 2026;

const svg = (cls, w, h, inner) => `<svg class="art ${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${inner}</svg>`;

/* ------------------------------------------------------------------ the two recaps (532 × 300) */
const RECORD = `<g class="art__record"><circle class="i" cx="394" cy="150" r="138"/><g class="groove"><circle cx="394" cy="150" r="122"/><circle cx="394" cy="150" r="106"/><circle cx="394" cy="150" r="90"/><circle cx="394" cy="150" r="74"/></g><circle class="l" cx="394" cy="150" r="46"/><path class="i" d="M394 112a38 38 0 0 1 32.900 19l-3.500 2A34 34 0 0 0 394 116z"/><circle class="i" cx="394" cy="150" r="6"/></g><rect class="w" width="300" height="300" rx="3"/><path class="sleeve" d="M3 0H297Q300 0 300 3V96L0 210V3Q0 0 3 0Z"/><text class="i" x="24" y="246" font-size="48">${RECAP_YEAR}</text><path class="i" d="M25 263h40v2.500H25z"/>`;
const REEL = (x) => `<g transform="translate(${x} 139)"><circle class="w" r="29"/><circle class="i" r="15"/><path class="i" d="M-2.500-21h5v10h-5zM-2.500 11h5v10h-5zM-21-2.500h10v5h-10zM11-2.500h10v5H11z"/></g>`;
const TAPE = `<rect class="i" width="532" height="300" rx="6"/><rect class="w" x="26" y="24" width="480" height="196" rx="3"/><path class="p" d="M26 150h480v35H26z"/><path class="l" d="M26 185h480v35H26z"/><text class="i" x="48" y="67" font-size="35">Side A</text><path class="i" d="M160 65h324v2H160z"/><rect class="i" x="146" y="96" width="240" height="86" rx="4"/><path class="l" d="M226 112h80v54h-80z"/><path class="b" d="M226 112h34q-10 27 0 54h-34z"/>${REEL(186)}${REEL(346)}<path class="l" d="M136 300l16-58h228l16 58z"/><circle class="i" cx="186" cy="274" r="8"/><circle class="i" cx="346" cy="274" r="8"/><path class="i" d="M258 266h16v16h-16z"/>`;

export const record = () => svg('art--record', 532, 300, RECORD);
export const tape = () => svg('art--tape', 532, 300, TAPE);

/* ------------------------------------------------------------------ the three products (400 × 352)
   Each is the top of a paper thing; the card's own text area, in the same colour, is the rest of it. */
const CAKE = '<path class="i" d="M157.500 74h5v40h-5zM197.500 62h5v52h-5zM237.500 74h5v40h-5z"/><path class="p" d="M160 44q15 19 0 28q-15-9 0-28zM200 32q15 19 0 28q-15-9 0-28zM240 44q15 19 0 28q-15-9 0-28z"/><path class="b" d="M138 112h124v54H138z"/><path class="l" d="M138 112h124v14q-10.330 16-20.670 0q-10.330 16-20.660 0q-10.330 16-20.670 0q-10.330 16-20.670 0q-10.330 16-20.660 0q-10.340 16-20.670 0z"/><path class="p" d="M112 166h176v62H112z"/><path class="i" d="M112 185h176v2H112zM92 228h216v7H92z"/>';

/** An envelope with a birthday card coming out of it. */
export const cakeEnvelope = () => svg('art--envelope', 400, 352, `<path class="b" d="M0 236L200 90l200 146v117H0z"/><g class="art__lift"><rect class="w" x="62" width="276" height="400" rx="3"/>${CAKE}</g><path class="p" d="M0 236l200 116 200-116v117H0z"/>`);

/** An admission ticket with a record on it, torn off along the dots. */
export const recapTicket = () => svg('art--ticket', 400, 352, `<path class="b" d="M3 0h394q3 0 3 3v313a18 18 0 0 0 0 36v1H0v-1a18 18 0 0 0 0-36V3q0-3 3-3z"/><path class="tear" d="M34 334h340"/><svg x="32" y="62" width="336" height="189.500" viewBox="0 0 532 300" overflow="visible">${RECORD}</svg>`);

/** A gift tag on a string, with a little tree. `whole`: with its bottom edge, where no card text follows. */
export const treeTag = ({ whole = false } = {}) => svg('art--tag', 400, whole ? 396 : 352, `<path class="w" d="M92 0h216l92 92v${whole ? 304 : 261}H0V92z"/><circle class="p" cx="200" cy="44" r="19"/><circle class="hole" cx="200" cy="44" r="10"/><path class="string" d="M200 44C190 22 178 0 162-15M200 44C200 20 205-4 216-19"/><path class="i" d="M189 318h22v30h-22z"/><path class="b" d="M200 200l96 120H104z"/><path class="b cut" d="M200 140l74 108H126z"/><path class="b cut" d="M200 98l52 78H148z"/><g class="p"><circle cx="148" cy="176" r="7"/><circle cx="252" cy="176" r="7"/><circle cx="126" cy="248" r="7"/><circle cx="274" cy="248" r="7"/><circle cx="104" cy="320" r="7"/><circle cx="296" cy="320" r="7"/><circle cx="200" cy="98" r="11"/></g>`);

/* ------------------------------------------------------------------ envelopes */
/** A sealed envelope, seen from the back, closed with a padlock instead of wax. */
export const sealedLetter = () => svg('art--sealed', 400, 268, '<rect class="l" width="400" height="268" rx="3"/><path class="w" d="M0 265L172 128h56l172 137q0 3-3 3H3q-3 0-3-3z"/><path class="b" d="M3 0h394q3 0 3 3L216 153q-16 13-32 0L0 3q0-3 3-3z"/><circle class="p" cx="200" cy="152" r="40"/><path class="lock" d="M190 148v-7a10 10 0 0 1 20 0v7"/><path class="i" d="M182 147h36v25h-36z"/>');

/** The front of an envelope with a stamp on it and nobody's name yet. It closes a page. */
export const addressedEnvelope = () => svg('art--addressed', 400, 268, '<rect class="w" width="400" height="268" rx="3"/><g transform="translate(300 24)"><path class="b" d="M0 0h76v94H0z"/><path class="stampedge" d="M0 0h76v94H0z"/><path class="i" d="M36.500 32h3v18h-3z"/><path class="p" d="M38 13q10 12 0 17q-10-5 0-17z"/><path class="l" d="M20 50h36v11H20z"/><path class="p" d="M14 61h48v15H14z"/><path class="i" d="M10 76h56v3H10z"/></g><path class="wave" d="M196 44q11-9 22 0t22 0t22 0t22 0M196 57q11-9 22 0t22 0t22 0t22 0M196 70q11-9 22 0t22 0t22 0t22 0"/><text class="i" x="36" y="172" font-size="40">To</text><path class="i" d="M92 171h200v2H92zM92 205h200v2H92zM92 239h122v2H92z"/>');

/**
 * The open envelope with a phone sliding out of it. `phone` is the framed screenshot, `words` is what
 * is written on the front (plain HTML, already escaped). Its colours come from the page's opening band.
 */
export const openEnvelope = ({ phone, words }) => `<div class="envelope">
      <svg class="envelope__back" viewBox="0 0 400 660" aria-hidden="true" focusable="false"><path d="M0 391L200 200l200 191v160H0z"/></svg>
      ${phone}
      <svg class="envelope__front" viewBox="0 0 400 660" aria-hidden="true" focusable="false"><path class="pocket" d="M0 390l212 146L30 660H0zM400 390L188 536l182 124h30z"/><path class="flap" d="M0 660l184-141q16-12 32 0l184 141z"/></svg>
      ${words ? `<p class="envelope__words">${words}</p>` : ''}
    </div>`;
