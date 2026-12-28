/**
 * Takes the pictures out of the kind of MP4 a browser records: a row of fragments (moof, mdat, moof, mdat …), each with a
 * small index of its own.
 *
 *   readFragments(bytes)   { avcC, samples: [{ data, at, key }] } as muxMp4() takes them (mp4.js), the first one at 0; or
 *                          null if this is something else
 */
const nameAt = (view, at) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));

/** The boxes that lie between two places, one after the other: { type, start, from, to }. from: behind size and name. */
function* boxes(view, from, to) {
  for (let at = from; at + 8 <= to;) {
    const wide = view.getUint32(at) === 1; // the real size comes after the name then
    const size = wide ? Number(view.getBigUint64(at + 8)) : view.getUint32(at) || to - at;
    if (size < 8 || at + size > to) return;
    yield { type: nameAt(view, at + 4), start: at, from: at + (wide ? 16 : 8), to: at + size };
    at += size;
  }
}
const all = (view, box, type) => [...boxes(view, box.from, box.to)].filter((b) => b.type === type);
/** The first box on a way such as 'mdia/minf/stbl'. */
const inside = (view, box, way) => way.split('/').reduce((b, type) => b && all(view, b, type)[0], box);

/** The track with the pictures: its number, its ticks a second, its avcC, and what its fragments say only once. */
function pictureTrack(view, bytes, moov) {
  const trak = all(view, moov, 'trak').find((t) => { const hdlr = inside(view, t, 'mdia/hdlr'); return hdlr && nameAt(view, hdlr.from + 8) === 'vide'; });
  const stsd = trak && inside(view, trak, 'mdia/minf/stbl/stsd');
  const entry = stsd && [...boxes(view, stsd.from + 8, stsd.to)][0];
  const avcC = entry && /^avc[13]$/.test(entry.type) && all(view, { from: entry.from + 78, to: entry.to }, 'avcC')[0];
  if (!avcC) return null;
  const [tkhd, mdhd] = [inside(view, trak, 'tkhd'), inside(view, trak, 'mdia/mdhd')];
  const long = (box) => view.getUint8(box.from) === 1; // version 1 has dates of 64 bits
  const id = view.getUint32(tkhd.from + (long(tkhd) ? 20 : 12));
  const mvex = inside(view, moov, 'mvex');
  const trex = mvex && all(view, mvex, 'trex').find((t) => view.getUint32(t.from + 4) === id);
  return {
    id,
    scale: view.getUint32(mdhd.from + (long(mdhd) ? 20 : 12)),
    avcC: bytes.slice(avcC.from, avcC.to),
    usual: trex ? { lasts: view.getUint32(trex.from + 12), size: view.getUint32(trex.from + 16), flags: view.getUint32(trex.from + 20) } : { lasts: 0, size: 0, flags: 0 },
  };
}

function read(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const file = { from: 0, to: bytes.length };
  const [moov] = all(view, file, 'moov');
  const track = moov && pictureTrack(view, bytes, moov);
  if (!track) return null;
  const samples = [];
  let time = 0; // when the next one is decoded, in ticks
  for (const moof of all(view, file, 'moof')) {
    for (const traf of all(view, moof, 'traf')) {
      const tfhd = inside(view, traf, 'tfhd');
      if (view.getUint32(tfhd.from + 4) !== track.id) continue;
      // Every field is there only if its flag is
      let at = tfhd.from + 8;
      const next = (there, usual, wide) => {
        if (!there) return usual;
        at += wide ? 8 : 4;
        return wide ? Number(view.getBigUint64(at - 8)) : view.getUint32(at - 4);
      };
      const has = view.getUint32(tfhd.from);
      const base = next(has & 1, moof.start, true);
      next(has & 2);
      const usual = { lasts: next(has & 8, track.usual.lasts), size: next(has & 16, track.usual.size), flags: next(has & 32, track.usual.flags) };
      const tfdt = inside(view, traf, 'tfdt');
      if (tfdt) { at = tfdt.from + 4; time = next(true, 0, view.getUint8(tfdt.from) === 1); }
      let data = base;
      for (const trun of all(view, traf, 'trun')) {
        const holds = view.getUint32(trun.from);
        const count = view.getUint32(trun.from + 4);
        at = trun.from + 8;
        if (holds & 1) data = base + (next(true) | 0);
        const first = next(holds & 4, null);
        for (let i = 0; i < count; i += 1) {
          const lasts = next(holds & 0x100, usual.lasts);
          const size = next(holds & 0x200, usual.size);
          const flags = next(holds & 0x400, i === 0 && first !== null ? first : usual.flags);
          const later = next(holds & 0x800, 0) | 0;
          if (!size || data + size > bytes.length) return null;
          samples.push({ data: bytes.subarray(data, data + size), at: (time + later) / track.scale, key: !(flags & 0x10000) });
          data += size;
          time += lasts;
        }
      }
    }
  }
  if (!samples.length) return null;
  const start = Math.min(...samples.map(({ at }) => at));
  return { avcC: track.avcC, samples: samples.map((s) => ({ ...s, at: s.at - start })) };
}

export function readFragments(bytes) {
  try { return read(bytes); } catch { return null; } // a box that isn't there, or a number that leads out of the file
}
