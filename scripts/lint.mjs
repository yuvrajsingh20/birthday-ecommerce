#!/usr/bin/env node
/**
 * Dependency-free lint: `npm run lint`.
 *
 * 1. Syntax: every .js/.mjs file under server/, public/js/, public/dev/, scripts/ and tests/ must parse
 *    (node --check; ES modules, as package.json says "type": "module").
 * 2. A few rules that matter for a payments site, on the same files:
 *    - no eval() / new Function() (CSP and injection risk)
 *    - no `debugger;` statements and no leftover merge-conflict markers
 *    - server code never logs a secret config value (key secret, webhook secret, Supabase key, API secret)
 * Exits 1 on any problem and prints file:line for each.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['server', 'public/js', 'public/dev', 'scripts', 'tests'];
const SKIP = new Set(['node_modules', 'output', '.git']);

function walk(dir, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.(m?js)$/.test(e.name)) out.push(full);
  }
  return out;
}

const RULES = [
  { re: /\beval\s*\(/, msg: 'eval() is not allowed' },
  { re: /\bnew\s+Function\s*\(/, msg: 'new Function() is not allowed' },
  { re: /^\s*debugger\s*;?\s*$/, msg: 'debugger statement' },
  { re: /^(<{7}|={7}|>{7})( |$)/, msg: 'merge-conflict marker' },
];
// A secret's VALUE read inside a console call (mentioning a variable's name in a message is fine).
const SECRET_LOG = /console\.(log|info|warn|error)\(.*(config\.[\w.]*\b(keySecret|webhookSecret|secretKey|apiSecret)\b|process\.env\.[A-Z0-9_]*SECRET)/;
const SELF = path.relative(ROOT, fileURLToPath(import.meta.url));

const files = DIRS.flatMap((d) => walk(path.join(ROOT, d)));
const problems = [];
for (const file of files) {
  const rel = path.relative(ROOT, file);
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) problems.push(`${rel}: syntax error\n${(r.stderr || '').split('\n').slice(0, 6).join('\n')}`);
  if (rel === SELF) continue; // its own rule patterns would match themselves
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const rule of RULES) if (rule.re.test(line)) problems.push(`${rel}:${i + 1}: ${rule.msg}`);
    if (rel.startsWith('server') && SECRET_LOG.test(line)) problems.push(`${rel}:${i + 1}: a secret config value is logged`);
  });
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\nlint: ${problems.length} problem(s) in ${files.length} files`);
  process.exit(1);
}
console.log(`lint: ${files.length} files OK (syntax + safety rules)`);
