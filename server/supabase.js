/**
 * Supabase Storage helper (no SDK — raw fetch, works with sb_secret_ / sb_publishable_ keys).
 * New-format keys go only on the `apikey` header (they are not JWTs).
 */
import { config } from './config.js';

const conf = config.supabase;
export const supabaseEnabled = Boolean(conf.url && conf.secretKey);

const MIME = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

function api(path, { method = 'GET', headers = {}, body, duplex } = {}) {
  const init = {
    method,
    headers: {
      apikey: conf.secretKey,
      ...headers,
    },
  };
  if (body !== undefined) init.body = body;
  if (duplex) init.duplex = duplex;
  return fetch(`${conf.url}${path}`, init);
}

let bucketReady = null;

/** Create the media bucket once (private). Safe to call repeatedly. */
export async function ensureBucket() {
  if (!supabaseEnabled) return false;
  if (bucketReady) return bucketReady;
  bucketReady = (async () => {
    const get = await api(`/storage/v1/bucket/${encodeURIComponent(conf.bucket)}`);
    if (get.ok) return true;
    const create = await api('/storage/v1/bucket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: conf.bucket,
        name: conf.bucket,
        public: false,
        file_size_limit: 50 * 1024 * 1024,
        allowed_mime_types: [
          'image/webp', 'image/jpeg', 'image/png',
          'video/mp4', 'video/webm',
        ],
      }),
    });
    if (!create.ok && create.status !== 409) {
      const text = await create.text().catch(() => '');
      throw new Error(`supabase bucket create failed: ${create.status} ${text}`);
    }
    return true;
  })().catch((err) => {
    bucketReady = null;
    throw err;
  });
  return bucketReady;
}

export function contentTypeFor(ext) {
  return MIME[ext] || 'application/octet-stream';
}

export async function uploadObject(objectPath, buffer, contentType) {
  await ensureBucket();
  const res = await api(`/storage/v1/object/${conf.bucket}/${objectPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: buffer,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`supabase upload failed: ${res.status} ${text}`);
  }
}

export async function downloadObject(objectPath) {
  if (!supabaseEnabled) return null;
  const res = await api(`/storage/v1/object/${conf.bucket}/${objectPath}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    // Storage sometimes wraps missing objects as HTTP 400 + statusCode 404.
    if (res.status === 400 && /not_found|NoSuchKey|"404"/i.test(text)) return null;
    throw new Error(`supabase download failed: ${res.status} ${text}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const type = res.headers.get('content-type') || contentTypeFor(objectPath.split('.').pop());
  return { buffer: buf, contentType: type, size: buf.length };
}

export async function objectExists(objectPath) {
  if (!supabaseEnabled) return false;
  const res = await api(`/storage/v1/object/${conf.bucket}/${objectPath}`, { method: 'HEAD' });
  if (res.ok) return true;
  // Missing is final — don't add a second round trip on every wrong extension probe.
  if (res.status === 404) return false;
  // Some gateways reject HEAD (405/501) or answer ambiguously (400): try the info endpoint once.
  if (res.status === 400 || res.status === 405 || res.status === 501) {
    const info = await api(`/storage/v1/object/info/${conf.bucket}/${objectPath}`);
    return info.ok;
  }
  return false;
}

export async function copyObject(fromPath, toPath) {
  await ensureBucket();
  const res = await api('/storage/v1/object/copy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bucketId: conf.bucket,
      sourceKey: fromPath,
      destinationBucket: conf.bucket,
      destinationKey: toPath,
    }),
  });
  if (!res.ok && res.status !== 400) {
    // 400 can mean destination already exists — treat as ok after a check
    const text = await res.text().catch(() => '');
    if (res.status === 400 && /already exists|Duplicate/i.test(text)) return;
    throw new Error(`supabase copy failed: ${res.status} ${text}`);
  }
}

export async function removeObjects(paths) {
  if (!supabaseEnabled || !paths.length) return;
  const res = await api(`/storage/v1/object/${conf.bucket}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`supabase delete failed: ${res.status} ${text}`);
  }
}

export async function listObjects(prefix, { limit = 1000, offset = 0 } = {}) {
  if (!supabaseEnabled) return [];
  const res = await api(`/storage/v1/object/list/${conf.bucket}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prefix: prefix.replace(/^\//, ''),
      limit,
      offset,
      sortBy: { column: 'created_at', order: 'asc' },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`supabase list failed: ${res.status} ${text}`);
  }
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

export function uploadPath(id, ext) {
  return `uploads/${id}.${ext}`;
}

export function mediaPath(giftId, name) {
  return `media/${giftId}/${name}`;
}

export function publicObjectUrl(objectPath) {
  if (!supabaseEnabled) return '';
  return `${conf.url}/storage/v1/object/public/${conf.bucket}/${objectPath}`;
}
