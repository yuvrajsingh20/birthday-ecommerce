/**
 * Santa's visit in the Christmas film (public/js/film/santa.js): on any screen and with any number of
 * gifts, the sleigh and every gift have a place of their own.
 * node --test tests/unit/santa-layout.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange } from '../../public/js/film/santa.js';

/** The room left under the heading, from a small phone on its side to a big monitor. */
const ROOMS = [[540, 170], [639, 226], [816, 240], [552, 320], [292, 380], [332, 452], [347, 480], [362, 655], [402, 740], [728, 830], [984, 575], [1326, 575], [1400, 705], [1880, 885], [2520, 1240]];
const inside = (b, w, h) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
const apart = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));

test('the sleigh and the gifts stay inside the room and never touch', () => {
  for (const [w, h] of ROOMS) {
    for (let n = 0; n <= 5; n++) {
      const { lane, cells } = arrange(w, h, n);
      const at = `${w}x${h}, ${n} gifts`;
      assert.equal(cells.length, n, at);
      const all = [lane, ...cells];
      for (const b of all) assert.ok(inside(b, w, h), `${at}: ${JSON.stringify(b)} is not inside`);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(apart(all[i], all[j]) >= 7.9, `${at}: ${i} and ${j} are ${apart(all[i], all[j]).toFixed(1)} px apart`);
    }
  }
});

test('gifts are one size, in centred rows that differ by one gift at most', () => {
  for (const [w, h] of ROOMS) {
    for (let n = 1; n <= 5; n++) {
      const { cells } = arrange(w, h, n);
      const at = `${w}x${h}, ${n} gifts`;
      for (const c of cells) assert.ok(Math.abs(c.w - cells[0].w) < 0.01 && Math.abs(c.h - cells[0].h) < 0.01, at);
      const rows = [...new Set(cells.map((c) => c.y.toFixed(2)))].map((y) => cells.filter((c) => c.y.toFixed(2) === y));
      const sizes = rows.map((r) => r.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${at}: rows of ${sizes}`);
      for (const r of rows) assert.ok(Math.abs((r[0].x + r[r.length - 1].x + r[0].w) / 2 - w / 2) < 0.5, `${at}: a row is off centre`);
    }
  }
});

test('a note is big enough to read and to tap, even on the smallest screens', () => {
  for (const [w, h] of ROOMS) {
    const { cells, lane } = arrange(w, h, 5);
    assert.ok(cells[0].w >= 96 && cells[0].h >= 78, `${w}x${h}: notes of ${cells[0].w.toFixed(0)}x${cells[0].h.toFixed(0)}`);
    assert.ok(lane.h >= 56, `${w}x${h}: a sleigh ${lane.h.toFixed(0)} px tall`);
  }
});
