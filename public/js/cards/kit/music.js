/**
 * The cards' music: a track of its own for each one, made by scripts/card-music.mjs. It loops without a gap: it
 * is decoded into a buffer, and loopSeconds is where the music begins again (an MP3 has a little silence at its end).
 */
import * as audio from '../../core/audio.js';

export const CARD_MUSIC = Object.freeze({
  apology: { url: '/audio/cards/apology.mp3', loopSeconds: 72.72 },
  series: { url: '/audio/cards/series.mp3', loopSeconds: 73.04 },
  period: { url: '/audio/cards/period.mp3', loopSeconds: 73.84 },
  wedding: { url: '/audio/cards/wedding.mp3', loopSeconds: 80 },
});

/** The music of the invitation's video: one track for each of its lengths (seconds), with a proper ending. */
export const WEDDING_TRACKS = Object.freeze({
  32: '/audio/cards/wedding-32.aac',
  40: '/audio/cards/wedding-40.aac',
  48: '/audio/cards/wedding-48.aac',
  56: '/audio/cards/wedding-56.aac',
});

/** Call it once, before anything plays: the effects are softer too, as in the recaps. */
export function useCardMusic(id) {
  const { url, loopSeconds } = CARD_MUSIC[id];
  audio.configure({ songUrl: null, softSfx: true, musicUrl: '', themeUrl: url, themeLoopSeconds: loopSeconds, carolUrl: '' });
}
