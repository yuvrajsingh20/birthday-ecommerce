/**
 * The home page follows the shop.  node --test tests/unit/home.test.mjs
 *
 * What it offers, how long a link lasts and how many photos fit are decided elsewhere: by which
 * content pages are published, by the configuration and by the limits. Each test renders the page in
 * one of those states and looks at its links and figures, not at its wording, which is the owner's to change.
 *
 * Hermetic, like seo-drafts.test.mjs: content/ is copied to a temporary root, which the server modules
 * use because config.js takes process.cwd() as ROOT on serverless hosts. No .env value reaches it.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CARDS } from '../../public/js/core/cards.js';
import { ROOT, hermeticEnv } from '../compliance/helpers/app.mjs';

const roots = [];
after(() => { for (const dir of roots) fs.rmSync(dir, { recursive: true, force: true }); });

/**
 * The page's HTML. on: the seasonal pages that are published, whatever the season is in the repo.
 * front: changes to the home page's front matter (undefined removes a field).
 */
function home({ on = ['christmas', 'yearly-recaps'], front = {}, env = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-home-'));
  roots.push(root);
  fs.cpSync(path.join(ROOT, 'content'), path.join(root, 'content'), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'public'), path.join(root, 'public'));
  const edit = (name, changes) => {
    const file = path.join(root, 'content', 'pages', `${name}.html`);
    const [, json, body] = /^\s*<!--\s*(\{[\s\S]*?\})\s*-->([\s\S]*)$/.exec(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, `<!--\n${JSON.stringify({ ...JSON.parse(json), ...changes })}\n-->${body}`);
  };
  for (const name of ['christmas', 'yearly-recaps']) edit(name, { status: on.includes(name) ? 'published' : 'draft' });
  edit('home', front);
  const url = (p) => JSON.stringify(pathToFileURL(path.join(ROOT, p)).href);
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    const { getPage } = await import(${url('server/site/content.js')});
    const { renderHome } = await import(${url('server/site/home.js')});
    process.stdout.write(renderHome(getPage('/'), { origin: 'https://site.test' }));
  `], {
    cwd: root,
    env: hermeticEnv({ NODE_ENV: 'production', AWS_LAMBDA_FUNCTION_NAME: 'home-unit-test', SITE_URL: 'https://site.test', DATA_DIR: path.join(root, 'data'), ...env }),
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

const text = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>|<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const part = (html, tag) => new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`).exec(html)[0];
/** Where links lead: all of them, or those whose tag has this in it. */
const hrefs = (html, having = '') => [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((a) => a.includes(having)).map((a) => /href="([^"]*)"/.exec(a)[1]);
const menu = (html) => hrefs(part(html, 'nav'));
const tiles = (html) => hrefs(html, 'class="tile ');
const cards = Object.values(CARDS).map((c) => c.create);

test('the menu and the tiles follow the season, the cards are always there, and a page that is off is not linked from anywhere', () => {
  const winter = home();
  assert.deepEqual(menu(winter), ['/birthday', '/yearly-recaps', '/christmas', '#how-it-works'], "in the order of every other page's menu");
  assert.deepEqual(tiles(winter), ['/birthday', '/yearly-recaps', '/christmas/make', ...cards]);

  // On the owner's machine too, where a draft can still be opened: what is there to see is what the live site has.
  for (const NODE_ENV of ['production', 'development']) {
    const newYear = home({ on: ['yearly-recaps'], env: { NODE_ENV } });
    assert.deepEqual(menu(newYear), ['/birthday', '/yearly-recaps', '#how-it-works'], NODE_ENV);
    assert.deepEqual(tiles(newYear), ['/birthday', '/yearly-recaps', ...cards], NODE_ENV);
    assert.ok(!hrefs(newYear).some((href) => href.startsWith('/christmas')), NODE_ENV);
    assert.doesNotMatch(text(newYear), /christmas/i, NODE_ENV);
  }

  const summer = home({ on: [] });
  assert.deepEqual(menu(summer), ['/birthday', '#how-it-works']);
  assert.deepEqual(tiles(summer), ['/birthday', ...cards]);
  assert.ok(!hrefs(summer).some((href) => /^\/(christmas|yearly-recap)/.test(href)));
});

test('the buttons lead to the maker, and the demo link to the example', () => {
  const html = home();
  assert.deepEqual(hrefs(html, 'data-cta="header"'), ['/birthday']);
  assert.deepEqual(hrefs(html, 'data-track="cta_click" data-cta="hero"'), ['/birthday']);
  assert.deepEqual(hrefs(html, 'data-track="demo_click"'), ['/demo']);
  assert.deepEqual(hrefs(html, 'data-track="cta_click" data-cta="product-'), tiles(html));
});

test('how long a link lasts and how many photos fit come from the shop, not from the design', () => {
  const html = home({ env: { LINK_EXPIRY_DAYS: '60' } });
  for (const place of ['main', 'footer']) assert.match(text(part(html, place)), /\b60 days\b/, place);
  assert.doesNotMatch(text(html), /1 year|90 days|\{\{/);
  // The number of photos is not a setting, so this looks for one typed into the page's words instead of {{photos}}.
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'content/pages/home.html'), 'utf8'), /up to \d/i);
});

test('it keeps what the rest of the site relies on: the sections others link to, the pictures, the way into the admin', () => {
  const html = home();
  for (const id of ['surprises', 'how-it-works', 'pricing']) assert.equal(html.split(` id="${id}"`).length - 1, 1, `/#${id}`);
  const pictures = [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
  assert.equal(pictures.length, 1 + tiles(html).length, 'the PIN screen and one for each tile');
  for (const picture of pictures) {
    const files = [...picture.matchAll(/\/img\/site\/[\w-]+\.webp/g)].map((m) => m[0]);
    assert.ok(files.length > 1 && files.every((f) => fs.existsSync(path.join(ROOT, 'public', f))), picture);
  }
  assert.match(html, /<body class="[^"]*\bis-home\b/, 'site.js reads the kind of page from it');
  assert.equal(html.split('data-admin-gate').length - 1, 1, 'the owner opens /secret from the © line');
  assert.match(html, /<script type="module" src="\/js\/site\.js/, 'the script that opens it and counts the clicks');
});

test('an optional line or picture that is taken out leaves nothing behind, and a draft says that it is one', () => {
  const bare = home({ front: { intro: undefined, hero: undefined } });
  assert.doesNotMatch(bare, /undefined|class="phone phone--hero"/);
  assert.deepEqual(tiles(bare), tiles(home()));
  assert.match(home({ front: { status: 'draft' }, env: { NODE_ENV: 'development' } }), /class="draft-banner"/);
});
