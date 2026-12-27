/**
 * Photo pipeline for step 4: validate -> decode (EXIF-aware) -> resize -> WebP/JPEG -> upload.
 *
 * createPhotoManager({ max, onChange, onToast }) returns
 *   { items, subscribe(fn), addFiles(FileList), remove(localId), retry(localId),
 *     setCaption(localId, text), busy(), failed(), restore(draftPhotos), toDraft() }
 * Listeners get (items, item?, kind?) — item is set for per-photo updates (progress, caption).
 * Each item: { localId, status: 'processing'|'uploading'|'done'|'error', progress, preview, id, url, caption, w, h, blob }
 */
import { uploadPhoto } from '../core/api.js';
import { clipChars } from '../core/dom.js';
import { MAX_PHOTOS } from '../core/limits.js';

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_SIDE = 1000;
const QUALITY = 0.82;
const CAPTION_MAX = 60;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i;

let webpOk = null;
function canEncodeWebp() {
  if (webpOk == null) {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 2;
      webpOk = c.toDataURL('image/webp').startsWith('data:image/webp');
    } catch { webpOk = false; }
  }
  return webpOk;
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

/** Resize + re-encode. Returns { blob, w, h }. */
export async function compress(file) {
  const bmp = await decode(file);
  const sw = bmp.width || bmp.naturalWidth;
  const sh = bmp.height || bmp.naturalHeight;
  if (!sw || !sh) throw new Error('decode');
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background, like a print
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  let blob = null;
  if (canEncodeWebp()) blob = await toBlob(canvas, 'image/webp', QUALITY);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.85);
  if (!blob) throw new Error('encode');
  return { blob, w, h };
}

let seq = 0;

export function createPhotoManager({ max = MAX_PHOTOS, onChange = () => {}, onToast = () => {}, draftId = '' } = {}) {
  const items = [];
  const listeners = new Set();
  const notify = (item, kind) => {
    onChange(items, item, kind);
    for (const fn of [...listeners]) fn(items, item, kind);
  };
  const emit = () => notify();
  const find = (localId) => items.find((it) => it.localId === localId);

  async function upload(item) {
    item.status = 'uploading';
    item.progress = 0;
    emit();
    let attempt = 0;
    while (attempt < 3) {
      try {
        const res = await uploadPhoto(item.blob, {
          draftId,
          onProgress: (p) => { item.progress = p; notify(item); },
        });
        if (!items.includes(item)) return; // removed meanwhile
        item.id = res.id;
        item.url = res.url;
        item.status = 'done';
        item.progress = 1;
        emit();
        return;
      } catch (err) {
        if (!items.includes(item)) return;
        attempt++;
        if (err && (err.status === 413 || err.status === 415)) break;
        if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 1000));
      }
    }
    item.status = 'error';
    emit();
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const free = max - items.length;
    if (free <= 0) { onToast('s4.full', { max }); return; }
    if (files.length > free) onToast('s4.onlyMore', { n: free });
    for (const file of files.slice(0, free)) {
      const looksLikeImage = (file.type && file.type.startsWith('image/')) || IMAGE_EXT.test(file.name || '');
      if (!looksLikeImage) { onToast('s4.notPhoto'); continue; }
      if (file.size > MAX_INPUT_BYTES) { onToast('s4.tooBig'); continue; }
      const item = { localId: `p${++seq}`, status: 'processing', progress: 0, preview: '', id: '', url: '', caption: '', w: 0, h: 0, blob: null };
      items.push(item);
      emit();
      try {
        const { blob, w, h } = await compress(file);
        if (!items.includes(item)) continue;
        item.blob = blob;
        item.w = w;
        item.h = h;
        item.preview = URL.createObjectURL(blob);
        upload(item);
      } catch {
        const i = items.indexOf(item);
        if (i >= 0) items.splice(i, 1);
        onToast('s4.badFormat');
        emit();
      }
    }
  }

  function remove(localId) {
    const i = items.findIndex((it) => it.localId === localId);
    if (i < 0) return;
    const [it] = items.splice(i, 1);
    if (it.preview && it.preview.startsWith('blob:')) URL.revokeObjectURL(it.preview);
    emit();
  }

  function retry(localId) {
    const it = find(localId);
    if (it && it.status === 'error' && it.blob) upload(it);
  }

  function setCaption(localId, text) {
    const it = find(localId);
    if (!it) return;
    it.caption = clipChars(text, CAPTION_MAX);
    notify(it, 'caption');
  }

  /** Bring back photos from a saved draft (already uploaded). Drops the ones that expired, and resolves to how many. */
  async function restore(draftPhotos) {
    const list = (draftPhotos || []).slice(0, max);
    for (const p of list) {
      items.push({ localId: `p${++seq}`, status: 'done', progress: 1, preview: p.url, id: p.id, url: p.url, caption: p.caption || '', w: p.w || 0, h: p.h || 0, blob: null });
    }
    emit();
    const checks = await Promise.all(items.map(async (it) => {
      try {
        const r = await fetch(it.url, { method: 'HEAD', cache: 'no-store' });
        return r.status === 404 || r.status === 410 ? it : null;
      } catch { return null; }
    }));
    const expired = checks.filter(Boolean);
    if (expired.length) {
      for (const it of expired) items.splice(items.indexOf(it), 1);
      onToast('s4.expired', { n: expired.length });
      emit();
    }
    return expired.length;
  }

  return {
    items,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    addFiles,
    remove,
    retry,
    setCaption,
    restore,
    busy: () => items.some((it) => it.status === 'processing' || it.status === 'uploading'),
    failed: () => items.some((it) => it.status === 'error'),
    toDraft: () => items.filter((it) => it.status === 'done' && it.url).map((it) => ({ id: it.id, url: it.url, caption: it.caption, w: it.w, h: it.h })),
  };
}
