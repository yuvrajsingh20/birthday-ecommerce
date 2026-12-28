/**
 * The maker's six small drawings, one for each thing that can have happened (step 2). Cut from flat paper like the
 * film: light from the top left, no outlines. Each is 48 x 48.
 */
import { fromHTML } from '../../core/dom.js';

const INSIDE = {
  // a speech bubble, cracked
  words: `<path fill="#7a66c2" d="M7 12Q7 7 12 7H25.500L20.500 15L26 18.500L20 26L22.500 31.500H21.500L13.500 39V31.500H12Q7 31.500 7 26.500Z"/>
    <path fill="#9886da" d="M7 12Q7 7 12 7H25.500L24.200 9.200H13Q9.600 9.200 9.600 12.600V31Q7 29.800 7 26.500Z"/>
    <g transform="rotate(7 34 20) translate(2.200 .8)"><path fill="#7a66c2" d="M27 7H36.500Q41.500 7 41.500 12V26.500Q41.500 31.500 36.500 31.500H24L21.500 26L27.500 18.500L22 15Z"/><path fill="#634fac" d="M41.500 12V26.500Q41.500 31.500 36.500 31.500H24L23.200 29.300H35.500Q39 29.300 39 25.800V8Q41.500 9 41.500 12Z"/></g>`,
  // two of them, bumping into each other
  fight: `<path fill="#d6547e" d="M3 17Q3 12.500 7.500 12.500H18.500Q23 12.500 23 17V25.500Q23 30 18.500 30H14L8.500 35.500V30H7.500Q3 30 3 25.500Z"/>
    <path fill="#ea779a" d="M3 17Q3 12.500 7.500 12.500H18.500Q20.500 12.500 21.700 13.700L19 14.700H8.500Q5.400 14.700 5.400 17.800V29.500Q3 28.500 3 25.500Z"/>
    <path fill="#7a66c2" d="M25 22Q25 17.500 29.500 17.500H40.500Q45 17.500 45 22V30.500Q45 35 40.500 35H39.500V41L33.500 35H29.500Q25 35 25 30.500Z"/>
    <path fill="#9886da" d="M25 22Q25 17.500 29.500 17.500H40.500Q42.300 17.500 43.600 18.700L41 19.700H30.500Q27.400 19.700 27.400 22.800V34.400Q25 33.400 25 30.500Z"/>
    <path fill="none" stroke="#2d1452" stroke-width="2.200" stroke-linecap="round" d="M24.500 11.500V5.500M29.500 12.500L32.500 7.500M19.500 9L17.500 5"/>`,
  // an empty chair
  absent: `<path fill="#4a285c" opacity=".14" d="M10 44.500Q26 40.500 43 44.500Q26 47.500 10 44.500Z"/>
    <path fill="#8f5f3a" d="M29.500 31H32.500V41.500H29.500ZM17 31H19.500V40H17Z"/>
    <path fill="#c49868" d="M12.500 4.500H16V28H12.500ZM29 4.500H32.500V28H29Z"/><path fill="#e8c394" d="M12.500 4.500H14V28H12.500ZM29 4.500H30.500V28H29Z"/>
    <path fill="#d9ac7a" d="M14 6H31V11.500H14ZM14 15H31V18.500H14Z"/><path fill="#b18354" d="M14 10H31V11.500H14ZM14 17.200H31V18.500H14Z"/>
    <path fill="#9886da" d="M13.500 23.500Q13.500 21.500 15.500 21.500H31Q32.500 21.500 33.300 22.700L36.500 27H12.500Z"/>
    <path fill="#d9ac7a" d="M11 27H37.500V30.500H11Z"/><path fill="#b18354" d="M11 30.500H37.500V32.500H11Z"/>
    <path fill="#c49868" d="M11.500 32.500H15V44.500H11.500ZM34 32.500H37.500V44.500H34Z"/><path fill="#e8c394" d="M11.500 32.500H13V44.500H11.500ZM34 32.500H35.500V44.500H34Z"/>`,
  // a friendship band that has snapped
  promise: `<path fill="none" stroke="#d6547e" stroke-width="3.400" d="M21.500 38.200A15 15 0 1 1 38 27.500"/>
    <path fill="none" stroke="#ea779a" stroke-width="1.200" stroke-dasharray="2 3" d="M21.500 38.200A15 15 0 1 1 38 27.500"/>
    <path fill="none" stroke="#d6547e" stroke-width="1.500" stroke-linecap="round" d="M22 38.400L26.500 38M22 38.400L26 41.200M21.600 38.600L23 42.500M37.800 27.500L35.500 31.500M37.800 27.500L38.500 32.300M38 27.200L42 30.500"/>
    <circle cx="24" cy="8.500" r="5" fill="#7a66c2"/><path fill="#9886da" d="M19 8.500A5 5 0 0 1 26.500 4.200A6.500 6.500 0 0 0 20.300 11.800A5 5 0 0 1 19 8.500Z"/>
    <circle cx="15.300" cy="11.500" r="3.500" fill="#cb744e"/><circle cx="32.700" cy="11.500" r="3.500" fill="#cb744e"/><circle cx="14.200" cy="10.400" r="1.300" fill="#e9b08d"/><circle cx="31.600" cy="10.400" r="1.300" fill="#e9b08d"/>
    <circle cx="10.200" cy="17.700" r="2.700" fill="#f3d6a4"/><circle cx="37.800" cy="17.700" r="2.700" fill="#f3d6a4"/>
    <circle cx="34" cy="41" r="3.500" fill="#7a66c2"/><circle cx="32.800" cy="39.800" r="1.300" fill="#b3a5e6"/>`,
  // a calendar with a day that was ringed
  forgot: `<path fill="#e4d6c8" d="M9 11H41V43H9Z"/><path fill="#fffaf2" stroke="#e4d6c8" stroke-width="1" d="M7.500 9.500H39.500V34L32.500 41.500H7.500Z"/>
    <path fill="#d9c8d6" d="M39.500 34L32.500 41.500V34Z"/>
    <path fill="#d6547e" d="M7 9H40V17.500H7Z"/><path fill="#ea779a" d="M7 9H40V11H9.200V17.500H7Z"/>
    <path fill="none" stroke="#2d1452" stroke-width="2.600" stroke-linecap="round" d="M15.500 6V12M31.500 6V12"/>
    <path fill="#c5b6dc" d="M12 21.500h3.400v3.400h-3.400zM18.600 21.500h3.400v3.400h-3.400zM25.200 21.500h3.400v3.400h-3.400zM31.800 21.500h3.400v3.400h-3.400zM12 28.500h3.400v3.400h-3.400zM18.600 28.500h3.400v3.400h-3.400zM31.800 28.500h3.400v3.400h-3.400zM12 35.500h3.400v3.400h-3.400zM18.600 35.500h3.400v3.400h-3.400z"/>
    <path fill="#7a66c2" d="M25.200 28.500h3.400v3.400h-3.400z"/>
    <path fill="none" stroke="#c4426f" stroke-width="2" stroke-linecap="round" d="M32 27.500C31 24 24 23.500 22.300 27.500C20.500 32 24 36 28 35.300C32.500 34.500 33 28.500 28.500 25.500"/>`,
  // a folded note and a pencil
  other: `<path fill="#e4d6c8" d="M8.500 11.500L31.500 8.500L35 40L12 43Z"/><path fill="#fffaf2" d="M7 9.500L30 6.500L33.500 38.500L10.500 41.500Z"/>
    <path fill="#eee3f8" d="M8.700 25.500L32 22.500L33.500 38.500L10.500 41.500Z"/>
    <path fill="none" stroke="#b7a4da" stroke-width="1.900" stroke-linecap="round" d="M12 15.500L26 13.700M12.600 20.500L22 19.300"/>
    <g transform="rotate(38 30 26)"><path fill="#ea779a" d="M27 5.500Q27 3.500 29 3.500H31.500Q33.500 3.500 33.500 5.500V9H27Z"/><path fill="#b9afc9" d="M27 9H33.500V12H27Z"/><path fill="#f0ac2e" d="M27 12H33.500V35H27Z"/><path fill="#f7cf74" d="M27 12H29.200V35H27Z"/><path fill="#cf8b16" d="M31.300 12H33.500V35H31.300Z"/><path fill="#f3d9b4" d="M27 35H33.500L30.250 42.500Z"/><path fill="#2d1452" d="M29 39.600H31.500L30.250 42.500Z"/></g>`,
};

export const drawing = (id) => fromHTML(`<svg class="ap-drawing" viewBox="0 0 48 48" aria-hidden="true">${INSIDE[id]}</svg>`);
