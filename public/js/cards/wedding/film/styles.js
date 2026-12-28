/**
 * The invitation's two styles (movie.js says what a style is). Their drawings are most of what the film has to load, so
 * each comes by itself: a guest needs the one of the invitation, the maker shows both.
 *
 *   loadStyle(id)   a promise for the style. id: one of core/cards.js WEDDING_STYLES
 */
export const loadStyle = async (id) => (await (id === 'jhoola' ? import('./jhoola.js') : import('./palace.js'))).default;
