/**
 * What the buyer of a yearly recap can still change after paying (edit.js shows it and saves it): the
 * three moments, the song and the camera's roll. The wizard's own fields (fields.js) in one page.
 */
import { sleep } from '../core/dom.js';
import { momentsField, songField, rollField } from './fields.js';

export function recapForm({ recap, photos, onChange }) {
  const captions = [0, 1, 2].map((i) => recap.moments[i] || '');
  const trimmed = () => captions.map((c) => c.trim());
  let [link, linkAt] = [recap.songUrl, 0]; // the song's, and when it was pasted

  const moments = momentsField({ slots: photos.slots, captions: [...captions], onCaption: (i, text) => { captions[i] = text; }, onChange });
  const song = songField({
    song: { url: recap.songUrl, title: recap.songTitle, artist: recap.songArtist },
    onChange({ url }) {
      if (url !== link) [link, linkAt] = [url, Date.now()];
      onChange();
    },
  });
  const roll = rollField({ roll: photos.roll, onChange });

  return {
    parts: [['Your three moments', moments], ['Your song', song], ['Your camera roll', roll]],
    state: () => [trimmed(), song.song().url],
    missing() {
      if (!moments.captionsOk()) return 'Add a caption to every moment.';
      return song.state() === 'bad' ? 'Paste a YouTube link.' : '';
    },
    /** The title of a song that was pasted a moment ago is still on its way. It gets 2.5 seconds, no more. */
    async ready() {
      while (link && !song.song().title && Date.now() - linkAt < 2500) await sleep(100);
    },
    body() {
      const { url, title, artist } = song.song();
      // A recap from before links were asked for has only the song's name: it stays until a link is added.
      const old = url === recap.songUrl && !title;
      return {
        moments: trimmed(),
        songUrl: url,
        songTitle: old ? recap.songTitle : title,
        songArtist: old ? recap.songArtist : artist,
      };
    },
  };
}
