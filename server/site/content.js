/**
 * File-based content for the public site (see docs/seo/BLOG_PUBLISHING_GUIDELINES.md).
 *
 *   content/pages/<name>.html     landing pages, about, contact          type "page"
 *   content/blog/<slug>.html      articles, served at /blog/<slug>        type "article"
 *   content/legal/<name>.html     privacy, terms, delivery                type "legal"
 *
 * Each file starts with a JSON front-matter block inside an HTML comment, then the body HTML:
 *
 *   <!--
 *   { "title": "…", "description": "…", "h1": "…", "path": "/digital-birthday-gifts", … }
 *   -->
 *   <section>…</section>
 *
 * HTML (not Markdown) keeps the server dependency-free, and *.md is git-ignored in this repo.
 * Files are read once in production and on every request elsewhere, so edits show up on reload.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from '../config.js';

export const CONTENT_DIR = path.join(ROOT, 'content');
const KINDS = { pages: 'page', blog: 'article', legal: 'legal' };
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PATH = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

let cache = null;

/** Parse one content file. Throws with a readable message when the file is malformed. */
export function parseContent(text, file) {
  const m = /^\s*<!--\s*(\{[\s\S]*?\})\s*-->\s*/.exec(text);
  if (!m) throw new Error(`${file}: missing the <!-- { …front matter… } --> block at the top`);
  let front;
  try {
    front = JSON.parse(m[1]);
  } catch (err) {
    throw new Error(`${file}: front matter is not valid JSON (${err.message})`);
  }
  return { front, body: text.slice(m[0].length).trim() };
}

function validate(entry, file) {
  const problems = [];
  for (const k of ['title', 'description', 'h1']) if (!entry[k] || typeof entry[k] !== 'string') problems.push(`"${k}" is required`);
  if (entry.type === 'article') {
    if (!SLUG.test(entry.slug || '')) problems.push('"slug" must be lowercase words joined by dashes');
    if (!DATE.test(entry.published || '')) problems.push('"published" must be YYYY-MM-DD');
  }
  if (!PATH.test(entry.path || '')) problems.push(`"path" ${JSON.stringify(entry.path)} is not a clean lowercase path`);
  if (entry.updated && !DATE.test(entry.updated)) problems.push('"updated" must be YYYY-MM-DD');
  if (!['published', 'draft'].includes(entry.status)) problems.push('"status" must be "published" or "draft"');
  if (entry.faqs && (!Array.isArray(entry.faqs) || entry.faqs.some((f) => !f || !f.q || !f.a))) problems.push('"faqs" must be a list of { "q", "a" }');
  if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
}

function loadAll() {
  const pages = new Map();
  const errors = [];
  for (const [dir, type] of Object.entries(KINDS)) {
    const abs = path.join(CONTENT_DIR, dir);
    let names = [];
    try { names = fs.readdirSync(abs).filter((n) => n.endsWith('.html')).sort(); } catch { continue; }
    for (const name of names) {
      const file = path.join(abs, name);
      const rel = path.relative(ROOT, file);
      try {
        const text = fs.readFileSync(file, 'utf8');
        const { front, body } = parseContent(text, rel);
        const entry = {
          type,
          status: 'published',
          indexable: true,
          ...front,
          body,
          file: rel,
          mtime: fs.statSync(file).mtime.toISOString().slice(0, 10),
        };
        if (type === 'article') entry.path = `/blog/${entry.slug}`;
        validate(entry, rel);
        if (pages.has(entry.path)) throw new Error(`${rel}: path ${entry.path} is already used by ${pages.get(entry.path).file}`);
        pages.set(entry.path, entry);
      } catch (err) {
        errors.push(err.message);
      }
    }
  }
  for (const e of errors) console.error('[content]', e);
  return { pages, errors };
}

function current() {
  if (!cache || !config.isProd) cache = loadAll();
  return cache;
}

/** Drafts are visible locally (with a banner and noindex) but never in production. */
export const isLive = (p) => p.status === 'published' || !config.isProd;

/** Every page that can be served right now, keyed by path. */
export function allPages() {
  return [...current().pages.values()].filter(isLive);
}

export function getPage(p) {
  const page = current().pages.get(p);
  return page && isLive(page) ? page : null;
}

/** Published articles, newest first. */
export function articles() {
  return allPages()
    .filter((p) => p.type === 'article' && p.status === 'published')
    .sort((a, b) => (b.published || '').localeCompare(a.published || '') || a.title.localeCompare(b.title));
}

/** Content problems found while loading (used by tests and the start-up log). */
export function contentErrors() {
  return current().errors;
}

/** The date a page last changed: its "updated" field, else "published", else the file's mtime. */
export const lastModified = (p) => p.updated || p.published || p.mtime;
