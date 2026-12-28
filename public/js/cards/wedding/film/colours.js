/**
 * The invitation's five colours. A style (palace.js, jhoola.js) draws with these names only, so that every
 * drawing exists in all five.
 *
 *   label                    what the maker calls it
 *   main, deep, bright       the colour itself: cloth, carpets, buttons; its darkest and its liveliest tone
 *   soft, pale               its lightest tones, for light cloth and backgrounds
 *   gold, goldDeep, goldPale brass, thread and ornament
 *   paper, paperEdge         the invitation's paper
 *   ink, inkSoft             text on that paper
 *   flowers                  three flowers that go with it, from strong to light
 *   sky                      an evening sky from top to bottom
 */
export const COLOURS = Object.freeze({
  maroon: {
    label: 'Maroon',
    main: '#8a1a34', deep: '#4f0b1c', bright: '#b32a46', soft: '#e7bfc0', pale: '#f8e9e6',
    gold: '#b5883a', goldDeep: '#7d5a1f', goldPale: '#e8cf94', paper: '#fbf4e6', paperEdge: '#eadcc0', ink: '#541122', inkSoft: '#8a5a55',
    flowers: ['#c9304c', '#f0932b', '#fbe3c8'], sky: ['#2c2350', '#6b3a72', '#d9756a', '#f6bf86'],
  },
  pink: {
    label: 'Rani pink',
    main: '#a81866', deep: '#5e0b3a', bright: '#d13a86', soft: '#f0bcd6', pale: '#fcebf3',
    gold: '#b98a3c', goldDeep: '#7f5b22', goldPale: '#ecd39a', paper: '#fdf4ec', paperEdge: '#efdccb', ink: '#610f3d', inkSoft: '#94566f',
    flowers: ['#d92c7c', '#f7a63c', '#ffdce8'], sky: ['#30215a', '#7b3480', '#e0698d', '#fbc39a'],
  },
  saffron: {
    label: 'Haldi',
    main: '#c05a12', deep: '#6d2d07', bright: '#e6862a', soft: '#f6cf9f', pale: '#fdf1de',
    gold: '#b8862f', goldDeep: '#7d5718', goldPale: '#efd492', paper: '#fdf6e4', paperEdge: '#efdfba', ink: '#6b2f0b', inkSoft: '#97663a',
    flowers: ['#ee7d1a', '#f9b51e', '#fff0c4'], sky: ['#3a2a58', '#8c3f5f', '#ea8152', '#fcd187'],
  },
  peacock: {
    label: 'Peacock',
    main: '#0f5f73', deep: '#07323f', bright: '#1f8b9a', soft: '#a9d6d6', pale: '#e6f4f1',
    gold: '#b28a3f', goldDeep: '#785a23', goldPale: '#e6d09a', paper: '#faf6e8', paperEdge: '#e4dcc0', ink: '#0c4050', inkSoft: '#4d7580',
    flowers: ['#1c8f8c', '#e9a13b', '#dff3ea'], sky: ['#12284f', '#2b5a86', '#cf8f86', '#f7cd9c'],
  },
  lotus: {
    label: 'Lotus',
    main: '#b34a6a', deep: '#6c2440', bright: '#d8718e', soft: '#f4cdd6', pale: '#fdf1f2',
    gold: '#b7904c', goldDeep: '#7f612c', goldPale: '#ecd8a8', paper: '#fdf6ef', paperEdge: '#efe0d2', ink: '#702a44', inkSoft: '#9c6a78',
    flowers: ['#e0708f', '#f3b36b', '#fde4e6'], sky: ['#3d3566', '#86577f', '#eb9595', '#fcd3b0'],
  },
});
