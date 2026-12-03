/**
 * line-state.test.js — 変数の状態の変化の列を本物の Go（go build + Delve）と比べる（ADR-004）
 *
 * 本物の側（tests/tools/dlv-states.js）は、main.main から 1 行ずつ進め、止まるたびに、いまのフレームの引数とローカル変数の
 * 値を読み、前回から変わったものを「関数名:変数名=値」として順に記録する。GoDebugger 側（tests/tools/state-changes.js）は、
 * トレースのうち同じ時点に当たるイベントで同じように記録する。
 * 出力の比較（oracle.test.js）では見えない、途中の変数の値の誤りを見つけるためのテスト。
 *
 * 比べないもの：パニック・os.Exit で終わるプログラム（Delve の止まり方が違う）、入力を読むプログラム（.stdin があるもの）、
 * map の繰り返しの順序に頼るプログラム（名前に _nostate を付ける）
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { cpus } from 'node:os';
import { spawnSync } from 'node:child_process';
import { runGo } from '../src/engine/go-debugger.js';
import { stateChanges } from './tools/state-changes.js';
import { dlvChanges, sourceInfo } from './tools/dlv-states.js';
import { runGoReal, hasGo } from './tools/go-oracle.js';

const ROOT = new URL('..', import.meta.url).pathname;
const hasDlv = spawnSync('dlv', ['version'], { encoding: 'utf8' }).status === 0;

const files = ['samples/go', 'tests/cases']
  .flatMap(d => readdirSync(join(ROOT, d)).map(f => join(d, f)))
  .filter(f => f.endsWith('.go') && !existsSync(join(ROOT, f.replace(/\.go$/, '.stdin'))) && !/_nostate/.test(f))
  .filter(f => hasGo() && runGoReal(readFileSync(join(ROOT, f), 'utf8')).exitCode === 0)
  .sort();

const results = new Map();
if (hasGo() && hasDlv) {
  const queue = [...files];
  await Promise.all(Array.from({ length: Math.min(cpus().length, 6) }, async () => {
    while (queue.length) {
      const f = queue.shift();
      results.set(f, await dlvChanges(readFileSync(join(ROOT, f), 'utf8')));
    }
  }));
}

/** AST の中に map を range で回す所があるか（型の検査が rangeKind を書く） */
function rangesOverMap(node, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return false;
  seen.add(node);
  if (node.rangeKind === 'map') return true;
  return Object.values(node).some(v => rangesOverMap(v, seen));
}

// 本物の Go は map を回す順序を毎回ばらばらにする。名前に頼っていたら 04_maps.go が漏れ、CI でたまに落ちた（HAR-007）
test('map を range で回す例は、名前に _nostate を付けて状態の比較から外す', () => {
  assert.equal(rangesOverMap(runGo('package main\nfunc main() {\n\tm := map[int]int{1: 1}\n\tfor k := range m {\n\t\t_ = k\n\t}\n}\n').ast), true);
  assert.equal(rangesOverMap(runGo('package main\nfunc main() {\n\tfor k := range []int{1} {\n\t\t_ = k\n\t}\n}\n').ast), false);
  const bad = files.filter(f => rangesOverMap(runGo(readFileSync(join(ROOT, f), 'utf8'), { maxSteps: 2_000_000 }).ast));
  assert.deepEqual(bad, [], 'map を range で回している。名前に _nostate を付けるか、その部分を別の例に分ける');
});

/** AST の中に go 文があるか */
function usesGoroutines(node, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return false;
  seen.add(node);
  if (node.type === 'GoStatement') return true;
  return Object.values(node).some(v => usesGoroutines(v, seen));
}

// Delve の比べ方は、まだゴルーチンごとに分けていない（ADR-009 の 5。P7 の項目で分ける）。それまでは比較から外す
test('ゴルーチンを使う例は、名前に _nostate を付けて状態の比較から外す（流れごとに比べるまで）', () => {
  assert.equal(usesGoroutines(runGo('package main\nfunc f() {}\nfunc main() {\n\tgo f()\n}\n').ast), true);
  const bad = files.filter(f => usesGoroutines(runGo(readFileSync(join(ROOT, f), 'utf8'), { maxSteps: 2_000_000 }).ast));
  assert.deepEqual(bad, [], 'go 文を使っている。名前に _nostate を付ける');
});

for (const f of files) {
  test(`変数の状態の変化：${f}`, { skip: !hasDlv && 'dlv がない' }, () => {
    const expected = results.get(f);
    assert.equal(expected.error, null);
    const { trace } = runGo(readFileSync(join(ROOT, f), 'utf8'), { maxSteps: 2_000_000 });
    const mine = stateChanges(trace);
    // 列は数千行になる。食い違ったとき assert.deepEqual に丸ごと渡すと、差分の計算に何十分もかかる（わざと壊す確認で
    // 40 分以上止まった）。最初に食い違った所の前後だけを比べる
    let i = 0;
    while (i < mine.length && i < expected.changes.length && mine[i] === expected.changes[i]) i++;
    assert.deepEqual(mine.slice(Math.max(0, i - 2), i + 3), expected.changes.slice(Math.max(0, i - 2), i + 3), `${i} 番目で食い違った`);
    assert.equal(mine.length, expected.changes.length);
  });
}

// Delve は複数の行にまたがる range の見出し・変数の宣言の途中の行でも止まり、まだ代入していない変数のごみを読む（P2-029・HAR-013）。
// ごみが出るかは実行ごとに変わるので（6 回に 3 回ほど）、本物との比較では必ずは見つからない。読まない範囲を求める所を直接確かめる
test('比べ方：複数の行にまたがる range の見出し・変数の宣言は、途中の行でその変数を読まない範囲になる（HAR-013）', () => {
  const src = 'package main\n\nimport "fmt"\n\nfunc main() {\n\txs := []int{\n\t\t1,\n\t\t2,\n\t}\n\tvar ys = []string{\n\t\t"a",\n\t}\n\tz := 3\n\tfor _, c := range []int{\n\t\t4,\n\t} {\n\t\tfmt.Println(xs, ys, z, c)\n\t}\n}\n';
  const heads = sourceInfo(src).rangeHeads.map(h => `${h.from}-${h.to}:${[...h.names].join(',')}`).sort();
  assert.deepEqual(heads, ['10-12:ys', '14-16:_,c', '6-9:xs'].sort());
});

