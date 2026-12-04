/**
 * On Vercel the app is entered through app/route-handler.js -> server/web-adapter.js, never through
 * server/index.js. Anything that only server/index.js imports (such as the business/policy {{token}}
 * provider) is missing in production. These tests render pages through the Vercel entry and fail on
 * any unfilled {{token}}.  node --test tests/unit/
 *
 * Runs in a child process with every name from .env / .env.example set to '' (config.js only fills
 * unset names), so a developer's .env can never leak keys into the run.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function blankEnv() {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME };
  for (const file of ['.env', '.env.example']) {
    let text = '';
    try { text = fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=/gm)) env[m[1]] = '';
  }
  return env;
}

const PATHS = ['/pricing', '/privacy-policy', '/terms-and-conditions', '/cancellation-and-refund-policy', '/shipping-and-delivery-policy', '/contact', '/about', '/llms.txt'];

/** GET each path through the Vercel entry (handleWeb); returns { path: [unfilled tokens] }. */
function unfilledViaVercelEntry() {
  const adapter = pathToFileURL(path.join(ROOT, 'server/web-adapter.js')).href;
  const script = `
    const { handleWeb } = await import(${JSON.stringify(adapter)});
    const out = {};
    for (const p of ${JSON.stringify(PATHS)}) {
      const res = await handleWeb(new Request('https://example.test' + p));
      const text = await res.text();
      out[p] = { status: res.status, tokens: [...new Set(text.match(/\\{\\{\\w+\\}\\}/g) || [])] };
    }
    console.log(JSON.stringify(out));
    process.exit(0);`;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-entry-'));
  try {
    const raw = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: ROOT,
      env: { ...blankEnv(), NODE_ENV: 'test', SITE_URL: 'https://site.test', SEO_INDEXING: 'on', DATA_DIR: dataDir },
      encoding: 'utf8',
      timeout: 30_000,
    });
    return JSON.parse(raw.trim().split('\n').pop());
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test('pages served through the Vercel entry have every {{token}} filled', () => {
  const pages = unfilledViaVercelEntry();
  for (const [p, r] of Object.entries(pages)) {
    assert.equal(r.status, 200, `${p}: status ${r.status}`);
    assert.deepEqual(r.tokens, [], `${p}: unfilled ${r.tokens.join(' ')}`);
  }
});
