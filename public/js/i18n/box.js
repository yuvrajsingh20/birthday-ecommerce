/**
 * Words printed ON the box (canvas text in the 3D world, and the 2D label painters): the small line
 * on the lid label, the age stamp, the 'from' tag, the pet-name stamp. Names are never translated.
 * In Hindi the "के लिए" line is printed after the name (box/label.js forPos: 'after').
 */
export default {
  en: {
    'box.for': 'FOR',
    'box.turning': 'turning {n}',
    'box.from': 'from {name}',
    'box.aka': 'aka {pet}',
    'box.happy': 'Happy Birthday',
  },
  hi: {
    'box.for': 'के लिए',
    'box.turning': '{n} साल',
    'box.from': '{name} की ओर से',
    'box.aka': 'उर्फ़ {pet}',
    'box.happy': 'जन्मदिन मुबारक',
  },
};
