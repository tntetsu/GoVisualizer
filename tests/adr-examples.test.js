/**
 * adr-examples.test.js — ADR の「利用者に見える例」（docs/adr/ADR-001〜003）
 *
 * 例は実装用語なしで ADR に書き、同じ例をここでテストにする（テスト名に ADR 番号）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GoDebugger, runGo } from '../src/engine/go-debugger.js';
import { goValueModel as vm, createGoProfile } from '../src/lang/go.js';
import { messageToEnglish } from '../src/engine/messages-en.js';

const prog = (body, { imports = ['fmt'], pre = '' } = {}) =>
  `package main\n\n${imports.length ? `import (\n${imports.map(i => `\t"${i}"\n`).join('')})\n` : ''}${pre}\nfunc main() {\n${body}\n}\n`;
const stdout = (src) => Buffer.from(runGo(src).stdout).toString();
const error = (src) => { try { runGo(src); } catch (e) { return e; } assert.fail('止まらなかった'); };

test('ADR-001 例 1：fib(n-1) + fib(n-2) は 2 つの呼び出しの和、&a[0] は a[0] を指す', () => {
  const src = prog('\ta := []int{5, 6}\n\tp := &a[0]\n\t*p = 9\n\tfmt.Println(fib(4)+fib(3), a)', { pre: '\nfunc fib(n int) int {\n\tif n <= 1 {\n\t\treturn n\n\t}\n\treturn fib(n-1) + fib(n-2)\n}\n' });
  assert.equal(stdout(src), '5 [9 6]\n');
});

test('ADR-001 例 2：行の終わりの false の後の行もふつうに読める', () => {
  assert.equal(stdout(prog('\tfound := false\n\tfmt.Println(found)')), 'false\n');
});

test('ADR-001 例 3：if の { を次の行に書くと、本物と同じ文面で説明する', () => {
  const e = error(prog('\tx := 1\n\tif x > 0\n\t{\n\t}', { imports: [] }));
  assert.equal(e.go, 'syntax error: unexpected newline, expected { after if clause');
  assert.match(e.message, /構文エラー（6行目）: if の \{ は、if と同じ行に書きます/);
});

// go 文は ADR-009（Phase 7 の土台）で読むようになったので、例をチャネルに替えた（2026-12-04）。
// チャネルの型と make は P7-001、送受信は P7-002 で使えるようになったので、例を select に替えた。
// select も P7-005 で使えるようになったので、例を goto に替えた（2026-12-04）
test('ADR-001 例 4：goto は「まだ対応していません」と説明する', () => {
  assert.match(error(prog('\tgoto end\nend:\n\tfmt.Println()', { imports: ['fmt'] })).message, /goto はまだ対応していません/);
});

test('ADR-002 例 1：int8 の 127 に 1 を足すと -128（折り返す）', () => {
  assert.equal(stdout(prog('\tvar a int8 = 127\n\ta++\n\tfmt.Println(a)')), '-128\n');
});

test('ADR-002 例 2：定数の 0.1 + 0.2 は 0.3、変数どうしは 0.30000000000000004', () => {
  assert.equal(stdout(prog('\tfmt.Println(0.1 + 0.2)\n\tx, y := 0.1, 0.2\n\tfmt.Println(x + y)')), '0.3\n0.30000000000000004\n');
});

test('ADR-002 例 3：len("あ") は 3（文字列はバイトの列）', () => {
  assert.equal(stdout(prog('\tfmt.Println(len("あ"))')), '3\n');
});

test('ADR-002 例 4：append で伸びる容量は本物と同じ（1 2 4 4 8）', () => {
  const src = prog('\ts := []int{}\n\tfor i := 0; i < 5; i++ {\n\t\ts = append(s, i)\n\t\tfmt.Print(cap(s), " ")\n\t}\n\tfmt.Println(s)');
  assert.equal(stdout(src), '1 2 4 4 8 [0 1 2 3 4]\n');
});

test('ADR-002 例 5：宣言しただけのポインタは、変数のビューで nil', () => {
  const dbg = new GoDebugger(prog('\tvar p *int\n\tn := 1\n\t_, _ = p, n', { imports: [] }));
  const ev = dbg.trace.filter(e => e.callStack.length === 1 && e.frameEnvs.at(-1)?.n !== undefined).at(-1);
  assert.equal(vm.literal(ev.frameEnvs.at(-1).p), 'nil');
});

test('ADR-002 例 6：範囲の外の添字は、本物と同じ文面のパニックで止まる（終了コード 2）', () => {
  const e = error(prog('\ts := []int{1, 2, 3}\n\ti := 5\n\tfmt.Println(s[i])'));
  assert.equal(e.exitCode, 2);
  assert.equal(e.cause.go, 'panic: runtime error: index out of range [5] with length 3');
  assert.match(e.message, /実行時エラー（10行目）: 添字 5 は範囲の外です/);
});

test('ADR-003 例 1：使わない変数は、日本語の説明と本物の文面（英語表示）', () => {
  const e = error(prog('\tx := 3', { imports: [] }));
  assert.equal(e.message, 'コンパイルエラー（5行目）: 変数 x を宣言しましたが、使っていません（Go では、使わない変数はエラーです）');
  assert.equal(messageToEnglish(e.message), 'Compile error (line 5): declared and not used: x');
});

test('ADR-003 例 2：使わない import', () => {
  const e = error(prog('', { imports: ['os'] }));
  assert.match(e.message, /import した "os" を使っていません/);
  assert.equal(e.go, '"os" imported and not used');
});

test('ADR-003 例 3：文字列と整数の +', () => {
  const e = error(prog('\tn := 3\n\tfmt.Println("n = " + n)'));
  assert.equal(e.go, 'invalid operation: "n = " + n (mismatched types untyped string and int)');
  assert.match(e.message, /\+ の両側の型が違います（untyped string と int）/);
});

test('ADR-003 例 4：インターフェースのメソッドを持っていない', () => {
  const e = error(prog('\tvar s Shape = Sq{}\n\t_ = s', { imports: [], pre: '\ntype Shape interface {\n\tArea() float64\n}\n\ntype Sq struct{}\n' }));
  assert.match(e.message, /Sq は Shape のメソッド Area を持っていません/);
  assert.match(e.go, /Sq does not implement Shape \(missing method Area\)$/);
});

// ── ADR-006：メモリのビューのスライス（値の段。画面の段は tests/ui-memory.test.js） ──

/** main の最後の時点の変数（言語プロファイルの slice で、元の配列・offset・len・cap を見る） */
function mainVarsAtEnd(body) {
  const dbg = new GoDebugger(prog(body));
  return dbg.trace.filter(ev => ev.callStack.length === 1 && ev.frameEnvs.at(-1)?.end !== undefined).at(-1).frameEnvs.at(-1);
}
const range = (sl) => [sl.offset, sl.len, sl.cap];

test('ADR-006 例 1：s := arr[1:3] は arr そのものの 1 番から（len 2・cap 4）。要素の写しは作らない', () => {
  const v = mainVarsAtEnd('\tarr := [5]int{1, 2, 3, 4, 5}\n\ts := arr[1:3]\n\tend := 0\n\tfmt.Println(s, end)');
  const sl = vm.slice(v.s);
  assert.equal(sl.target, v.arr);
  assert.deepEqual(range(sl), [1, 2, 4]);
  assert.equal(vm.slice(v.arr), null);
  assert.equal(vm.slice(null), null);   // nil のスライスは今までどおり nil と書く
});

test('ADR-006 例 2・3：s[0] = 20 で arr[1] が、cap に収まる append で arr[3] が変わる（同じ配列のまま len が伸びる）', () => {
  const v = mainVarsAtEnd('\tarr := [5]int{1, 2, 3, 4, 5}\n\ts := arr[1:3]\n\ts[0] = 20\n\ts = append(s, 40)\n\tend := 0\n\tfmt.Println(s, end)');
  const sl = vm.slice(v.s);
  assert.equal(sl.target, v.arr);
  assert.deepEqual(range(sl), [1, 3, 4]);
  assert.deepEqual([...v.arr], [1, 20, 3, 40, 5]);
});

test('ADR-006 例 4：cap を超える append で、元の配列が新しい配列（ヒープの側の（元の配列））に変わる', () => {
  const v = mainVarsAtEnd('\tt := []int{}\n\tt = append(t, 0)\n\tfirst := t\n\tt = append(t, 1)\n\tend := 0\n\tfmt.Println(first, t, end)');
  assert.notEqual(vm.slice(v.t).target, vm.slice(v.first).target);
  assert.deepEqual(range(vm.slice(v.t)), [0, 2, 2]);
  assert.equal(vm.inFrame(vm.slice(v.t).target), false);
  assert.match(vm.label(vm.slice(v.t).target, 'ja'), /（元の配列）$/);
});

test('ADR-006 例 5：u := t[:2] のあと append(u, 99) は t と同じ配列に書く（t[2] が 99）', () => {
  const v = mainVarsAtEnd('\tt := make([]int, 4)\n\tu := t[:2]\n\tu = append(u, 99)\n\tend := 0\n\tfmt.Println(t, u, end)');
  assert.equal(vm.slice(v.u).target, vm.slice(v.t).target);
  assert.deepEqual(range(vm.slice(v.u)), [0, 3, 4]);
  assert.equal(vm.slice(v.t).target[2], 99);
});

test('ADR-006 例 6：[][]int の各行もスライス（元の配列のマスから行の配列を指す）', () => {
  const v = mainVarsAtEnd('\tgrid := [][]int{{1, 2}, {3}}\n\tend := 0\n\tfmt.Println(grid, end)');
  const rows = vm.slice(v.grid).target;
  assert.deepEqual(rows.map(r => range(vm.slice(r))), [[0, 2, 2], [0, 1, 1]]);
  assert.deepEqual([...vm.slice(rows[1]).target], [3]);
});

// ── ADR-007：ジェネリクス（呼び出しの名前に型引数・変数は実際の型） ──

const MAX = '\nfunc Max[T cmp.Ordered](a, b T) T {\n\tif a > b {\n\t\treturn a\n\t}\n\treturn b\n}\n';

const { varType } = createGoProfile({});

/** Max の中に入った最初の時点の、コールスタックの名前と変数の型 */
function firstMaxFrames(body) {
  const dbg = new GoDebugger(prog(body, { imports: ['cmp', 'fmt'], pre: MAX }));
  const out = [];
  let id = null;
  for (const ev of dbg.trace) {
    const top = ev.callStack.at(-1);
    if (ev.callStack.length !== 2 || top.callId === id || !('b' in (ev.frameEnvs.at(-1) ?? {}))) continue;
    id = top.callId;
    out.push({ name: top.name, a: varType('a', top), b: varType('b', top) });
  }
  return out;
}

test('ADR-007 例 1・2：Max(3, 5) はコールスタックで Max[int]、変数は int a・int b。Max("a", "b") は Max[string]', () => {
  const fs = firstMaxFrames('\tx := Max(3, 5)\n\ty := Max("a", "b")\n\tz := Max[float64](2.5, 1)\n\tfmt.Println(x, y, z)');
  assert.deepEqual(fs, [
    { name: 'Max[int]', a: 'int', b: 'int' },
    { name: 'Max[string]', a: 'string', b: 'string' },
    { name: 'Max[float64]', a: 'float64', b: 'float64' },
  ]);
  assert.equal(stdout(prog('\tfmt.Println(Max(3, 5), Max("a", "b"))', { imports: ['cmp', 'fmt'], pre: MAX })), '5 b\n');
});

test('ADR-007 例 4：Max([]int{1}, []int{2}) は、[]int が cmp.Ordered を満たさないコンパイルエラー', () => {
  const e = error(prog('\t_ = Max([]int{1}, []int{2})', { imports: ['cmp'], pre: MAX }));
  assert.match(e.go, /^\[\]int does not satisfy cmp\.Ordered \(\[\]int missing in ~int \| /);
  assert.match(e.message, /\[\]int は cmp\.Ordered の条件（大小を比べられる型/);
});

test('ADR-007 例 3：var s Stack[string] は、変数 Stack[string] s、値 Stack[string]{items: nil}。メソッドの名前は (*Stack[string]).Push', () => {
  const pre = '\ntype Stack[T any] struct {\n\titems []T\n}\n\nfunc (s *Stack[T]) Push(v T) {\n\ts.items = append(s.items, v)\n}\n';
  const dbg = new GoDebugger(prog('\tvar s Stack[string]\n\ts.Push("go")\n\tfmt.Printf("%T %v\\n", s, s)', { imports: ['fmt'], pre }));
  const first = dbg.trace.find(ev => ev.callStack.length === 1 && ev.frameEnvs.at(-1)?.s !== undefined);
  const top = first.callStack.at(-1);
  assert.equal(varType('s', top), 'Stack[string]');
  const s = first.frameEnvs.at(-1).s;
  assert.deepEqual(vm.brackets(s), ['Stack[string]{', '}']);
  assert.deepEqual(vm.entries(s).map(([k, x]) => [k, vm.literal(x)]), [['items', 'nil']]);
  assert.ok(dbg.trace.some(ev => ev.callStack.at(-1)?.name === '(*Stack[string]).Push'));
  assert.equal(stdout(prog('\tvar s Stack[string]\n\ts.Push("go")\n\tfmt.Printf("%T %v\\n", s, s)', { imports: ['fmt'], pre })), 'main.Stack[string] {[go]}\n');
});

// ── ADR-011：main の中のエスケープしないスライスの元の配列は、本物（Go 1.25 以降）と同じくスタック（フレームの中）に置く ──

const appendLoop = (n, after = '') => `\tvar s []int\n\tfor i := range ${n} {\n\t\ts = append(s, i)\n\t\tfmt.Println(len(s), cap(s))\n\t}${after}\n\tend := 0\n\tfmt.Println(end)`;

test('ADR-011 例 1：nil に 1 つずつ 3 回 append すると cap は 4・4・4。元の配列は main のフレームの中の [4]int（元の配列）', () => {
  assert.equal(stdout(prog(appendLoop(3))), '1 4\n2 4\n3 4\n0\n');
  const v = mainVarsAtEnd(appendLoop(3));
  const target = vm.slice(v.s).target;
  assert.deepEqual(vm.frameBoxes(v), [target]);
  assert.equal(vm.label(target, 'ja'), '[4]int（元の配列）');
  assert.equal(vm.inFrame(target), false);   // 変数の箱ではない（frameBoxes で、名前のない箱として描く）
  // 最適化を切った本物（Delve で比べるときの作り方）と同じ動かし方では、入れ物を使わない（論点 4）
  assert.equal(Buffer.from(runGo(prog(appendLoop(3)), { optimize: false }).stdout).toString(), '1 1\n2 2\n3 4\n0\n');
});

test('ADR-011 例 2：5 個目を足すと cap 8 のヒープの側の配列に移り、フレームの中の箱は描かない', () => {
  assert.match(stdout(prog(appendLoop(5))), /^1 4\n2 4\n3 4\n4 4\n5 8\n/);
  const v = mainVarsAtEnd(appendLoop(5));
  assert.deepEqual(vm.frameBoxes(v), []);
  assert.equal(vm.label(vm.slice(v.s).target, 'ja'), '[8]int（元の配列）');
});

test('ADR-011 例 3：fmt.Println(s) に渡すとエスケープするので、本物と同じく 1・2・4 で、ヒープの側', () => {
  const body = appendLoop(3, '\n\tfmt.Println(s)');
  assert.match(stdout(prog(body)), /^1 1\n2 2\n3 4\n/);
  assert.deepEqual(vm.frameBoxes(mainVarsAtEnd(body)), []);
});

test('ADR-011 例 4：ループの中で毎回 var a []int に 1 つ足すと、入れ物を使うのは 1 回目だけ（1 4・1 1・1 1）', () => {
  assert.equal(stdout(prog('\tfor i := range 3 {\n\t\tvar a []int\n\t\ta = append(a, i)\n\t\tfmt.Println(len(a), cap(a))\n\t}')), '1 4\n1 1\n1 1\n');
});

test('ADR-011 例 5：len と a[i] だけで使う make([]int, 3) の元の配列も、main のフレームの中', () => {
  const v = mainVarsAtEnd('\ta := make([]int, 3)\n\ta[1] = 5\n\tend := len(a)\n\tfmt.Println(end)');
  assert.deepEqual(vm.frameBoxes(v), [vm.slice(v.a).target]);
  assert.equal(vm.label(vm.slice(v.a).target, 'ja'), '[3]int（元の配列）');
});

// ── ADR-012：インタープリター単体（ライブラリ）の結果と値の JSON ──
const lib = () => import('../src/lib/go-interpreter.js');
const ADR012_EX1 = 'package main\n\nimport "fmt"\n\nfunc main() {\n\tch := make(chan int)\n\tgo func() {\n\t\tv := <-ch\n\t\tfmt.Println(v)\n\t}()\n\tch <- 1\n\tch <- 2\n}\n';
const ADR012_EX2 = 'package main\n\nimport "fmt"\n\nfunc main() {\n\ta := make([]int, 2, 4)\n\tb := append(a, 7)\n\tb[0] = 9\n\tfmt.Println(a, b, len(b), cap(b))\n}\n';
const ADR012_EX3 = 'package main\n\nimport (\n\t"errors"\n\t"fmt"\n)\n\ntype Point struct{ X, Y int }\n\nfunc main() {\n\tvar p *Point\n\tvar i any = p\n\tq := &Point{1, 2}\n\tfmt.Println(i == nil, q.X)\n\tpanic(errors.New("boom"))\n}\n';

test('ADR-012 例 1：デッドロックは Deadlock。go 文のあとのイベントに flow・flows、受け取ったイベントに comm', async () => {
  const { run, traceToJSON, createDebugger } = await lib();
  const r = run(ADR012_EX1);
  assert.equal(r.status, 'runtime-error');
  assert.deepEqual({ ...r.error, column: undefined }, { type: 'Deadlock', message: 'fatal error: all goroutines are asleep - deadlock!', line: 12, column: undefined });
  assert.deepEqual(r.output, ['1']);
  assert.equal(r.exitCode, null);
  const events = traceToJSON(r.trace);
  const withFlows = events.find(e => e.flows);
  assert.deepEqual(withFlows.flows.map(f => [f.id, f.name, f.kind]), [[1, 'main', 'main'], [2, 'main.func1', 'goroutine']]);
  assert.ok(events.every(e => e.flows ? e.flow != null : true));
  const recv = events.find(e => e.comm);
  assert.equal(recv.comm.flow, 1);
  assert.equal(recv.flow, 2);
  // getCallStack は、その時に動いているゴルーチンのもの
  const dbg = createDebugger(r);
  while (!dbg.isDone() && dbg.getCurrentEvent().flow !== 2) dbg.stepIn();
  assert.equal(dbg.getCallStack().at(-1).name, 'main.func1');
});

test('ADR-012 例 2：a と b は同じ元の配列の箱を指すスライス（2 度目は ref）。types は []int', async () => {
  const { run, traceToJSON } = await lib();
  const r = run(ADR012_EX2);
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.output, ['[9 0] [9 0 7] 3 4']);
  const ev = traceToJSON(r.trace).filter(e => e.phase === 'enter' && e.nodeType === 'ExpressionStatement' && e.loc.line === 9)[0];
  const { a, b } = ev.env[0];
  assert.deepEqual(a, { type: 'slice', class: '[]int', len: 2, cap: 4, offset: 0, array: { type: 'array', class: '[4]int', id: a.array.id, region: 'heap', items: [9, 0, 7, 0] } });
  assert.deepEqual(b, { type: 'slice', class: '[]int', len: 3, cap: 4, offset: 0, array: { type: 'ref', id: a.array.id } });
  assert.deepEqual(ev.types, { a: '[]int', b: '[]int' });
  assert.doesNotMatch(JSON.stringify(traceToJSON(r.trace)), /"unknown"|__type__|__g/);
});

test('ADR-012 例 3：型つきの nil は interface の形で value が null。panic(errors.New) は Panic と error.value', async () => {
  const { run, traceToJSON, repr, typeName } = await lib();
  const r = run(ADR012_EX3);
  assert.equal(r.status, 'runtime-error');
  assert.deepEqual(r.output, ['false 1']);
  assert.deepEqual({ ...r.error, column: undefined }, {
    type: 'Panic', message: 'boom', line: 15, column: undefined,
    value: { type: 'interface', dynamicType: '*errors.errorString', value: { type: 'error', message: 'boom' } },
  });
  const ev = traceToJSON(r.trace).filter(e => e.phase === 'enter' && e.nodeType === 'ExpressionStatement' && e.loc.line === 15)[0];
  const { i, p, q } = ev.env[0];
  assert.deepEqual(i, { type: 'interface', dynamicType: '*Point', value: null });
  assert.equal(p, null);
  assert.deepEqual(q, { type: 'pointer', to: 'Point', target: { type: 'struct', class: 'Point', id: q.target.id, region: 'heap', attrs: { X: 1, Y: 2 } }, path: '' });
  const raw = r.trace.filter(e => e.phase === 'enter' && e.nodeType === 'ExpressionStatement' && e.loc.line === 15)[0].env[0];
  assert.equal(repr(raw.i), '<nil>');
  assert.equal(repr(raw.q), '&{1 2}');
  assert.equal(typeName(raw.i), '*Point');
  assert.equal(typeName(raw.p), null);
});

// ── ADR-013：container/heap。利用者の Len・Less・Swap・Push・Pop を、本物と同じ順に呼ぶ ──
const HEAP_PRE = '\ntype IntHeap []int\n\nfunc (h IntHeap) Len() int           { return len(h) }\nfunc (h IntHeap) Less(i, j int) bool { return h[i] < h[j] }\nfunc (h IntHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }\nfunc (h *IntHeap) Push(x any)        { *h = append(*h, x.(int)) }\nfunc (h *IntHeap) Pop() any {\n\told := *h\n\tn := len(old)\n\tx := old[n-1]\n\t*h = old[:n-1]\n\treturn x\n}\n';
const heapProg = (body) => prog(body, { imports: ['container/heap', 'fmt'], pre: HEAP_PRE });

test('ADR-013 例 1：Push のあとはヒープの配列の順 [1 2 8 5]、Pop で 1 2 5 8', () => {
  const src = heapProg('\th := &IntHeap{5, 2, 8}\n\theap.Init(h)\n\theap.Push(h, 1)\n\tfmt.Println(*h)\n\tfor h.Len() > 0 {\n\t\tfmt.Print(heap.Pop(h), " ")\n\t}\n\tfmt.Println()');
  assert.equal(stdout(src), '[1 2 8 5]\n1 2 5 8 \n');
});

test('ADR-013 例 2：heap.Push(h, 1) の中で、利用者の Push・Len・Less・Swap が本物と同じ順に main の上のフレームになる', () => {
  const src = heapProg('\th := &IntHeap{2, 5, 8}\n\theap.Push(h, 1)\n\tfmt.Println(*h)');
  const dbg = new GoDebugger(src);
  const calls = [];
  let last = null;
  for (const ev of dbg.trace) {
    const top = ev.callStack.at(-1);
    if (ev.callStack.length === 2 && top.callId !== last) calls.push(top.name);
    last = top?.callId;
  }
  assert.deepEqual(calls, ['(*IntHeap).Push', 'IntHeap.Len', 'IntHeap.Less', 'IntHeap.Swap', 'IntHeap.Less', 'IntHeap.Swap']);
});

test('ADR-013 例 3：空のヒープの heap.Pop は、利用者の Swap の中で添字の範囲の外の panic', () => {
  const e = error(heapProg('\th := &IntHeap{}\n\tfmt.Println(heap.Pop(h))'));
  assert.equal(e.cause.go.split('\n')[0], 'panic: runtime error: index out of range [0] with length 0');
  assert.equal(e.partialTrace.at(-1).callStack.at(-1).name, 'IntHeap.Swap');
});

// ── ADR-014：math/rand・math/rand/v2。種を決めれば本物と同じ列、決めなければ実行のたびに違う ──
test('ADR-014 例 1：rand.New(rand.NewSource(2026)) のさいころは 5 6 2、Perm(5) は [2 1 0 3 4]（何度実行しても同じ）', () => {
  const src = prog('\tr := rand.New(rand.NewSource(2026))\n\tfmt.Println(r.Intn(6)+1, r.Intn(6)+1, r.Intn(6)+1)\n\tfmt.Println(r.Perm(5))', { imports: ['fmt', 'math/rand'] });
  assert.equal(stdout(src), '5 6 2\n[2 1 0 3 4]\n');
  assert.equal(stdout(src), '5 6 2\n[2 1 0 3 4]\n');
});

test('ADR-014 例 2：v2 の rand.New(rand.NewPCG(1, 2)) のさいころは 5 4 5', () => {
  const src = prog('\tp := v2.New(v2.NewPCG(1, 2))\n\tfmt.Println(p.IntN(6)+1, p.IntN(6)+1, p.IntN(6)+1)', { imports: ['fmt', 'math/rand/v2'] }).replace('"math/rand/v2"', 'v2 "math/rand/v2"');
  assert.equal(stdout(src), '5 4 5\n');
});

test('ADR-014 例 3：種を決めない rand.Intn・v2.IntN は実行のたびに違い、rand.Seed(42) は何もしない（同じ種なら Seed があってもなくても同じ）', () => {
  const body = (seed) => `${seed}\tfmt.Println(rand.Intn(1000000), v2.IntN(1000000))`;
  const src = (seed) => prog(body(seed), { imports: ['fmt', 'math/rand', 'math/rand/v2'] }).replace('"math/rand/v2"', 'v2 "math/rand/v2"');
  const out = (code, opts) => Buffer.from(runGo(code, opts).stdout).toString();
  const outs = new Set(Array.from({ length: 5 }, () => out(src(''))));
  assert.ok(outs.size > 1, `5 回とも同じ：${[...outs]}`);
  assert.equal(out(src(''), { randSeed: 7 }), out(src(''), { randSeed: 7 }));
  assert.equal(out(src('\trand.Seed(42)\n'), { randSeed: 7 }), out(src(''), { randSeed: 7 }));
  assert.notEqual(out(src(''), { randSeed: 7 }), out(src(''), { randSeed: 8 }));
});

// ── ADR-015：container/list。中身は本物と同じ形、メモリのビューでは next・prev の輪だけを描く ──
const listProg = (body) => prog(body, { imports: ['container/list', 'fmt'] });
const LIST_EX = '\tvar l list.List\n\tl.PushBack(1)\n\te2 := l.PushBack(2)\n\tl.PushFront(0)\n\tfor e := l.Front(); e != nil; e = e.Next() {\n\t\tfmt.Print(e.Value, " ")\n\t}\n\tfmt.Println(l.Len())\n'
  + '\tother := list.New()\n\tx := other.PushBack(9)\n\tfmt.Println(l.Remove(x), l.Len(), other.Len())\n'
  + '\tl.MoveToFront(e2)\n\tfmt.Println(l.Front().Value, l.Remove(e2), e2.Next() == nil, l.Len())\n\tfmt.Println(l.Back().Value.(int) + 10)\n';

test('ADR-015 例 1：3 個を入れた list.List は、番兵 root と 3 つの要素が next・prev の 8 本の輪。要素の list、番兵の list・Value は描かない', () => {
  const dbg = new GoDebugger(listProg('\tvar l list.List\n\tl.PushBack(1)\n\tl.PushBack(2)\n\tl.PushFront(0)\n\tend := 0\n\tfmt.Println(end)'));
  const l = dbg.trace.filter(ev => ev.callStack.length === 1 && ev.frameEnvs.at(-1)?.end !== undefined).at(-1).frameEnvs.at(-1).l;
  const keys = (v) => vm.entries(v).map(([k]) => k);
  assert.deepEqual(keys(l), ['root', 'len']);
  const root = vm.entries(l)[0][1];
  assert.deepEqual(keys(root), ['next', 'prev']);
  assert.equal(vm.length(root), 2);
  // root から next を 4 回たどると root に戻る。途中の 3 つの要素は next・prev・Value を見せ、値は 0 1 2
  const get = (box, k) => vm.entries(box).find(([key]) => key === k)[1];
  const deref = (p) => vm.pointer(p).target;
  let cur = root, arrows = 0;
  const values = [];
  for (let i = 0; i < 4; i++) {
    const next = deref(get(cur, 'next'));
    const prev = deref(get(next, 'prev'));
    assert.ok(vm.sameArray(prev, cur), '次の要素の prev が、今の箱を指す');
    arrows += 2;
    cur = next;
    if (i < 3) { assert.deepEqual(keys(cur), ['next', 'prev', 'Value']); values.push(vm.literal(get(cur, 'Value'))); }
  }
  assert.ok(vm.sameArray(cur, root), '4 回で番兵に戻る');
  assert.equal(arrows, 8);
  assert.deepEqual(values, ['0', '1', '2']);
});

test('ADR-015 例 2：出力は本物と同じ。別のリストの要素の Remove は何もしない。取り除いた要素の Next() は nil', () => {
  assert.equal(stdout(listProg(LIST_EX)), '0 1 2 3\n9 3 1\n2 2 true 2\n11\n');
});

test('ADR-015 例 3：Value の型アサーションの誤りは、今の型アサーションの panic', () => {
  const e = error(listProg(`${LIST_EX}\t_ = l.Front().Value.(string)`));
  assert.equal(e.cause.go.split('\n')[0], 'panic: interface conversion: interface {} is int, not string');
});

test('ADR-015 例 1 の続き：番兵は、List から見ても要素の矢印から先にたどっても next・prev だけ。つなぐ前のゼロ値の List の番兵も同じ', () => {
  const dbg = new GoDebugger(listProg('\tvar z list.List\n\tq := list.New()\n\te := q.PushBack(1)\n\tend := 0\n\tfmt.Println(end, z.Len(), e.Value)'));
  const env = dbg.trace.filter(ev => ev.callStack.length === 1 && ev.frameEnvs.at(-1)?.end !== undefined).at(-1).frameEnvs.at(-1);
  const keys = (v) => vm.entries(v).map(([k]) => k);
  // 要素 e の next は番兵（&q.root）。q の List のマスを出す前に、番兵のマスを出す
  const root = vm.pointer(vm.entries(vm.pointer(env.e).target).find(([k]) => k === 'next')[1]).target;
  assert.deepEqual(keys(root), ['next', 'prev']);
  assert.deepEqual(keys(vm.pointer(env.e).target), ['next', 'prev', 'Value']);
  const zroot = vm.entries(env.z)[0][1];
  assert.deepEqual(keys(zroot), ['next', 'prev']);
});

// ── ADR-016：log と、標準エラー出力の見せ方 ──
const LOG_IMPORTS = { imports: ['fmt', 'log', 'os'] };
const LOG_EX = '\tdefer fmt.Println("defer は動かない")\n\tlog.SetFlags(0)\n\tlog.Println("start")\n\tlog.SetPrefix("[app] ")\n\tlog.Printf("n=%d", 3)\n'
  + '\tfmt.Fprintln(os.Stderr, "warn:", 1)\n\tfmt.Println("out")\n\tl := log.New(os.Stdout, "sub: ", log.Lmsgprefix)\n\tl.Print("to stdout")\n\tlog.Fatal("bye")\n';
/** コンソールの行（共通コアの断片を、行ごとに { level, text } にまとめる） */
const consoleLines = (logs) => {
  const out = [];
  let cur = null;
  for (const l of logs) {
    cur ??= { level: l.level, text: '' };
    cur.text += l.text;
    if (l.eol) { out.push(cur); cur = null; }
  }
  return out;
};

test('ADR-016 例 1：コンソールには標準出力と標準エラー出力の行が出した順に並び、標準エラー出力の行はエラーの行（level が error）', () => {
  const r = runGo(prog(LOG_EX, LOG_IMPORTS));
  assert.deepEqual(consoleLines(r.consoleLogs), [
    { level: 'error', text: 'start' }, { level: 'error', text: '[app] n=3' }, { level: 'error', text: 'warn: 1' },
    { level: 'log', text: 'out' }, { level: 'log', text: 'sub: to stdout' }, { level: 'error', text: '[app] bye' },
  ]);
  assert.equal(r.stderr, 'start\n[app] n=3\nwarn: 1\n[app] bye\n');
  assert.equal(Buffer.from(r.stdout).toString(), 'out\nsub: to stdout\n');
  // 組み込みの print・println も同じ標準エラー出力（日本語は UTF-8 のバイトで持ち、コンソールには文字で出す）
  const p = runGo(prog('\tprintln("あ", 1)\n\tprint("x")\n\tfmt.Println("y")'));
  assert.deepEqual(p.consoleLogs.map(l => [l.level, l.text]), [['error', 'あ 1'], ['error', 'x'], ['log', 'y']]);
  assert.equal(Buffer.from(p.stderr, 'latin1').toString(), 'あ 1\nx');
});

test('ADR-016 例 2：log.Fatal は書いてから終了コード 1（defer は動かない）。log.Panic は書いてから同じ文で panic（recover できる。値は string）', () => {
  const r = runGo(prog(LOG_EX, LOG_IMPORTS));
  assert.equal(r.exitCode, 1);
  assert.ok(!Buffer.from(r.stdout).toString().includes('defer'));
  const rec = runGo(prog('\tlog.SetFlags(0)\n\tdefer func() {\n\t\tr := recover()\n\t\tfmt.Printf("%T %v\\n", r, r)\n\t}()\n\tlog.Panic("boom ", 1)', { imports: ['fmt', 'log'] }));
  assert.equal(Buffer.from(rec.stdout).toString(), 'string boom 1\n');
  assert.equal(rec.stderr, 'boom 1\n');
  const e = error(prog('\tlog.SetFlags(0)\n\tdefer fmt.Println("defer は動く")\n\tlog.Panicf("日本語 %d", 2)', { imports: ['fmt', 'log'] }));
  assert.equal(e.cause.go.split('\n')[0], 'panic: 日本語 2');
  assert.match(e.cause.message, /panic が呼ばれました：日本語 2/);
  assert.equal(e.exitCode, 2);
  assert.equal(Buffer.from(e.stdout).toString(), 'defer は動く\n');
  assert.equal(Buffer.from(e.stderr, 'latin1').toString(), '日本語 2\n');
});

test('ADR-016 例 3：log.SetFlags を呼ばないと、仮の時計（2009-11-10 23:00:00 UTC から。time.Sleep で進む）の日付と時刻が付く', () => {
  const src = prog('\tlog.Println("start")\n\ttime.Sleep(1500 * time.Millisecond)\n\tlog.Println("later")\n\tlog.SetFlags(log.Ltime | log.Lmicroseconds | log.LUTC)\n\tlog.Print("micro")\n'
    + '\tlog.SetFlags(log.Ldate | log.Llongfile)\n\tlog.Print("file")\n\tlog.SetFlags(log.Lmicroseconds)\n\tlog.Print("only micro")\n\tfmt.Println(<-time.After(time.Second / 2))', { imports: ['fmt', 'log', 'time'] });
  const r = runGo(src);
  assert.equal(r.stderr, '2009/11/10 23:00:00 start\n2009/11/10 23:00:01 later\n23:00:01.500000 micro\n2009/11/10 main.go:16: file\n23:00:01.500000 only micro\n');
  // time.After の時刻も同じ時計。本物と同じく、単調時計の読み（m=+…）を付ける
  assert.equal(Buffer.from(r.stdout).toString(), '2009-11-10 23:00:02 +0000 UTC m=+2.000000000\n');
  assert.deepEqual(runGo(src).stderr, r.stderr, '同じプログラムは何度実行しても同じ');
});

test('ADR-016 例 4：自分で書いた io.Writer・os.Stdin に書くと「まだ対応していません」。nil の io.Writer・nil の *log.Logger は nil のパニック', () => {
  const pre = '\ntype upper struct{}\n\nfunc (upper) Write(p []byte) (int, error) { return len(p), nil }\n';
  for (const body of ['\tlog.SetOutput(upper{})', '\tlog.New(upper{}, "", 0)', '\tfmt.Fprintf(upper{}, "x")', '\tfmt.Fprintln(os.Stdin, "x")', '\tvar f *os.File\n\tfmt.Fprint(f, "x")']) {
    const e = error(prog(`${body}\n\t_, _, _ = fmt.Sprint(), os.Stdout, log.Flags()`, { ...LOG_IMPORTS, pre }));
    assert.match(e.message, /io\.Writer（自分で書いた Write メソッドの型など）に書くこと はまだ対応していません/, body);
    assert.match(messageToEnglish(e.message), /custom io\.Writer is not supported yet$/, body);
  }
  const nilW = error(prog('\tvar w io.Writer\n\tfmt.Fprintln(w, "x")', { imports: ['fmt', 'io'] }));
  assert.equal(nilW.cause.go.split('\n')[0], 'panic: runtime error: invalid memory address or nil pointer dereference');
  const nilB = error(prog('\tvar b *strings.Builder\n\tfmt.Fprintln(b, "x")', { imports: ['fmt', 'strings'] }));
  assert.equal(nilB.cause.go.split('\n')[0], 'panic: runtime error: invalid memory address or nil pointer dereference');
  const nilL = error(prog('\tvar l *log.Logger\n\tl.Println("x")', { imports: ['log'] }));
  assert.equal(nilL.cause.go.split('\n')[0], 'panic: runtime error: invalid memory address or nil pointer dereference');
  // まだ扱わない関数は、本物にある名前として「まだ対応していません」（「ない」とは言わない）
  assert.match(error(prog('\tlog.Output(1, "x")', { imports: ['log'] })).message, /log\.Output はまだ対応していません/);
});

test('ADR-016 の 5：*log.Logger の先には、接頭辞・旗・出し先の 3 つが見える。パッケージの外からは使えない', () => {
  const dbg = new GoDebugger(prog('\tl := log.New(os.Stderr, "db: ", log.Lmsgprefix)\n\tl.SetFlags(0)\n\tend := 0\n\tfmt.Println(end)', LOG_IMPORTS));
  const env = dbg.trace.filter(ev => ev.callStack.length === 1 && ev.frameEnvs.at(-1)?.end !== undefined).at(-1).frameEnvs.at(-1);
  const box = vm.pointer(env.l).target;
  assert.deepEqual(vm.entries(box).map(([k]) => k), ['prefix', 'flag', 'out']);
  assert.equal(vm.literal(vm.entries(box)[1][1]), '0');
  const e = error(prog('\tl := log.Default()\n\tl.flag = 1', { imports: ['log'] }));
  assert.equal(e.go, 'l.flag undefined (cannot refer to unexported field flag)');
});
