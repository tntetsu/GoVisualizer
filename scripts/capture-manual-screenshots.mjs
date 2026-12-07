/**
 * capture-manual-screenshots.mjs — マニュアル（manual/manual.html・manual.en.html）のスクリーンショットを撮り直す
 *
 * CppVisualizer の同じ名前のスクリプト（JavaVisualizer のものがもと）を写し、Go のサンプルで撮るようにしたもの（Phase 4）。
 * ビルド（scripts/build.mjs）してから web/ をその場でローカル配信し、日本語表示・英語表示それぞれの画面を撮影して
 * manual/ja・manual/en に保存する（画面やサンプルを変えたら実行し、画像を見直してコミットする）。ポートは 8163 から空いた所。
 *
 * 実行: node scripts/capture-manual-screenshots.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from './build.mjs';
import { serveFree } from './lib/serve-free.mjs';
import { waitForCode } from './lib/page-ready.mjs';

const ROOT    = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const WEB_DIR = path.join(ROOT, 'web');
const OUT_DIR = path.join(ROOT, 'manual');
let PORT      = 8163;   // ふさがっていたら次のポート（serveFree が決める。XR-010）

/** 撮影に使う、サンプルにないプログラム（web/samples/ に JSON として置き、?code= で開く） */
const EXTRA = {
  // 実行時エラー（panic）：スライスの範囲の外
  'manual-error': 'package main\n\nimport "fmt"\n\nfunc main() {\n\ta := []int{10, 20, 30}\n\tsum := 0\n\tfor i := 0; i <= 3; i++ {\n\t\tsum += a[i]\n\t}\n\tfmt.Println(sum)\n}\n',
};

/**
 * 撮影の場面。人のステップの数は、画面を見て決めたもの（サンプルを変えたら撮った画像を見直す）
 * - pointers：swap の中で、引数 a・b が main の x・y を指すところ（メモリのビュー）
 * - list：&Node{…} で作ったノードを Next でつないだところ（メモリ・オブジェクトのビュー）
 * - slices：s = append(s, 40) のあと、s と arr が同じ配列を共有しているところ（メモリのビュー。ADR-006）
 */
const SCENES = { pointers: ['37_pointers', 4], list: ['19_linked_list', 34], slices: ['30_slices', 6], goroutinesWait: ['42_channels', 12], goroutines: ['42_channels', 30],
  // イテレーター（ADR-010）：本体 main-range1 を実行中／終わりから戻って、iter.Pull の Count が next() でつながって動いている所
  rangeFunc: ['47_iterators', 9], pull: ['48_iter_pull', 0, 36] };

/**
 * @param {import('playwright').Browser} browser
 * @param {'ja'|'en'} lang
 */
async function captureLang(browser, lang) {
  const out = path.join(OUT_DIR, lang);
  fs.mkdirSync(out, { recursive: true });

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // 表示言語を固定する（新しい context なので、前回のタブ・幅などは残っていない）
  await context.addInitScript((l) => localStorage.setItem('jsv-lang', l), lang);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const home = `http://127.0.0.1:${PORT}/`;
  await page.goto(home, { waitUntil: 'networkidle' });

  const shot = (file) => page.screenshot({ path: path.join(out, file) });
  // コード表示エリアはペインの高さいっぱいで下が空白になるため、コードのある範囲だけに切り詰める
  const shotCode = async (file) => {
    const display = page.locator('#code-display');
    const box = await display.boundingBox();
    const codeHeight = await display.evaluate((el) => {
      const last = el.querySelector(':scope > *:last-child');
      return last ? last.getBoundingClientRect().bottom - el.getBoundingClientRect().top : el.clientHeight;
    });
    await page.screenshot({ path: path.join(out, file), clip: { ...box, height: Math.min(box.height, codeHeight + 16) } });
  };
  const shotView = async (viewId, file) => {
    await page.locator(`#view-tabs [data-view="${viewId}"]`).click();
    await page.waitForTimeout(600);
    await page.locator('.debug-pane').screenshot({ path: path.join(out, file) });
  };
  /** 編集モードでサンプルを選び、実行して humanStep を n 回進める */
  // back：最後まで進めてから「人」の単位で戻る回数（終わりの近くの場面）
  const runSample = async (key, humanSteps, back = 0) => {
    if (await page.locator('#btn-edit').isEnabled()) await page.locator('#btn-edit').click();
    await page.selectOption('#sample-select', key);
    await page.waitForTimeout(300);
    await page.locator('#btn-run').click();
    await page.locator('#btn-human-forward').waitFor({ state: 'visible' });
    for (let i = 0; i < humanSteps; i++) await page.locator('#btn-human-forward').click();
    if (back) {
      await page.locator('#btn-end').click();
      for (let i = 0; i < back; i++) await page.locator('#btn-human-back').click();
    }
    await page.waitForTimeout(400);
  };

  // ── 編集モード（起動直後の画面） ──
  await page.selectOption('#sample-select', '05_bubble_sort');
  await page.waitForTimeout(400);
  await shot('screen-edit.png');

  // ── 実行モード（バブルソート） ──
  await runSample('05_bubble_sort', 14);
  await page.locator('#btn-expr-forward').click();
  await page.waitForTimeout(400);
  await shot('screen-run.png');
  await page.locator('#step-controls-area').screenshot({ path: path.join(out, 'step-controls.png') });
  await shotCode('code-highlight-line.png');
  await shotView('trace', 'view-trace.png');
  await shotView('exectrace', 'view-exectrace.png');
  await shotView('colorbox', 'view-colorbox.png');
  await shotView('heatmap', 'view-heatmap.png');
  await shotView('controlflow', 'view-controlflow.png');

  // ── 再帰関数（フィボナッチ） ──
  await runSample('01_fibonacci', 9);
  await shotCode('code-highlight-call.png');
  await shotView('state', 'view-callstack.png');
  await shotView('calltree', 'view-calltree.png');
  await shotView('subst', 'view-subst.png');
  await shotView('exprtrace', 'view-exprtrace.png');
  await shotView('lifetime', 'view-lifetime.png');

  // ── ポインタ（swap の中で、a・b が main の x・y を指す） ──
  await runSample(...SCENES.pointers);
  await shotView('memory', 'view-memory.png');

  // ── スライス（s と arr が同じ配列を共有する） ──
  await runSample(...SCENES.slices);
  await shotView('memory', 'view-memory-slice.png');

  // ── 連結リスト（&Node{…} を Next でつないだところ） ──
  await runSample(...SCENES.list);
  await shotView('memory', 'view-memory-heap.png');
  await shotView('objgraph', 'view-objgraph.png');

  // ── ゴルーチンとチャネル（main と producer の流れ。ADR-008・ADR-009） ──
  // 生産者が送信で待っている所（流れのカードに waiting: chan send）
  await runSample(...SCENES.goroutinesWait);
  await shotView('state', 'view-callstack-flows.png');
  // メモリ：ゴルーチンごとのスタックの段（producer の段も残り、main の ch と producer の out が同じチャネルの箱を指す。台帳 XR-039）
  await shotView('memory', 'view-memory-chan.png');
  // 終わりの近く（送信から受信への矢印）
  await runSample(...SCENES.goroutines);
  await shotView('lifetime', 'view-lifetime-flows.png');

  // ── イテレーター（ADR-010）：range で回す関数の本体のフレーム、iter.Pull のつなぎ目 ──
  await runSample(...SCENES.rangeFunc);
  await shotView('state', 'view-callstack-range.png');
  await runSample(...SCENES.pull);
  await shotView('state', 'view-callstack-pull.png');

  // ── エラー表示（panic：スライスの範囲の外）：エディタに入力するとカッコが自動で補われるので、誤りのあるコードを読み込む ──
  await page.goto(`${home}?code=samples/manual-error.json`, { waitUntil: 'networkidle' });
  await waitForCode(page, `${home}?code=samples/manual-error.json`);   // XR-011。Cpp-HAR-025
  await page.locator('#btn-run').click();
  await page.locator('#error-msg:not([hidden])').waitFor();
  await page.locator('#editor-pane').screenshot({ path: path.join(out, 'error.png') });

  await context.close();
  if (errors.length) throw new Error(`ブラウザのエラー（${lang}）：\n  ${errors.join('\n  ')}`);
}

await build();
for (const [id, code] of Object.entries(EXTRA)) {
  fs.writeFileSync(path.join(WEB_DIR, `samples/${id}.json`), JSON.stringify({ title: id, code }));
}
const srv = await serveFree({ servedir: WEB_DIR, host: '127.0.0.1', port: PORT });
const ctx = srv.ctx;
PORT = srv.port;
const browser = await chromium.launch({ headless: true });
try {
  await captureLang(browser, 'ja');
  await captureLang(browser, 'en');
  console.log('✅ スクリーンショットを manual/ja・en に保存しました');
} finally {
  await browser.close();
  await ctx.dispose();
}
