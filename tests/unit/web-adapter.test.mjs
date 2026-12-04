import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleWeb } from '../../server/web-adapter.js';

async function call(path, { method = 'GET', headers } = {}) {
  const res = await Promise.race([
    handleWeb(new Request(`https://example.test${path}`, { method, headers })),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout ${method} ${path}`)), 3000)),
  ]);
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, body: buf, headers: res.headers };
}

describe('web-adapter null-body statuses', () => {
  it('returns 204 for /favicon.ico without hanging', async () => {
    const { status, body } = await call('/favicon.ico');
    assert.equal(status, 204);
    assert.equal(body.length, 0);
  });

  it('returns 304 with empty body when If-None-Match matches', async () => {
    const first = await call('/css/site.css');
    assert.equal(first.status, 200);
    const etag = first.headers.get('etag');
    assert.ok(etag);
    const second = await call('/css/site.css', { headers: { 'if-none-match': etag } });
    assert.equal(second.status, 304);
    assert.equal(second.body.length, 0);
  });

  it('HEAD /api/health returns no body', async () => {
    const { status, body } = await call('/api/health', { method: 'HEAD' });
    assert.equal(status, 200);
    assert.equal(body.length, 0);
  });
});
