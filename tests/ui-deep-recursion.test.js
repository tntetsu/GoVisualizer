/**
 * ui-deep-recursion.test.js — 呼び出しの深さの上限まで再帰しても、画面が動く（CppVisualizer の HAR-033 を写した。台帳 XR-021）
 *
 * CppVisualizer で上限を 3,000 段にして公開したところ、止まらない再帰のあとに画面（JSVisualizer の trace-builder.js の呼び出しツリー）が
 * 深さだけ再帰して JS のスタックを使い切り、ステップ実行の画面に移れなかった（2026-12-02）。エンジンのテストでは見つからない。
 * 上限（MAX_CALL_DEPTH）の深さで止まるプログラムを、ブラウザで最後まで進め、全タブを開いてエラーがないことを確かめる。
 * 上限を上げるときは、このテストが通ることを確かめる。ポートは 8167（ほかの画面のテストと並んで動く）。
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { openSite } from '../scripts/lib/go-page.mjs';
import { MAX_CALL_DEPTH } from '../src/engine/interpreter.js';

const TABS = ['state', 'trace', 'exectrace', 'subst', 'exprtrace', 'colorbox', 'heatmap', 'calltree', 'lifetime', 'controlflow', 'memory', 'objgraph'];

// 動いていないプロセスが残した一時的な JSON（pid は Linux の上限より大きい数）。ビルドが消すことを下のテストで確かめる
const SAMPLES = new URL('../web/samples/', import.meta.url).pathname;
const STALE = `${SAMPLES}_ui-2000000000-0.json`;
// 動いているプロセス（このテスト自身）の分は、並んで流れているテストのものなので、ビルドが残す
const LIVE = `${SAMPLES}_ui-${process.pid}-999.json`;

let site;
before(async () => {
  mkdirSync(SAMPLES, { recursive: true });
  writeFileSync(STALE, '{}');
  writeFileSync(LIVE, '{}');
  site = await openSite({ port: 8167 });
});
after(async () => { await site?.close(); rmSync(LIVE, { force: true }); });

test(`HAR-033（Cpp）：止まらない再帰が上限（${MAX_CALL_DEPTH} 段）で止まったあとも、画面が最後まで進み、全タブでエラーが出ない`, async () => {
  const code = 'package main\n\nimport "fmt"\n\nfunc f(n int) int {\n\treturn f(n + 1)\n}\n\nfunc main() {\n\tfmt.Println(f(0))\n}\n';
  const page = await site.open({ code, end: true, lang: 'ja' });
  const text = await page.evaluate(() => document.body.innerText);
  assert.match(text, /関数の呼び出しが深くなりすぎました/);
  const steps = text.match(/(\d+) \/ (\d+)/);
  assert.ok(steps && Number(steps[2]) > MAX_CALL_DEPTH, `ステップ実行の画面に移っていない（${steps?.[0]}）`);
  assert.equal(steps[1], steps[2], '最後まで進んでいない');
  for (const tab of TABS) {
    const el = page.locator(`#view-tabs [data-view="${tab}"]`);
    if (!(await el.isEnabled())) continue;
    await el.click();
    await page.waitForTimeout(200);
  }
  assert.deepEqual(page.errors, []);
});

test('書いたプログラムの一時的な JSON（web/samples/_ui-*.json）を残さない：閉じたら消える。動いていないプロセスの分はビルドが消す（台帳 XR-077）', async () => {
  assert.ok(existsSync(LIVE), 'ビルドが、動いているプロセスの一時的な JSON まで消した');
  rmSync(LIVE);
  const mine = () => readdirSync(SAMPLES).filter(f => f.startsWith(`_ui-${process.pid}-`));
  assert.ok(mine().length > 0, '前のテストが置いた一時的な JSON がない（このテストが何も確かめていない）');
  await site.close();
  site = null;
  assert.deepEqual(mine(), []);
  assert.equal(existsSync(STALE), false, 'ビルドが、動いていないプロセスの一時的な JSON を消していない');
});
