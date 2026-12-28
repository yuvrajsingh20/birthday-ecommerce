/**
 * The apology card's film: one window, one plant that has given way, and what the recipient's taps do for it.
 * The window lies under all the scenes (window.js); the scenes bring the words, and what there is to do.
 */
import { createStage } from '../../kit/stage.js';
import { createWindow } from './window.js';
import { hello } from './hello.js';
import { say } from './say.js';
import { photos } from './photos.js';
import { envelope } from './envelope.js';
import { note } from './note.js';
import { ask } from './ask.js';
import { thanks } from './thanks.js';
import { later } from './later.js';

const SCENES = [hello, say(0), say(1), say(2), photos, envelope, note, ask, thanks, later];

export function createFilm(options) {
  for (const { url } of options.gift.photos) new Image().src = url; // here by the time they are hung up
  const room = createWindow();
  return createStage({ ...options, name: 'ap', scenes: SCENES.map((make) => make(room)), chrome: room.join });
}
