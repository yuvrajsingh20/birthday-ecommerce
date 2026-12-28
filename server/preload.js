/**
 * Files a page needs at once, named in its <head>. Otherwise a browser learns of every script only from the one before
 * it: ten times there and back, and on a slow line that takes longer than the files themselves.
 *
 *   preloadTags(files)   <link> tags for these files of public/, in this order. A script brings along what it imports
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';

const PUBLIC = path.join(ROOT, 'public');
const TAGS = {
  '.js': (href) => `<link rel="modulepreload" href="${href}">`,
  '.css': (href) => `<link rel="preload" href="${href}" as="style">`,
  '.woff2': (href) => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>`,
};
/** import … from './x.js', export … from './x.js' and import './x.js', each at the beginning of its line. */
const IMPORTS = /^(?:import|export)\s(?:[^'";]*?\sfrom\s)?'(\.[^']+)'/gm;

function add(file, all) {
  if (all.has(file)) return;
  all.add(file);
  if (!file.endsWith('.js')) return;
  for (const [, from] of fs.readFileSync(path.join(PUBLIC, file), 'utf8').matchAll(IMPORTS)) add(path.posix.join(path.posix.dirname(file), from), all);
}

const known = new Map();
export function preloadTags(files) {
  const key = files.join(' ');
  if (known.has(key) && config.isProd) return known.get(key);
  let tags = '';
  try {
    const all = new Set();
    for (const file of files) add(file, all);
    tags = [...all].map((file) => TAGS[path.extname(file)](file)).join('\n  ');
  } catch (err) {
    console.error('preload:', err.message); // the page is only slower without them
  }
  known.set(key, tags);
  return tags;
}
