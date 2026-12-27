/**
 * value-model.test.js — 言語プロファイル（src/lang/go.js）の値の見せ方と、プロファイルの形
 *
 * 画面が使う ValueModel の関数（kind・literal・entries・label・brackets・pointer・inFrame など）を、実際のプログラムの
 * トレースの値で確かめる。見せ方は Phase 0 では仮（docs/phase0-report.md 3.3 節）なので、形が壊れていないことを中心に見る。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GoDebugger } from '../src/engine/go-debugger.js';
import { goValueModel as vm, createGoProfile, localizeGoError } from '../src/lang/go.js';

const SRC = `package main

import (
	"errors"
	"fmt"
)

type Point struct{ X, Y int }

func pair() (int, error) { return 1, nil }

func main() {
	n := 42
	big := 1 << 60
	f := 2.5
	s := "あい"
	ok := true
	arr := [2]Point{{1, 2}, {3, 4}}
	sl := []int{1, 2, 3}
	m := map[string]int{"b": 2, "a": 1}
	p := &n
	q := &arr[1]
	h := &Point{5, 6}
	var any interface{} = Point{7, 8}
	err := errors.New("x")
	var nilp *Point
	fn := pair
	cell := new(int)
	r, e := pair()
	fmt.Println(n, big, f, s, ok, arr, sl, m, p, q, h, any, err, nilp, fn, cell, r, e)
}
`;

/** main の最後の時点の変数 */
function lastVars() {
  const dbg = new GoDebugger(SRC);
  return dbg.trace.filter(ev => ev.callStack.length === 1 && ev.frameEnvs.at(-1)?.e !== undefined).at(-1).frameEnvs.at(-1);
}

test('値の種類と書き方（数・文字列・bool・nil・ポインタ・関数・エラー）', () => {
  const v = lastVars();
  const cases = {
    n: ['number', '42'], big: ['number', '1152921504606846976'], f: ['number', '2.5'], s: ['string', '"あい"'], ok: ['bool', 'true'],
    p: ['string', '&n'], q: ['string', '&Point{…}'], nilp: ['none', 'nil'], fn: ['function', 'pair'], err: ['string', 'error("x")'], e: ['none', 'nil'],
  };
  for (const [name, [kind, lit]] of Object.entries(cases)) {
    assert.equal(vm.kind(v[name]), kind, name);
    assert.equal(vm.literal(v[name]), lit, name);
  }
  assert.equal(vm.numberValue(v.n), 42);
  assert.equal(vm.literal(undefined), '');
  assert.equal(vm.kind(undefined), 'undefined');
  assert.equal(vm.literal(1e21 + 0.5), '1e+21');
  assert.equal(vm.literal(0.1), '0.1');
  assert.equal(vm.literal({ __type__: 'GoTuple', values: [1, null] }), '(1, nil)');
});

test('*strconv.NumError は、errors.New の値と同じく error("文面") と見せる', () => {
  const dbg = new GoDebugger(`package main

import (
	"fmt"
	"strconv"
)

func main() {
	_, err := strconv.Atoi("1x")
	ne := err.(*strconv.NumError)
	fmt.Println(err, ne)
}
`);
  const v = dbg.trace.filter(ev => ev.frameEnvs.at(-1)?.ne !== undefined).at(-1).frameEnvs.at(-1);
  assert.equal(vm.kind(v.err), 'string');
  assert.equal(vm.literal(v.err), 'error("strconv.Atoi: parsing \\"1x\\": invalid syntax")');
  assert.equal(vm.literal(v.ne), vm.literal(v.err));
});

test('配列・スライス・map・構造体の要素・見出し・かっこ', () => {
  const v = lastVars();
  assert.equal(vm.kind(v.arr), 'sequence');
  assert.deepEqual(vm.entries(v.sl).map(([k, x]) => [k, vm.literal(x)]), [[0, '1'], [1, '2'], [2, '3']]);
  assert.equal(vm.length(v.sl), 3);
  assert.equal(vm.label(v.sl), '[]int (len 3, cap 3)');
  assert.deepEqual(vm.brackets(v.sl), ['[', ']']);
  assert.equal(vm.label(v.arr), '[2]Point');
  assert.equal(vm.length(v.arr), 2);
  assert.equal(vm.kind(v.m), 'mapping');
  assert.deepEqual(vm.entries(v.m).map(([k, x]) => [k, vm.literal(x)]), [['"b"', '2'], ['"a"', '1']]);
  assert.equal(vm.length(v.m), 2);
  assert.deepEqual(vm.brackets(v.m), ['map[', ']']);
  assert.equal(vm.kind(v.any), 'object');   // インターフェースの中の構造体
  assert.deepEqual(vm.entries(v.any).map(([k, x]) => [k, vm.literal(x)]), [['X', '7'], ['Y', '8']]);
  assert.equal(vm.length(v.any), 2);
  assert.deepEqual(vm.brackets(v.any), ['Point{', '}']);
  assert.equal(vm.shortLabel(v.any), 'Point');
  assert.equal(vm.label(v.sl.array, 'ja'), '[3]int（元の配列）');
  assert.equal(vm.label(v.sl.array, 'en'), '[3]int (underlying array)');
  assert.equal(vm.label(v.cell.target), 'new(int)');
  assert.equal(vm.label({}), 'Object');
  assert.equal(vm.shortLabel({}), 'Object');
  assert.deepEqual(vm.brackets({}), ['{', '}']);
  assert.deepEqual(vm.entries(5), []);
  assert.equal(vm.length(5), 0);
  assert.equal(vm.kind(Symbol('x')), 'other');
});

test('メモリのビュー：ポインタの指す先・フレームの中に描く箱・箱の同一性', () => {
  const v = lastVars();
  assert.deepEqual(Object.keys(vm.pointer(v.p)), ['variable', 'frame']);
  assert.equal(vm.pointer(v.p).variable, 'n');
  assert.equal(vm.pointer(v.q).target, v.arr[1]);   // 配列の要素の構造体（箱そのもの）
  assert.equal(vm.pointer(v.n), null);
  assert.equal(vm.inFrame(v.arr), true);            // 変数の配列はフレームの中
  assert.equal(vm.inFrame(v.h.target), false);      // &Point{…} はヒープ
  assert.equal(vm.inFrame(v.sl.array), false);      // スライスの元の配列はヒープ
  assert.equal(vm.embedded(v.arr[0]), true);
  assert.equal(vm.sameArray(v.sl.array, v.sl.array), true);
  assert.equal(vm.sameArray(v.sl.array, v.arr), false);
  assert.equal(typeof vm.heapOrder(v.h.target), 'number');
  assert.equal(vm.heapOrder(5), null);
});

test('言語プロファイルの形とエラーの英語表示', () => {
  const prof = createGoProfile({ a: { label: 'A', code: 'package main' } });
  assert.equal(prof.id, 'go');
  assert.deepEqual(prof.sampleGroups, [{ label: '─ Samples ─', keys: ['a'] }]);
  assert.equal(prof.defaultSample, 'a');
  assert.ok(prof.editorExtension());
  assert.equal(prof.varType('x', { varTypes: { x: 'int' } }, []), 'int');
  assert.equal(prof.varType('g', null, [{ globalTypes: { g: '[]string' } }]), '[]string');
  assert.equal(prof.varType('z', null, []), null);
  assert.ok(prof.traceRowTypes.exit.includes('LoopBinding'));
  // コードの色分け：文字列の中の // はコメントにしない
  const [str, cmt] = prof.syntaxTokens;
  assert.deepEqual('"a//b" // c'.match(str.re), ['"a//b"']);
  assert.deepEqual('x // c'.match(cmt.re), ['// c']);
  // エラーの英語表示：エンジンが登録した本物の文面
  let err;
  try { new GoDebugger('package main\n\nfunc main() {\n\tx := 1\n}\n'); } catch (e) { err = e; }
  assert.equal(localizeGoError(err.message, 'en'), 'Compile error (line 4): declared and not used: x');
  assert.equal(localizeGoError(err.message, 'ja'), err.message);
});

test('チャネル（ADR-009 の 4）：書き方に len・cap・閉じたか・待っているゴルーチン。メモリのビューの箱はバッファのマスと待ちの列', () => {
  const src = 'package main\n\nimport "fmt"\n\nfunc main() {\n\tbuf := make(chan string, 3)\n\tbuf <- "a"\n\tdone := make(chan bool)\n\tgo func() {\n\t\tfmt.Println(<-buf)\n\t\tdone <- true\n\t}()\n\t<-done\n\tclose(buf)\n\tfmt.Println(len(buf))\n}\n';
  const dbg = new GoDebugger(src);
  // クロージャが取り込んだ変数はスコープの列（env）にある
  const vars = (e) => Object.assign({}, ...(e.frameEnvs ?? []), ...(e.env ?? []));
  // main が done で待っている間（ゴルーチン 2 が動いている）
  const waiting = dbg.trace.find(e => e.flow === 2 && vars(e).done?.recvWait?.length);
  const done = vars(waiting).done;
  assert.equal(vm.kind(done), 'string');
  assert.equal(vm.onHeap(done), true);
  assert.equal(vm.literal(done), 'chan bool (len 0, cap 0, recv: goroutine 1)');
  assert.equal(vm.label(done), vm.literal(done));
  assert.deepEqual(vm.heapCells(done).map(([k, v]) => [k, vm.literal(v)]), [['recv', 'goroutine 1']]);
  // 閉じた後：空いたマスは空欄、closed のマス
  const last = vars(dbg.trace.findLast(e => vars(e).buf)).buf;
  assert.equal(vm.literal(last), 'chan string (len 0, cap 3, closed)');
  assert.deepEqual(vm.heapCells(last).map(([k, v]) => [k, vm.literal(v)]), [[0, ''], [1, ''], [2, ''], ['closed', 'true']]);
  assert.equal(vm.heapCells(1), null);
  assert.equal(vm.onHeap(1), false);
});
