/**
 * ui-memory.test.js — メモリのビューのスライスの描き方を、ブラウザで開いて DOM で確かめる（ADR-006。CppVisualizer の同じ名前のテストを写した）
 *
 * 実際のサイト（web/）を Playwright で開き、ADR-006 の例の場面で、スライスの 3 マス（len・cap・ptr）、ptr の矢印の先の印
 * （data-ref-cell・data-ref-heap）、元の配列の下の範囲の帯（SVG の line・text）を確かめる。値の段の例は tests/adr-examples.test.js。
 * Playwright の Chromium が要る（npx playwright install chromium。CI でも入れる）。
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from '../scripts/lib/go-page.mjs';

let site;
before(async () => { site = await openSite({ port: 8165 }); });
after(async () => { await site?.close(); });

const prog = (body) => `package main\n\nimport "fmt"\n\nfunc main() {\n${body}\n\tend := 0\n\tfmt.Println(end)\n}\n`;
/** 最後の文（fmt.Println(end)）の時点のメモリのビュー */
const memoryAtEnd = (body) => site.open({ code: prog(body), end: true, humanBack: 1, tab: 'memory' });
/** main の変数の行 */
const row = (page, name) => page.locator(`.mv-var-row[data-var$="|${name}"]`);
/** 変数のスライスの ptr のマス */
const ptr = (page, name) => row(page, name).locator('.mv-slice-ptr');
/** 範囲の帯（実線・点線）と名前 */
const bands = (page, name) => page.locator(`svg.mv-arrows line.mv-slice-band[data-slice="${name}"]`);

test('ADR-006 例 1（画面）：s := arr[1:3] は len 2・cap 4・ptr の 3 マス。ptr はフレームの中の arr の 1 番のマスへ。s の箱はない', async () => {
  const page = await memoryAtEnd('\tarr := [5]int{1, 2, 3, 4, 5}\n\ts := arr[1:3]\n\tfmt.Println(s)');
  const arrBox = row(page, 'arr').locator('.mv-inline-box');
  const id = await arrBox.getAttribute('data-heap-id');
  assert.equal(await ptr(page, 's').getAttribute('data-ref-cell'), `${id}|1`);
  assert.equal(await row(page, 's').locator('[data-slice-len]').getAttribute('data-slice-len'), '2');
  assert.equal(await row(page, 's').locator('[data-slice-cap]').getAttribute('data-slice-cap'), '4');
  assert.deepEqual(await row(page, 's').locator('.mv-slice-header > .mv-heap-cell').evaluateAll(els => els.map(e => e.querySelector('.mv-cell-key, .mv-ref-indicator').textContent)), ['len', 'cap', 'ptr']);
  assert.equal(await page.locator('.mv-heap-content .mv-heap-obj').count(), 0);   // 要素の写しの箱を作らない
  // 帯：始まりの印・実線（len）・点線（cap の残り）と、右端に名前
  assert.equal(await bands(page, 's').count(), 3);
  assert.equal(await page.locator('svg.mv-arrows line.mv-slice-band--cap[data-slice="s"]').count(), 1);
  assert.equal(await page.locator('svg.mv-arrows text.mv-slice-label[data-slice="s"]').textContent(), 's');
  // 帯は arr の 1 番のマスの左端から、4 番のマスの右端まで
  const x = await page.evaluate((boxId) => {
    const box = document.querySelector(`.mv-inline-box[data-heap-id="${boxId}"]`);
    const cell = (k) => [...box.children].find(c => c.dataset.cellKey === k).getBoundingClientRect();
    const svg = document.querySelector('svg.mv-arrows').getBoundingClientRect();
    const lines = [...document.querySelectorAll('line.mv-slice-band[data-slice="s"]')].map(l => [Number(l.getAttribute('x1')), Number(l.getAttribute('x2'))]);
    return { lines, c1: cell('1').left - svg.left, c4: cell('4').right - svg.left, c2: cell('2').right - svg.left };
  }, id);
  const near = (a, b) => Math.abs(a - b) < 1;
  assert.ok(x.lines.some(([a, b]) => near(a, x.c1) && near(b, x.c2)), `実線が 1〜2 番にない：${JSON.stringify(x)}`);
  assert.ok(x.lines.some(([a, b]) => near(a, x.c2) && near(b, x.c4)), `点線が 3〜4 番にない：${JSON.stringify(x)}`);
  assert.ok(await page.locator('svg.mv-arrows path.mv-arrow').count() >= 1, '矢印が描かれていない');
  assert.deepEqual(page.errors, []);
});

test('ADR-006 例 4・5（画面）：make の配列はヒープの側の（元の配列）。t と u の ptr は同じマスを指し、帯が 2 本', async () => {
  const page = await memoryAtEnd('\tt := make([]int, 2, 4)\n\tu := t[:1]\n\tu = append(u, 99)\n\tfmt.Println(t, u)');
  const heap = page.locator('.mv-heap-content .mv-heap-obj');
  assert.equal(await heap.count(), 1);
  assert.match(await heap.locator('.mv-heap-title').textContent(), /\[4\]int（元の配列）$/);
  const id = await heap.getAttribute('data-heap-id');
  assert.equal(await ptr(page, 't').getAttribute('data-ref-cell'), `${id}|0`);
  assert.equal(await ptr(page, 'u').getAttribute('data-ref-cell'), `${id}|0`);
  assert.equal(await heap.locator('[data-cell-key="1"] .mv-cell-val').textContent(), '99');
  assert.equal(await page.locator('svg.mv-arrows text.mv-slice-label').count(), 2);
  const ys = await page.locator('svg.mv-arrows text.mv-slice-label').evaluateAll(els => els.map(e => Number(e.getAttribute('y'))));
  assert.notEqual(ys[0], ys[1], '帯が重なっている');
  assert.deepEqual(page.errors, []);
});

test('ADR-006（画面）：cap が 0 のスライスは、箱の見出しを指し、帯を描かない', async () => {
  const page = await memoryAtEnd('\tt := []int{}\n\tfmt.Println(t)');
  const id = await page.locator('.mv-heap-content .mv-heap-obj').getAttribute('data-heap-id');
  assert.equal(await ptr(page, 't').getAttribute('data-ref-heap'), id);
  assert.equal(await bands(page, 't').count(), 0);
  assert.deepEqual(page.errors, []);
});

test('ADR-006 例 6（画面）：[][]int の行は、元の配列のマスに len・cap を書き、行の配列のマスへ矢印。行の帯は描かない', async () => {
  const page = await memoryAtEnd('\tgrid := [][]int{{1, 2}, {3}}\n\tfmt.Println(grid)');
  const outerId = (await ptr(page, 'grid').getAttribute('data-ref-cell')).split('|')[0];
  const outer = page.locator(`.mv-heap-obj[data-heap-id="${outerId}"]`);
  const cells = outer.locator('.mv-heap-cells > .mv-heap-cell');
  assert.deepEqual(await cells.locator('.mv-ref-indicator').allTextContents(), ['len 2 cap 2', 'len 1 cap 1']);
  const target = await cells.nth(1).getAttribute('data-ref-cell');
  assert.match(target, /^\d+\|0$/);
  assert.equal(await page.locator(`.mv-heap-obj[data-heap-id="${target.split('|')[0]}"] [data-cell-key="0"] .mv-cell-val`).textContent(), '3');
  assert.equal(await page.locator('svg.mv-arrows text.mv-slice-label').count(), 1);   // grid の帯だけ
  assert.deepEqual(page.errors, []);
});

test('ADR-006（画面）：構造体のフィールドのスライスも、len・cap を書いて元の配列へ矢印', async () => {
  const code = 'package main\n\nimport "fmt"\n\ntype Bag struct {\n\tItems []int\n}\n\nfunc main() {\n\tb := Bag{Items: []int{7, 8}}\n\tend := 0\n\tfmt.Println(b, end)\n}\n';
  const page = await site.open({ code, end: true, humanBack: 1, tab: 'memory' });
  const cell = row(page, 'b').locator('[data-cell-key="Items"]');
  assert.equal(await cell.locator('.mv-ref-indicator').textContent(), 'len 2 cap 2');
  assert.match(await cell.getAttribute('data-ref-cell'), /^\d+\|0$/);
  assert.deepEqual(page.errors, []);
});
