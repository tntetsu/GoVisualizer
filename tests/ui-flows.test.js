/**
 * ui-flows.test.js — 実行の流れ（ゴルーチン）を画面で確かめる（ADR-008・ADR-009。Phase 7 の土台）
 *
 * 実際のサイト（web/）を Playwright で開き、コールスタックのビューに、動いている流れの見出しと、ほかの流れの畳んだカード
 * （状態・止まっている行・コールスタック）が出ること、「この流れだけ進む」で選んだ流れのイベントだけに止まることを確かめる。
 * 画面は JSVisualizer の作業ブランチ（台帳 XR-027）。Playwright の Chromium が要る。
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSite } from '../scripts/lib/go-page.mjs';

let site;
before(async () => { site = await openSite({ port: 8167 }); });
after(async () => { await site?.close(); });

const code = readFileSync(new URL('./cases/95_goroutines_gosched_anyorder.go', import.meta.url), 'utf8');
/** 動いている流れの見出しの「goroutine N」 */
const running = async (page) => ((await page.locator('.scv-flow-running').textContent()) ?? '').trim().split('·')[0].trim();

test('流れ（画面）：コールスタックに、動いている流れの見出しと、ほかのゴルーチンのカード（状態・止まっている行・呼び出し）', async () => {
  const page = await site.open({ code, human: 12, tab: 'state' });
  assert.equal(await running(page), 'goroutine 3');
  const cards = page.locator('.scv-flow');
  assert.equal(await cards.count(), 2);
  assert.match(await cards.nth(0).locator('.scv-frame-name').textContent(), /goroutine 1 · main/);
  const goschedLine = code.split('\n').findIndex(l => l.includes('runtime.Gosched()')) + 1;
  assert.equal((await cards.nth(0).locator('.scv-frame-badge').textContent()).trim(), `runnable · line ${goschedLine}`);
  assert.deepEqual(await cards.nth(0).locator('.scv-flow-frame').allTextContents(), ['say("main", 3)', 'main()']);
  assert.deepEqual(page.errors, []);
});

test('流れ（画面）：ゴルーチンのないプログラムでは、流れの見出しもカードも出ない', async () => {
  const page = await site.open({ code: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tx := 1\n\tfmt.Println(x)\n}\n', human: 2, tab: 'state' });
  assert.equal(await page.locator('.scv-flow-running, .scv-flow').count(), 0);
});

test('流れ（画面）：「この流れだけ進む」は選んだゴルーチンのイベントだけに止まり、その流れが先にもう動かなければふつうに進む', async () => {
  const page = await site.open({ code, human: 12, tab: 'state' });
  await page.check('.scv-follow-input');
  const seen = [];
  for (let i = 0; i < 16 && await page.locator('#btn-human-forward').isEnabled(); i++) {
    await page.click('#btn-human-forward');
    seen.push(await running(page));
  }
  // goroutine 3 は、最後の Gosched の後に main が終わるので、もう動かない。そこから先はふつうに進む
  const firstOther = seen.findIndex(g => g !== 'goroutine 3');
  assert.ok(firstOther > 5, `goroutine 3 だけが続く：${seen.join(', ')}`);
  for (let i = 0; i < 4; i++) {
    await page.click('#btn-human-back');
    assert.equal(await running(page), 'goroutine 3');
  }
  await page.uncheck('.scv-follow-input');
  const off = [];
  for (let i = 0; i < 8; i++) { await page.click('#btn-human-forward'); off.push(await running(page)); }
  assert.ok(new Set(off).size > 1, `切り替えを外すと、ほかの流れにも止まる：${off.join(', ')}`);
  assert.deepEqual(page.errors, []);
});

test('流れ（画面）：データ競合の候補は、変数に ⚠ を付け、見つかったイベントでどの行とどの行がぶつかったかを出す（ADR-009 の 3）', async () => {
  const race = readFileSync(new URL('./cases/125_race_counter.go', import.meta.url), 'utf8');
  // 競合が見つかるイベントまで式の単位で進める（エンジンのトレースの位置）
  const { runGo } = await import('../src/engine/go-debugger.js');
  const at = runGo(race).trace.findIndex(e => e.races);
  const page = await site.open({ code: race, expr: at, tab: 'state', lang: 'en' });
  assert.match(await page.locator('.scv-race').textContent(), /Data race candidate: count — read line 16 \(goroutine 2\) ↔ previous write line 16 \(goroutine 3\)/);
  assert.equal(await page.locator('.var-row--race .race-mark').count(), 1);
  assert.deepEqual(page.errors, []);
});

test('流れ（画面）：終わった時点で残っているゴルーチンに、リークの印', async () => {
  const page = await site.open({ code, end: true, tab: 'state', lang: 'en' });
  const leaks = page.locator('.scv-flow--leak');
  assert.ok(await leaks.count() >= 1);
  assert.match(await leaks.first().locator('.scv-frame-badge').textContent(), /leaked \(left when main ended\)/);
  assert.deepEqual(page.errors, []);
});

test('流れ（画面）：メモリのビューでチャネルは箱（バッファのマス・待っているゴルーチン）。変数から矢印で指す（ADR-009 の 4）', async () => {
  const src = 'package main\n\nimport "fmt"\n\nfunc main() {\n\tbuf := make(chan string, 3)\n\tbuf <- "a"\n\tbuf <- "b"\n\tdone := make(chan bool)\n\tgo func() {\n\t\tv := <-buf\n\t\tfmt.Println(v)\n\t\tdone <- true\n\t}()\n\t<-done\n}\n';
  const { runGo } = await import('../src/engine/go-debugger.js');
  // ゴルーチン 2 が buf から受け取った後（main は done で待っている）
  const at = runGo(src).trace.findIndex(e => e.flow === 2 && e.nodeType === 'VariableDeclaration' && e.phase === 'exit');
  const page = await site.open({ code: src, expr: at + 1, tab: 'memory' });
  const titles = await page.locator('.mv-heap-obj .mv-heap-title').allTextContents();
  assert.ok(titles.some(t => /chan string \(len 1, cap 3\)/.test(t)), titles.join(' | '));
  const box = page.locator('.mv-heap-obj', { hasText: 'chan bool' });
  assert.match(await box.locator('[data-cell-key="recv"]').textContent(), /goroutine 1/);
  const bufBox = page.locator('.mv-heap-obj', { hasText: 'chan string' });
  assert.equal(await bufBox.locator('[data-cell-key]').count(), 3);   // バッファの 3 マス
  assert.deepEqual(page.errors, []);
});

test('流れ（画面）：ヒートマップの線は同じ流れの中だけをつなぎ、流れごとの色。動いていない流れの線は薄い（ADR-008 の 4）', async () => {
  const page = await site.open({ code, human: 40, tab: 'heatmap' });
  await page.waitForTimeout(300);
  const flows = await page.locator('svg line.hm-vline[data-flow]').evaluateAll(ls => ls.map(l => [l.dataset.flow, l.classList.contains('hm-vline--other')]));
  assert.ok(new Set(flows.map(f => f[0])).size >= 2, '2 つ以上の流れの線');
  // 薄いのは、いま動いている流れ以外の線だけ
  const current = (await page.locator('.hm-dot--current').getAttribute('data-flow'));
  assert.ok(flows.every(([f, other]) => other === (f !== current)), JSON.stringify({ current, flows: flows.slice(0, 6) }));
  assert.deepEqual(page.errors, []);
});

test('流れ（画面）：実行トレースはコードの列を流れのレーンに分け、流れが変わる所に見出しの行。競合の候補の列は左で ⚠（ADR-008 の 4）', async () => {
  const race = readFileSync(new URL('./cases/125_race_counter.go', import.meta.url), 'utf8');
  const page = await site.open({ code: race, end: true, tab: 'exectrace', lang: 'en' });
  assert.deepEqual(await page.locator('th.et-col-lane').allTextContents(), ['goroutine 1', 'goroutine 2', 'goroutine 3']);
  const switches = await page.locator('tr.et-flow-switch').allTextContents();
  assert.deepEqual(switches.map(s => s.trim()), ['→ goroutine 1 · main', '→ goroutine 3 · main.func1', '→ goroutine 2 · main.func1', '→ goroutine 1 · main']);
  assert.equal((await page.locator('th.et-col-var').first().textContent()).trim(), '⚠ count');
  // count++ は、そのゴルーチンのレーンに出る（goroutine 3 のレーンは 3 列目）
  const row = page.locator('tr.et-row', { hasText: 'count++' }).first();
  assert.equal((await row.locator('td.et-col-lane').nth(2).textContent()).trim(), 'count++');
  assert.deepEqual(page.errors, []);
});

test('流れ（画面）：ライフタイムは流れごとのレーン。動いていない流れの帯は薄く、関数の名前だけ（ADR-008 の 4）', async () => {
  const page = await site.open({ sample: '42_channels', human: 30, tab: 'lifetime' });
  const labels = await page.locator('.lf-depth-label').allTextContents();
  assert.ok(labels.includes('goroutine 1') && labels.includes('goroutine 2'), labels.join(' | '));
  assert.ok(await page.locator('rect.lf-bar--inactive').count() >= 1);
  assert.ok(await page.locator('rect.lf-bar:not(.lf-bar--inactive)').count() >= 2);
  assert.deepEqual(page.errors, []);
});
