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

test('流れ（画面）：ヒートマップの線は同じ流れの中だけをつなぎ、流れごとの色。実行した区間は濃く、まだの区間は薄い（ADR-008 の 4 の追記）', async () => {
  const page = await site.open({ code, human: 40, tab: 'heatmap' });
  await page.waitForTimeout(300);
  const lines = await page.locator('svg line.hm-vline[data-flow]').evaluateAll(ls => ls.map(l => [l.dataset.flow, Number(l.dataset.hi), l.classList.contains('hm-vline--past'), [...l.classList].some(c => /^hm-vline--flow\d$/.test(c))]));
  assert.ok(new Set(lines.map(f => f[0])).size >= 2, '2 つ以上の流れの線');
  assert.ok(lines.every(l => l[3]), '流れごとの色のクラスがない線がある');
  // 濃いのは、行き先のドットが今の位置まで（実行した区間）の線だけ。どちらもある時点
  const current = Number(await page.locator('.hm-dot--current').getAttribute('data-hi'));
  assert.ok(lines.every(([, hi, past]) => past === (hi <= current)), JSON.stringify({ current, lines: lines.slice(0, 6) }));
  assert.ok(lines.some(l => l[2]) && lines.some(l => !l[2]), '実行した区間とまだの区間の両方がある時点');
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

test('流れ（画面）：呼び出しツリーに、go f() とジェネレーターの呼び出しを点線の枝で描く。終わらなかったゴルーチンは実行中のまま（ADR-008 の 4・XR-027）', async () => {
  const g = await site.open({ sample: '41_goroutines', end: true, tab: 'calltree' });
  const names = await g.locator('.ct-node .ct-name').allTextContents();
  assert.deepEqual(names.filter(n => n === 'worker').length, 3, names.join(' | '));
  assert.equal(await g.locator('line.ct-edge--spawn').count(), 3);
  assert.deepEqual(g.errors, []);
  const leak = await site.open({ sample: '46_goroutine_leak', end: true, tab: 'calltree' });
  assert.equal(await leak.locator('.ct-node--active', { hasText: 'worker' }).count(), 2);   // main が終わっても止まったまま
  assert.deepEqual(leak.errors, []);
  const pull = await site.open({ sample: '48_iter_pull', end: true, tab: 'calltree' });
  // Count.func1 は 4 回再開しても 1 つの呼び出し
  assert.equal((await pull.locator('.ct-node .ct-name').allTextContents()).filter(n => n === 'Count.func1').length, 1);
  assert.deepEqual(pull.errors, []);
});

test('流れ（画面）：メモリのビューで、iter.Pull のコルーチンは自分のスタックの段（止まっている行・今の変数）。next・stop から段の見出しへ矢印。動いている間は main の段が next() で待つ（ADR-010 の 2・XR-027・XR-039）', async () => {
  const src = readFileSync(new URL('../samples/go/48_iter_pull.go', import.meta.url), 'utf8');
  const { runGo } = await import('../src/engine/go-debugger.js');
  const trace = runGo(src).trace;
  // 2 回目の next() から戻った後（Count.func1 は n == 11 で止まっている）
  const coro = trace.at(-1).flows.find(f => f.name === 'iter.Pull: Count.func1');
  const at = trace.findIndex(e => e.flow === 1 && e.flowFrames?.[coro.id]?.[0]?.n === 11);
  const page = await site.open({ code: src, expr: at, tab: 'memory', lang: 'ja' });
  assert.equal(await page.locator('.mv-heap-obj--coro').count(), 0);    // HEAP の箱は描かない
  const sec = page.locator(`.mv-flow[data-flow="${coro.id}"]`);
  assert.equal(await sec.count(), 1);
  assert.match(await sec.locator('.mv-flow-head').textContent(), /goroutine \d+ · iter\.Pull: Count\.func1.*19 行目の yield で止まっている/);
  assert.match(await sec.locator('.mv-var-row[data-var$="|n"]').textContent(), /11/);
  const id = await sec.locator('.mv-flow-head').getAttribute('data-heap-id');
  for (const v of ['next', 'stop']) assert.equal(await page.locator(`.mv-flow--running .mv-var-row[data-var$="|${v}"]`).getAttribute('data-ref-heap'), id);
  assert.ok(await page.locator('svg.mv-arrows path.mv-arrow').count() >= 2);
  assert.deepEqual(page.errors, []);
  // 動いている間：コルーチンの段が動いている段で、main の段は next() で待っている（main のフレームは main の段に）
  const run = trace.findIndex(e => e.flow === coro.id);
  const p2 = await site.open({ code: src, expr: run, tab: 'memory', lang: 'ja' });
  assert.equal(await p2.locator(`.mv-flow--running`).getAttribute('data-flow'), String(coro.id));
  assert.match(await p2.locator('.mv-flow[data-flow="1"] .mv-flow-state').textContent(), /next\(\) で待っている/);
  assert.equal(await p2.locator('.mv-flow[data-flow="1"] .mv-frame-name').first().textContent(), 'main()');
  assert.deepEqual(p2.errors, []);
});

test('流れ（画面）：メモリのビューの STACK は、ゴルーチンごとの段。止まっているゴルーチンのスタックと今の変数もその場に描き、同じチャネルは同じ箱、ポインタは main の変数へ（XR-039）', async () => {
  // producer（goroutine 2）がチャネルの送信で待ち、main が動いている時点
  const page = await site.open({ sample: '42_channels', human: 12, tab: 'memory', lang: 'ja' });
  assert.equal(await page.locator('.mv-flow').count(), 2);
  assert.equal(await page.locator('.mv-flow--running').getAttribute('data-flow'), '1');
  const prod = page.locator('.mv-flow[data-flow="2"]');
  assert.match(await prod.locator('.mv-flow-state').textContent(), /14 行目で待っている（chan send）/);
  assert.match(await prod.locator('.mv-var-row[data-var$="|n"]').textContent(), /3/);
  // producer の out と main の ch は、同じチャネルの箱を指す
  const out = await prod.locator('.mv-var-row[data-ref-heap]').getAttribute('data-ref-heap');
  const ch = await page.locator('.mv-flow[data-flow="1"] .mv-var-row[data-ref-heap]').getAttribute('data-ref-heap');
  assert.ok(out && out === ch, `${out} ${ch}`);
  assert.equal(await page.locator('.mv-heap-obj').count(), 1);
  assert.deepEqual(page.errors, []);
  // 41：main が wg.Wait() で待ち、worker が動いている。worker の wg（ポインタ）は、main の段の wg（同じ値）を指す
  const src = readFileSync(new URL('../samples/go/41_goroutines.go', import.meta.url), 'utf8');
  const { runGo } = await import('../src/engine/go-debugger.js');
  const trace = runGo(src).trace;
  const at = trace.findIndex(e => e.flow !== 1 && e.flowFrames?.[1] && e.frameEnvs[0]?.wg);
  const p2 = await site.open({ code: src, expr: at, tab: 'memory', lang: 'ja' });
  assert.match(await p2.locator('.mv-flow[data-flow="1"] .mv-flow-state').textContent(), /37 行目で待っている（sync\.WaitGroup\.Wait）/);
  const target = await p2.locator('.mv-flow[data-flow="1"] .mv-var-row[data-var$="|wg"] [data-heap-id]').getAttribute('data-heap-id');
  assert.equal(await p2.locator('.mv-flow--running .mv-var-row[data-var$="|wg"]').getAttribute('data-ref-heap'), target);
  assert.deepEqual(p2.errors, []);
  // 46：終わった時に止まったままの worker の段に「リーク」。動いている main には付けない
  const p3 = await site.open({ sample: '46_goroutine_leak', end: true, tab: 'memory', lang: 'ja' });
  assert.equal(await p3.locator('.mv-flow--leak').count(), 2);
  assert.equal(await p3.locator('.mv-flow--running.mv-flow--leak').count(), 0);
  assert.deepEqual(p3.errors, []);
});

test('流れ（画面）：ライフタイムに、チャネルの送信から受信への矢印（流れが違うときだけ）。まだ受け取っていないものは薄い（ADR-008 の 4・XR-027）', async () => {
  const page = await site.open({ sample: '42_channels', human: 10, tab: 'lifetime' });
  const arrows = page.locator('svg.lf-svg path.lf-comm');
  // producer（goroutine 2）から main（goroutine 1）へ 3 本。main の中のバッファのあるチャネル（送り手も受け手も main）は描かない
  assert.equal(await arrows.count(), 3);
  const future = await arrows.evaluateAll(ls => ls.map(l => l.classList.contains('lf-comm--future')));
  assert.ok(future.includes(true) && future.includes(false), JSON.stringify(future));   // 途中の時点：受け取った矢印と、まだのもの
  const pts = await arrows.evaluateAll(ls => ls.map(l => l.getAttribute('d').match(/-?[\d.]+/g).map(Number)));
  // 送った側（goroutine 2 のレーン）は上、受けた側（goroutine 1）は下
  assert.ok(pts.every(p => p[1] < p[p.length - 1]), JSON.stringify(pts));
  assert.deepEqual(page.errors, []);
});
