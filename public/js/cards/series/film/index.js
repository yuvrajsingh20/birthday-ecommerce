/**
 * The series card's film: a ticket, the projector, the seats, and then the show itself, one long page to scroll.
 *
 *   createFilm({ host, gift, mode, start })   gift: gift.js toGift(). Returns the stage (kit/stage.js)
 */
import { createStage } from '../../kit/stage.js';
import { ticket } from './ticket.js';
import { intro } from './intro.js';
import { who } from './who.js';
import { show } from './show.js';

export const createFilm = (options) => createStage({ ...options, name: 'sr', scenes: [ticket, intro, who, show] });
