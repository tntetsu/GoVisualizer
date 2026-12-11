/**
 * line-state.test.js — 変数の状態の変化の列を本物の Go（go build + Delve）と比べる（ADR-004）
 *
 * 本物の側（tests/tools/dlv-states.js）は、main.main から 1 行ずつ進め、止まるたびに、いまのフレームの引数とローカル変数の
 * 値を読み、前回から変わったものを「関数名:変数名=値」として順に記録する。GoDebugger 側（tests/tools/state-changes.js）は、
 * トレースのうち同じ時点に当たるイベントで同じように記録する。
 * 出力の比較（oracle.test.js）では見えない、途中の変数の値の誤りを見つけるためのテスト。
 *
 * ゴルーチンを使うプログラムは、流れ（ゴルーチン）ごとに列を分けて比べる（P7-006。dlv-states.js の joinFlows）。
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
import { dlvChanges, sourceInfo, joinFlows, maskShared } from './tools/dlv-states.js';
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

// ゴルーチンを使う例も、流れごとに分けて比べる（P7-006。前は _nostate で外していた）。外したままにならないように、比べる例に入っていることを確かめる
test('ゴルーチンを使う例も状態の比較に入る（流れごとに比べる）', { skip: !hasGo() && 'go がない' }, () => {
  assert.equal(usesGoroutines(runGo('package main\nfunc f() {}\nfunc main() {\n\tgo f()\n}\n').ast), true);
  const withGo = files.filter(f => usesGoroutines(runGo(readFileSync(join(ROOT, f), 'utf8'), { maxSteps: 2_000_000 }).ast));
  assert.ok(withGo.includes('tests/cases/99_channel_producer_consumer.go'), '生産者と消費者の例が比べる例に入っていない');
  assert.ok(withGo.length >= 10, `go 文を使う例が ${withGo.length} 本しか比べられていない`);
});

test('比べ方：流れごとの列は、main の列に続けて、ほかの流れの列を作られた順に g2| から付けて並べる', () => {
  const src = 'package main\n\nfunc worker(id int, ch chan int) {\n\tx := id * 10\n\tch <- x\n}\n\nfunc main() {\n\tch := make(chan int, 1)\n\tgo worker(1, ch)\n\tgo worker(2, ch)\n\ta := <-ch\n\tb := <-ch\n\t_ = a + b\n}\n';
  const { trace } = runGo(src);
  assert.deepEqual(stateChanges(trace, true), [
    'main:ch=chan ?/1', 'main:a=20', 'main:b=10',   // 後から作った worker(2) が先に動く（本物の runnext）
    'g2|worker:ch=chan ?/1', 'g2|worker:id=1', 'g2|worker:x=10',
    'g3|worker:ch=chan ?/1', 'g3|worker:id=2', 'g3|worker:x=20',
  ]);
  // 変化を記録しなかった流れは数えない（両側で同じ番号になるように）
  assert.deepEqual(joinFlows([['main:a=1'], [], ['f:x=2']]), ['main:a=1', 'g2|f:x=2']);
  // go 文を使うプログラムでは、ゴルーチンの間で共有するチャネル・sync の状態を伏せる
  assert.equal(maskShared('main:c=chan 2/3 m={state=1, sema=0}', true), 'main:c=chan ?/3 m={state=?, sema=?}');
  assert.equal(maskShared('main:c=chan 2/3', false), 'main:c=chan 2/3');
  assert.equal(sourceInfo(src).goroutines, true);
});

for (const f of files) {
  test(`変数の状態の変化：${f}`, { skip: !hasDlv && 'dlv がない' }, () => {
    const expected = results.get(f);
    assert.equal(expected.error, null);
    // Delve で見る本物は最適化を切って作る（-gcflags='all=-N -l'）。そのときの本物はスライスの元の配列をスタックに置かないので、
    // エンジンも最適化なしで動かす（ADR-011 の論点 4。出力の比較 oracle.test.js は最適化ありの go run と比べる）
    const { trace, ast } = runGo(readFileSync(join(ROOT, f), 'utf8'), { maxSteps: 2_000_000, optimize: false });
    const mine = stateChanges(trace, usesGoroutines(ast));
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


// range で回す関数の本体は、本物では関数 main.main-range1 になる（ADR-010）。Delve の停止の名前をエンジンのフレームの名前に
// 対応させるため、本体の行（for の行）を関数の表に入れる。総称関数の中の range は、写し（Filter[int]）の検査で初めて関数を回すと
// 分かるので、写しもたどり、型引数を外した名前（Filter.func1-range1）にする（P8-007）
test('比べ方：range で回す関数の本体（総称関数の中も）は、for の行を宣言の行とする関数になる（P8-007）', () => {
  const src = 'package main\n\nimport "iter"\n\nfunc Filter[V any](seq iter.Seq[V]) iter.Seq[V] {\n\treturn func(yield func(V) bool) {\n\t\tfor v := range seq {\n\t\t\tif !yield(v) {\n\t\t\t\treturn\n\t\t\t}\n\t\t}\n\t}\n}\n\nfunc one(yield func(int) bool) { yield(1) }\n\nfunc main() {\n\tfor x := range Filter[int](one) {\n\t\tfor y := range one {\n\t\t\t_ = x + y\n\t\t}\n\t}\n}\n';
  const fl = sourceInfo(src).funcLines;
  assert.deepEqual(['Filter.func1-range1', 'main-range1', 'main-range1-range1'].map(n => fl.get(n)?.line), [7, 18, 19]);
});
