/**
 * engine.test.js — 本物と比べられない、エンジンの振る舞い（まだ対応しない形の説明・深い再帰・トレースの形）
 *
 * 本物と比べられるものは oracle.test.js・compile-errors.test.js・line-state.test.js で比べる。ここは、本物では別の結果になる
 * （本物は動く・本物は時間がかかりすぎる）か、本物にないもの（トレースのイベント）を確かめる。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GoDebugger, runGo } from '../src/engine/go-debugger.js';
import { parse } from '../src/engine/parse.js';
import { check } from '../src/engine/check.js';
import { tokenize, describeToken, unquote, runeValue, parseFloatLiteral } from '../src/engine/lexer.js';
import { Rat } from '../src/engine/rat.js';
import { roundupsize } from '../src/engine/sizes.js';
import { drive, Scheduler, BLOCK, GOSCHED } from '../src/engine/trampoline.js';
import { serializeEvent } from './tools/trace-serialize.js';
import { RngSource, RandV1 } from '../src/engine/gorand.js';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const main = (body, pre = '', imports = '') => `package main\n${imports}\n${pre}\nfunc main() {\n${body}\n}\n`;
const fail = (src) => { try { check(parse(src)); } catch (e) { return e; } return null; };
const runFail = (src) => { try { runGo(src); } catch (e) { return e; } assert.fail('止まらなかった'); };

test('まだ対応しない形は「まだ対応していません」と説明する（本物はコンパイルできる）', () => {
  assert.match(fail(main('\tx := 1\n\tp := new(x)\n\t_ = p')).message, /new\(式\).*まだ対応していません/);   // Go 1.26 から
  assert.match(fail(main('\tvar r strings.Replacer\n\t_ = r', '', 'import "strings"')).message, /型 strings\.Replacer はまだ対応していません/);
  // time は仮の時計の分だけ（P7-005）。time.Now はまだ。context は対応しない（ADR-009 の 2）
  // 本物にある名前は「ない」と言わず「まだ対応していません」（src/engine/std-names.js。ADR-012 の追記）
  assert.match(fail(main('\tt := time.Now()\n\t_ = t', '', 'import "time"')).message, /time\.Now はまだ対応していません/);
  assert.match(fail(main('\tt := time.Nowx()\n\t_ = t', '', 'import "time"')).message, /パッケージ time に Nowx はありません/);
  assert.match(fail(main('\tr := bufio.NewReader(os.Stdin)\n\tr.Peek(1)', '', 'import (\n\t"bufio"\n\t"os"\n)')).message, /bufio\.Reader のメソッド Peek はまだ対応していません/);
  assert.match(fail(main('\tc := complex(1, 2)\n\t_ = c')).message, /組み込みの関数 complex（複素数） はまだ対応していません/);
  // まだない関数の引数に使った変数を「使っていない」と先に言わない
  const sscan = fail(main('\tvar n int\n\tfmt.Sscan("3", &n)', '', 'import "fmt"'));
  assert.equal(sscan.go, 'fmt.Sscan not supported yet');
  // 型引数を 2 つ以上書いた総称関数の値・パッケージの総称関数の値（本物は通す。台帳 XR-055）
  assert.match(fail('package main\n\nfunc P[K comparable, V any](k K, v V) {}\n\nfunc main() {\n\th := P[string, int]\n\t_ = h\n}\n').message, /型引数を 2 つ以上書いた総称関数.*まだ対応していません/);
  assert.match(fail(main('\tf := cmp.Compare[int]\n\t_ = f', '', 'import "cmp"')).message, /パッケージの総称関数を、呼び出さずに値として使うこと はまだ対応していません/);
  assert.match(fail(main('\tc := context.Background()\n\t_ = c', '', 'import "context"')).message, /パッケージ "context" はまだ対応していません/);
  // 未対応のパッケージ・型を引数に持つ関数の中で使った import を「使っていない」と先に言わない（台帳 XR-045）
  const io3 = 'import (\n\t"bufio"\n\t"fmt"\n\t"os"\n\n\t"example.com/x/textbox"\n)';
  const play = (t) => `func play(scr ${t}) {\n\tr := bufio.NewReader(os.Stdin)\n\tfmt.Println(r != nil, scr)\n}\n`;
  assert.match(fail(main('\tplay(nil)', play('*textbox.Screen'), io3)).message, /パッケージ "example\.com\/x\/textbox" はまだ対応していません/);
  assert.match(fail(main('\tplay(nil)', play('*strings.Replacer'), io3.replace('"example.com/x/textbox"', '"strings"'))).message, /型 strings\.Replacer はまだ対応していません/);
  assert.match(fail(main('\tvar c complex128\n\t_ = c')).message, /型 complex128 はまだ対応していません/);
  assert.match(fail(main('L:\n\tgoto L')).message, /goto はまだ対応していません/);
  // パッケージの型のメソッドは、呼ぶ形だけ（bufio.Scanner の Scan など）
  const bufio = 'import (\n\t"bufio"\n\t"os"\n)';
  assert.match(fail(main('\tsc := bufio.NewScanner(os.Stdin)\n\tf := sc.Scan\n\t_ = f', '', bufio)).message, /bufio\.Scanner のメソッドを呼ばずに使うこと.*まだ対応していません/);
  assert.match(fail(main('\tf := (*bufio.Scanner).Scan\n\t_ = f', '', 'import "bufio"')).message, /bufio\.Scanner のメソッドの式.*まだ対応していません/);
  // Scanner の区切り方は bufio の 4 つの関数だけ（関数リテラル・宣言した関数は検査で、変数に入れた関数は実行のときに断る）
  const split = 'func my(d []byte, e bool) (int, []byte, error) { return 0, nil, nil }\n';
  assert.match(fail(main('\tsc := bufio.NewScanner(os.Stdin)\n\tsc.Split(my)', split, bufio)).message, /Split に、bufio\.ScanLines.*以外の関数を渡すこと はまだ対応していません/);
  assert.match(fail(main('\tsc := bufio.NewScanner(os.Stdin)\n\tsc.Split(func(d []byte, e bool) (int, []byte, error) { return 0, nil, nil })', '', bufio)).message, /以外の関数を渡すこと はまだ対応していません/);
  const e = fail(main('\tsc := bufio.NewScanner(os.Stdin)\n\tf := my\n\tsc.Split(f)', split, bufio)) ?? runFail(main('\tsc := bufio.NewScanner(os.Stdin)\n\tf := my\n\tsc.Split(f)', split, bufio));
  assert.match(e.message, /以外の関数を渡すこと はまだ対応していません/);
  assert.equal(e.go, 'custom bufio.SplitFunc not supported yet');
  // NewScanner・NewReader が読めるのは os.Stdin と *strings.Reader だけ（自分で書いた io.Reader は実行のときに断る）
  const myReader = 'type R struct{}\n\nfunc (R) Read(p []byte) (int, error) { return 0, nil }\n';
  for (const call of ['bufio.NewScanner(R{})', 'bufio.NewReader(&R{})']) {
    const re = runFail(main(`\tr := ${call}\n\t_ = r`, myReader, 'import "bufio"'));
    assert.match(re.message, /os\.Stdin・strings\.NewReader 以外の io\.Reader を渡すこと はまだ対応していません/);
    assert.equal(re.go, 'custom io.Reader not supported yet');
  }
  assert.match(fail('package foo\n\nfunc main() {\n}\n').message, /パッケージの名前は main にします/);
  assert.match(fail(main('\ts := "\\q"\n\t_ = s')).message, /文字列の中の \\ の後の文字が正しくありません/);
  // main がない（本物はリンクのエラーで、./main.go:行:桁 の形でないので、比べるテストに入れられない）
  assert.match(fail('package main\n\nfunc f() {}\n').message, /main 関数（func main\(\) \{ … \}）がありません/);
});

test('NewReader で作っていない bufio.Reader を読むと止まる（本物は読み終わらずに止まらない）', () => {
  const e = runFail(main('\tvar r bufio.Reader\n\ts, _ := r.ReadString(10)\n\t_ = s', '', 'import "bufio"'));
  assert.match(e.message, /bufio\.NewReader で作っていない Reader は使えません/);
});

test('再帰が止まらないと、深くなりすぎたと説明して止まる（本物は 1 GB のスタックを使い切るまで時間がかかる）', () => {
  const e = runFail(main('\tf(0)', 'func f(n int) int {\n\treturn f(n+1) + 1\n}\n'));
  assert.match(e.message, /関数の呼び出しが深くなりすぎました/);
  assert.equal(e.exitCode, 2);
  assert.ok(e.partialTrace.length > 0);
});

test('深い再帰も動く（評価器はトランポリンなので JS のスタックがあふれない。ADR-005。前は 150〜270 段で止まった）', () => {
  // 上限は 3,000 段（MAX_CALL_DEPTH）。前の評価器は 150〜270 段で止まった
  const src = main('\tfmt.Println(sum(2900))', 'func sum(n int) int {\n\tif n == 0 {\n\t\treturn 0\n\t}\n\treturn n + sum(n-1)\n}\n', 'import "fmt"');
  const r = runGo(src);
  assert.equal(Buffer.from(r.stdout).toString(), '4206450\n');
  assert.equal(Math.max(...r.trace.map(e => e.callStack.length)), 2902);   // main + sum が 2901 段（記録は呼び出しの中）
});

test('トレース：どの enter も、同じノードの exit と matchIdx で互いを指す（記録を enter・exit に分けた所も。ADR-005）', () => {
  const src = main([
    '\tdefer fmt.Println("d")',
    '\tps := []*P{{1, 2}, {3, 4}}',
    '\tfor _, p := range ps {',
    '\t\tp.Move()',
    '\t\tvar s S = *p',
    '\t\tfmt.Println(s)',
    '\t}',
  ].join('\n'), 'type S interface{ String() string }\n\ntype P struct{ X, Y int }\n\nfunc (p *P) Move() { p.X++ }\n\nfunc (p P) String() string { return "p" }\n', 'import "fmt"');
  const { trace } = runGo(src);
  const types = new Set();
  trace.forEach((e, i) => {
    const m = trace[e.matchIdx];
    assert.ok(m && m.matchIdx === i && m.phase !== e.phase && m.nodeType === e.nodeType, `${i} ${e.phase} ${e.nodeType}`);
    assert.equal(e.phase === 'enter', e.matchIdx > i);
    types.add(e.nodeType);
  });
  for (const t of ['DeferredCall', 'LoopBinding', 'CompositeLiteral', 'MemberExpression']) assert.ok(types.has(t), t);
});

test('写しの共有：共有しないときと、イベントごとに同一性の形まで同じトレースになる（同じ配列を指す変数は同じ写し）', () => {
  const src = main([
    '\ta := []int{1, 2, 3, 4}',
    '\tb := a[1:3]',
    '\tp := &P{1, 2}',
    '\tq := p',
    '\tm := map[string]*P{"x": p}',
    '\tfor i := range b {',
    '\t\tb[i] *= 10',
    '\t\tq.X += walk(a, i)',
    '\t}',
    '\tb = append(b, 9)',
    '\tb = append(b, 8, 7)',
    '\tm["y"] = &P{q.X, 0}',
    '\tfmt.Println(a, b, *p, len(m))',
  ].join('\n'), 'type P struct{ X, Y int }\n\nfunc walk(s []int, n int) int {\n\tif n == 0 {\n\t\ts[0]++\n\t\treturn s[0]\n\t}\n\treturn walk(s, n-1) + 1\n}\n', 'import "fmt"');
  const a = runGo(src, { shareSnapshots: false }).trace, b = runGo(src).trace;
  assert.equal(a.length, b.length);
  a.forEach((e, i) => assert.equal(serializeEvent(b[i]), serializeEvent(e), `イベント ${i}（${e.phase} ${e.nodeType}）`));
});

test('写しの共有：深い再帰でも、外側のフレームの写しは前のイベントのものを使う（記録のメモリが深さの 2 乗にならない）', () => {
  const src = main('\tfmt.Println(sum(200))', 'func sum(n int) int {\n\tif n == 0 {\n\t\treturn 0\n\t}\n\treturn n + sum(n-1)\n}\n', 'import "fmt"');
  const { trace } = runGo(src);
  const frames = new Set(), stacks = new Set();
  for (const e of trace) { for (const f of e.frameEnvs) frames.add(f); stacks.add(e.callStack); }
  const total = trace.reduce((s, e) => s + e.frameEnvs.length, 0);
  // 共有しなければ total 個（約 50 万）。フレームの写しは呼び出しごとに数個だけになる
  assert.ok(frames.size < 2000, `フレームの写し ${frames.size} 個（イベント × フレーム ${total}）`);
  assert.ok(stacks.size < 1000, `コールスタックの写し ${stacks.size} 個`);
});

test('巨大なスライスは、大きすぎると説明して止まる（本物は動く。記録で画面が固まらないように。暫定の上限 2^20 個）', () => {
  assert.match(runFail(main('\ts := make([]int, 2000000)\n\t_ = s')).message, /スライスが大きすぎます（要素 2000000 個/);
  assert.match(runFail(main('\ts := make([]int, 1<<20)\n\ts = append(s, 1)')).message, /スライスが大きすぎます（要素 \d+ 個/);
  assert.match(runFail(main('\tb := []byte(strings.Repeat("a", 1100000))\n\t_ = b', '', 'import "strings"')).message, /スライスが大きすぎます/);
});

test('同じプログラムは何度実行しても同じ出力（ポインタの見かけのアドレスも実行ごとに振り直す）', () => {
  const src = main('\tx := 1\n\tfmt.Println(&x)', '', 'import "fmt"');
  assert.equal(Buffer.from(runGo(src).stdout).toString(), Buffer.from(runGo(src).stdout).toString());
});

test('書き込みの追跡：外側のフレームの変数が内側から変わる形をすべて含めて、追跡しないときと同じトレースになる', () => {
  // 内側の関数から、外側のフレームの変数（ポインタ・スライス・map・構造体・クロージャ）を書き換える
  const src = main([
    '\tx := 1',
    '\ts := []int{1, 2, 3}',
    '\tm := map[string]int{"a": 1}',
    '\tp := &P{1, 2}',
    '\tarr := [3]int{3, 1, 2}',
    '\tvar n int',
    '\tcount := 0',
    '\tinc := func() { count++ }',
    '\tdeep(3, &x, s, m, p, &arr, inc)',
    '\tn = 42',
    '\tt := s[:1]',
    '\tt = append(t, 9)',
    '\tcopy(s[1:], []int{7})',
    '\tsort.Ints(s)',
    '\tclear(m)',
    '\tdefer func() { recover(); x = 100 }()',
    '\tfmt.Println(x, s, len(m), *p, arr, n, count, t)',
    '\tpanic("x")',
  ].join('\n'), [
    'type P struct{ X, Y int }',
    '',
    'func deep(k int, px *int, s []int, m map[string]int, p *P, arr *[3]int, inc func()) {',
    '\tif k == 0 {',
    '\t\t*px += 10',
    '\t\ts[0] = 50',
    '\t\tm["b"] = 2',
    '\t\tdelete(m, "a")',
    '\t\tp.X = 7',
    '\t\t*p = P{8, 9}',
    '\t\tarr[0] = 0',
    '\t\tq := &s[1]',
    '\t\t*q = 60',
    '\t\tr := &p.Y',
    '\t\t*r = 70',
    '\t\tinc()',
    '\t\treturn',
    '\t}',
    '\tlocal := k',
    '\tdeep(k-1, px, s, m, p, arr, inc)',
    '\tlocal++',
    '\t_ = local',
    '}',
    '',
  ].join('\n'), 'import (\n\t"fmt"\n\t"sort"\n)');
  const a = runGo(src, { trackWrites: false });
  const b = runGo(src);
  assert.equal(b.trace.length, a.trace.length);
  a.trace.forEach((e, i) => assert.equal(serializeEvent(b.trace[i]), serializeEvent(e), `イベント ${i}（${e.phase} ${e.nodeType} ${e.loc.line} 行）`));
  // fmt.Scan も、ポインタの先の変数（外側のフレームのスコープ）に書く
  const scan = main('\tvar n int\n\tread(&n)\n\tfmt.Println(n)', 'func read(p *int) {\n\tfmt.Scan(p)\n}\n', 'import "fmt"');
  const c = runGo(scan, { stdin: '5\n', trackWrites: false }), d = runGo(scan, { stdin: '5\n' });
  c.trace.forEach((e, i) => assert.equal(serializeEvent(d.trace[i]), serializeEvent(e), `Scan のイベント ${i}`));
});

test('書き込みの追跡：流れ（ゴルーチン・iter.Pull）のあるサンプル・テストの例すべてで、追跡あり・なしのトレースが同一性の形まで同じ（止まっている流れのスタックの写し flowFrames も。台帳 XR-039）', () => {
  const dirs = [new URL('../samples/go/', import.meta.url), new URL('./cases/', import.meta.url)];
  const tr = (src, stdin, o) => { try { return runGo(src, { stdin, ...o }).trace; } catch (e) { return e.trace ?? null; } };
  let n = 0;
  for (const d of dirs) {
    for (const f of readdirSync(d).filter(f => f.endsWith('.go'))) {
      const src = readFileSync(new URL(f, d), 'utf8');
      if (!/\bgo [\w(]|iter\.Pull/.test(src)) continue;
      const sp = new URL(f.replace(/\.go$/, '.stdin'), d);
      const stdin = existsSync(sp) ? readFileSync(sp, 'utf8') : '';
      const a = tr(src, stdin, { trackWrites: false }), b = tr(src, stdin, {});
      if (!a || !b) continue;
      n++;
      assert.equal(b.length, a.length, f);
      a.forEach((e, i) => assert.equal(serializeEvent(b[i]), serializeEvent(e), `${f} のイベント ${i}（${e.phase} ${e.nodeType} ${e.loc.line} 行）`));
    }
  }
  assert.ok(n >= 30, `比べたのは ${n} 本`);
});

test('書き込みの追跡：深い再帰でも、外側のフレームを毎回は写さない（記録の時間が深さの 2 乗にならない）', async () => {
  const { Scope } = await import('js-interpreter/core');
  const src = main('\tfmt.Println(sum(300))', 'func sum(n int) int {\n\tif n == 0 {\n\t\treturn 0\n\t}\n\treturn n + sum(n-1)\n}\n', 'import "fmt"');
  const orig = Scope.prototype.snapshotFrom;
  let calls = 0;
  Scope.prototype.snapshotFrom = function (...a) { calls++; return orig.apply(this, a); };
  try {
    const { trace } = runGo(src);
    // 追跡しなければ、イベント × 深さ（約 120 万回）。追跡すれば、イベントごとに一番内側の 1〜2 回
    assert.ok(calls < trace.length * 3, `フレームを写した回数 ${calls}（イベント ${trace.length}）`);
  } finally { Scope.prototype.snapshotFrom = orig; }
});

test('書き込みの追跡：1 つのイベントの間に書き込んだスコープが多すぎたら、全部のフレームを写し直す', async () => {
  const { Scope } = await import('js-interpreter/core');
  const { TrackingRecorder, TrackedMap } = await import('js-interpreter/core');
  const scope = (parent) => { const s = new Scope(parent, 'function'); s.bindings = new TrackedMap(s); return s; };
  const rec = new TrackingRecorder(0);
  const g = scope(null);
  const frames = [];
  let outer = g;
  const ev = (env) => rec.record({ type: 'E', loc: { line: 1, column: 1 } }, env, 0, 0, () => 0);
  for (let i = 0; i < 5; i++) {
    const f = scope(g);
    f.define('n', i);
    rec.record({ type: 'Call', loc: { line: 1, column: 1 } }, outer, 0, i, () => { rec.pushFrame({ name: 'f' }, f); return 0; });
    frames.push(f);
    outer = f;
  }
  ev(outer); ev(outer);
  const orig = Scope.prototype.snapshotFrom;
  let calls = 0;
  Scope.prototype.snapshotFrom = function (...a) { calls++; return orig.apply(this, a); };
  try {
    ev(outer);
    assert.equal(calls, 2, '書き込みがなければ、一番内側だけ（enter と exit で 2 回）');
    calls = 0;
    for (let i = 0; i < 70; i++) scope(g).define('x', i);   // どのフレームでもないスコープへの書き込みが 70 個
    ev(outer);
    assert.equal(calls, 5 + 1, '多すぎたら、enter で全部のフレームを写し直す（exit は一番内側だけ）');
  } finally { Scope.prototype.snapshotFrom = orig; }
});

test('記録のイベントが最大ステップ数に届くと止まる（終わらないループ）', () => {
  let e = null;
  try { runGo(main('\tfor {\n\t}'), { maxSteps: 1000 }); } catch (x) { e = x; }
  assert.match(e?.message ?? '', /最大ステップ数 1,000 を超えた/);
  assert.equal(e.partialTrace.length > 0, true);
});

test('駆動役：子のジェネレーターを配列に積むので、入れ子が 10 万段でも JS のスタックを使わない。例外は親の try に届く', () => {
  function* down(n) { return n === 0 ? 0 : 1 + (yield down(n - 1)); }
  assert.equal(drive(down(100_000)), 100_000);
  function* thrower(n) { if (n === 0) throw new Error('底'); return yield thrower(n - 1); }
  function* catcher() { try { return yield thrower(50_000); } catch (e) { return `受けた：${e.message}`; } finally { yield 'tick'; } }
  assert.equal(drive(catcher()), '受けた：底');
  assert.throws(() => drive(thrower(10)), /底/);
});

test('トレース：range の各回は LoopBinding、当てはまった case は CaseMatch、defer の呼び出しは DeferredCall', () => {
  const dbg = new GoDebugger(main('\tdefer fmt.Println("d")\n\tfor i, v := range []int{5, 6} {\n\t\tswitch v {\n\t\tcase 6:\n\t\t\tfmt.Println(i)\n\t\t}\n\t}', '', 'import "fmt"'));
  const types = dbg.trace.filter(e => e.phase === 'exit').map(e => e.nodeType);
  assert.equal(types.filter(t => t === 'LoopBinding').length, 2);
  assert.equal(types.filter(t => t === 'CaseMatch').length, 1);
  assert.equal(types.filter(t => t === 'DeferredCall').length, 1);
  // 人のステップは各回の LoopBinding で止まる
  const stops = [];
  while (!dbg.humanStep().done) stops.push(dbg.getCurrentEvent().nodeType);
  assert.ok(stops.filter(t => t === 'LoopBinding').length === 2, stops.join(' '));
  assert.equal(dbg.exitCode, 0);
});

test('字句：構文エラーの説明に使う書き方と、リテラルの値', () => {
  const toks = tokenize('x := `a`\n/* c\n */ y // z\n$');
  assert.deepEqual(toks.map(t => describeToken(t)), ['name x', ':=', 'literal `a`', 'newline', 'name y', 'newline', '$', 'EOF']);
  assert.deepEqual(unquote('"\\u00e9\\U0001F600\\101"'), { ok: true, bytes: '\xc3\xa9\xf0\x9f\x98\x80A' });
  assert.equal(unquote('"\\z"').ok, false);
  assert.equal(runeValue("'\\u00e9'"), 0xe9);
  assert.equal(runeValue("'\\n'"), 10);
  assert.equal(runeValue("'\\z'"), null);
  assert.equal(parseFloatLiteral('0x1.8p1'), 3);
});

test('正確な定数（Rat）と、割り当ての大きさの区分（大きい割り当てはページの単位）', () => {
  assert.equal(Rat.parse('0x1.8p1').toNumber(), 3);
  assert.equal(Rat.from(0.5).add(Rat.from(0.25)).toNumber(), 0.75);
  assert.equal(Rat.parse('1e400').div(Rat.parse('1e399')).toNumber(), 10);
  assert.equal(roundupsize(40000, true), 40960);
});

test('%w を fmt.Errorf の外で使うと %!w(型=&{…})。包んだ error はアドレスで書く（本物のアドレスは実行ごとに違うので、ここで形を確かめる）', () => {
  const r = runGo(main([
    '\te := fmt.Errorf("a: %w", errors.New("x"))',
    '\tvar n error',
    '\tfmt.Println(fmt.Sprintf("%w", e))',
    '\tfmt.Println(fmt.Sprintf("%w", fmt.Errorf("b %w %w", e, e)))',
    '\tfmt.Println(fmt.Sprintf("%w", fmt.Errorf("c %w", n)))',
  ].join('\n'), '', 'import (\n\t"errors"\n\t"fmt"\n)'));
  assert.match(Buffer.from(r.stdout).toString(), /^%!w\(\*fmt\.wrapError=&\{a: x 0x[0-9a-f]+\}\)\n%!w\(\*fmt\.wrapErrors=&\{b a: x a: x \[(0x[0-9a-f]+) \1\]\}\)\n%!w\(\*fmt\.wrapError=&\{c %!w\(<nil>\) <nil>\}\)\n$/);
});

test('メソッドの型だけが違うとき、本物と同じく続きの行に have・want を書く（引数の名前は書かない。P2-028）', () => {
  const pre = 'type Shape interface{ Scale(f float64) float64 }\ntype Sq struct{}\nfunc (q Sq) Scale(f int) float64 { return 0 }\n';
  let e = null;
  try { check(parse(main('\tvar s Shape = Sq{}\n\t_ = s', pre))); } catch (err) { e = err; }
  assert.equal(e.go.split('\n').slice(1).join('\n'), '\t\thave Scale(int) float64\n\t\twant Scale(float64) float64');
  assert.match(e.message, /Sq のメソッド Scale の型が func\(f int\) float64 で、求められる func\(f float64\) float64 と違うので、Shape の場所に入れられません/);
});

test('defer の中のパニックは本物と同じく古い順に並べ、recover したものに [recovered]、同じ値なら [recovered, repanicked]（tests/cases/83〜85 の 2 行目から先）', async () => {
  const { messageToEnglish } = await import('../src/engine/messages-en.js');
  const fmt = 'import "fmt"';
  const goErr = (x) => x.cause ?? x;
  // 別の値：古い順に、2 つ目からタブを付ける。recover した defer が戻った後のパニックはつながない
  let e = goErr(runFail(main('\tdefer func() { r := recover(); panic(fmt.Sprint(r)) }()\n\tdefer func() { panic("second") }()\n\tdefer func() { recover() }()\n\tpanic("first")', '', fmt)));
  assert.equal(e.go, 'panic: second [recovered]\n\tpanic: second');
  assert.equal(messageToEnglish(e.message), 'Runtime error (line 5): panic: second [recovered]\n\tpanic: second');
  // recover しないまま defer で別の値
  e = goErr(runFail(main('\tdefer func() { panic("second") }()\n\tpanic("first")')));
  assert.equal(e.go, 'panic: first\n\tpanic: second');
  // defer の中の defer のパニック：内側でつないだ連鎖の先に、外側で走っていたパニックをつなぐ
  e = goErr(runFail(main('\tdefer func() {\n\t\tdefer func() { panic("b") }()\n\t\tpanic("a")\n\t}()\n\tpanic("first")')));
  assert.equal(e.go, 'panic: first\n\tpanic: a\n\tpanic: b');
  // 同じ値：古い方を省く（recover していなければ印なし）。signal の行は最後に 1 回
  e = goErr(runFail(main('\tdefer func() { panic(err) }()\n\tpanic(err)', 'var err = fmt.Errorf("same")', fmt)));
  assert.equal(e.go, 'panic: same');
  e = goErr(runFail(main('\tdefer func() { recover(); panic("other") }()\n\tvar p *int\n\t*p = 1')));
  assert.equal(e.go, 'panic: runtime error: invalid memory address or nil pointer dereference [recovered]\n\tpanic: other\n[signal SIGSEGV: segmentation violation]');
  // 呼び出しをまたいで 2 回 recover して同じ値で panic しても 1 行
  e = goErr(runFail(main('\tdefer func() { panic(recover()) }()\n\tf()', 'func f() {\n\tdefer func() { panic(recover()) }()\n\tpanic(1)\n}')));
  assert.equal(e.go, 'panic: 1 [recovered, repanicked]');
});

// ── 実行の流れ（ADR-008・ADR-009。Phase 7 の土台） ──
test('流れ：ゴルーチンがなければ、イベントに flow・flows を書かない（ほかの言語・今のプログラムの画面は変わらない）', () => {
  const { trace } = runGo('package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println(1)\n}\n');
  assert.ok(trace.every(e => !('flow' in e) && !('flows' in e)));
});

test('流れ：go 文の後のイベントは、動いている流れの番号と、全部の流れ（状態・止まっている行・コールスタック）を持つ', () => {
  const src = 'package main\n\nimport "runtime"\n\nfunc work(n int) {\n\tn++\n}\n\nfunc main() {\n\tgo work(1)\n\truntime.Gosched()\n}\n';
  const { trace } = runGo(src);
  const inWork = trace.find(e => e.flow === 2);
  assert.ok(inWork, 'ゴルーチン 2 のイベントがある');
  assert.deepEqual(inWork.callStack.map(f => f.name), ['work']);
  const [main, g2] = inWork.flows;
  assert.deepEqual([main.id, main.name, main.kind, main.state], [1, 'main', 'main', 'runnable']);
  assert.equal(main.loc.line, 11);                                   // Gosched の行で止まっている
  assert.deepEqual(main.callStack.map(f => f.name), ['main']);
  assert.deepEqual([g2.id, g2.name, g2.kind, g2.state, g2.callStack, g2.createdAt.line], [2, 'work', 'goroutine', 'running', null, 10]);
  // main に戻った後：ゴルーチン 2 は終わっている
  const back = trace.findLast(e => e.flow === 1);
  assert.equal(back.flows[1].state, 'done');
  // 切り替わりのない間は、同じ flows の配列を使い回す（記録のメモリを増やさない）
  const run = trace.filter(e => e.flow === 2);
  assert.ok(run.every(e => e.flows === run[0].flows));
});

// スケジューラーを直接動かす（チャネルはまだないので、待つ・起こすを偽のゴルーチンで。ADR-009 の 1）
test('スケジューラー：待ったゴルーチンは、起こされると次に動く席に入る。誰も動けなければデッドロック', () => {
  const log = [];
  const flows = [];
  const rec = { addFlow: g => flows.push(g.id), updateFlow: () => {}, switchFlow: (g) => log.push(`→${g.id}`), trace: [] };
  const s = new Scheduler(rec);
  let waiter = null;
  function* sleeper() { log.push('sleep'); waiter = s.cur; waiter.wait = 'chan receive'; const v = yield BLOCK; log.push(`woke ${v}`); }
  function* waker() { log.push('wake'); s.ready(waiter, 42); log.push('waker goes on'); }
  function* main() { s.spawn(waker(), { name: 'waker', kind: 'goroutine' }); s.spawn(sleeper(), { name: 'sleeper', kind: 'goroutine' }); yield GOSCHED; log.push('main again'); return 7; }
  assert.equal(s.run(main(), { name: 'main', kind: 'main' }, () => new Error('deadlock')), 7);
  // 後に作った sleeper が次に動く席（waker は自分の列、Gosched の main は全体の列）。sleeper が待つと waker、
  // 起こされた sleeper は次に動く席に入り、waker が終わるとすぐ動く（全体の列の main より先）
  assert.deepEqual(log, ['→1', '→3', 'sleep', '→2', 'wake', 'waker goes on', '→3', 'woke 42', '→1', 'main again']);
  assert.deepEqual(flows, [1, 2, 3]);

  const s2 = new Scheduler(rec);
  function* stuck() { s2.cur.wait = 'chan receive'; yield BLOCK; }
  const err = (() => { try { s2.run(stuck(), { name: 'main', kind: 'main' }, (sc) => new Error(`deadlock: ${sc.waiting.map(g => g.wait)}`)); } catch (e) { return e; } })();
  assert.equal(err.message, 'deadlock: chan receive');
});

test('スケジューラー：数が 61 の倍数のときは全体の列を先に見る。次に動く席から選んだときは数えない（本物の schedule() の公平さ）', () => {
  const order = [];
  const s = new Scheduler({});
  // main は Gosched で全体の列へ。自分の列には 70 個のゴルーチン。全体の列を見ないなら、main は 70 個の後
  function* one(i) { order.push(i); }
  function* main() { for (let i = 0; i < 70; i++) s.spawn(one(i), { name: 'g', kind: 'goroutine' }); yield GOSCHED; order.push('main'); return order.indexOf('main'); }
  // 次に動く席の 1 個（数えない）と、自分の列の 55 個（数は 6 → 61）の後に、全体の列の main。
  // 本物（GOMAXPROCS=1）も "main after 56"（実行ごとに 1 ずれることがあるので、本物と比べる例にはしない）
  assert.equal(s.run(main(), { name: 'main', kind: 'main' }, () => new Error('deadlock')), 56);
});

test('流れ：go の後にパッケージの関数（go fmt.Println）も、新しいゴルーチンで動く。デッドロックは本物の文面', () => {
  const { stdout, trace } = runGo('package main\n\nimport (\n\t"fmt"\n\t"runtime"\n)\n\nfunc main() {\n\tgo fmt.Println("hi")\n\truntime.Gosched()\n}\n');
  assert.equal(Buffer.from(stdout).toString(), 'hi\n');
  assert.equal(trace.find(e => e.flows)?.flows[1].name, 'fmt.Println');
});

test('デッドロック：本物と同じ文面（fatal error: all goroutines are asleep - deadlock! と、待っているゴルーチンの一覧）', async () => {
  const { deadlock } = await import('../src/engine/interpreter.js');
  const p = deadlock({
    waiting: [{ id: 1, kind: 'main', wait: 'chan receive' }, { id: 2, kind: 'goroutine', name: 'main.func1', wait: 'chan send' }],
    recorder: { trace: [{ loc: { line: 9, column: 2 } }] },
  });
  assert.equal(p.fatal, true);
  assert.equal(p.loc.line, 9);
  assert.match(p.message, /デッドロック/);
  assert.equal(p.go, 'fatal error: all goroutines are asleep - deadlock!\n\ngoroutine 1 [chan receive]:\nmain.main()\n\ngoroutine 2 [chan send]:\nmain.main.func1()');
});

test('スケジューラー：Gosched は全体の列へ。後から自分の列に入ったゴルーチンが先に動く（本物の goschedImpl → globrunqput）', () => {
  const order = [];
  const s = new Scheduler({});
  function* named(n) { order.push(n); }
  // X は Y・Z を作る。Z が次に動く席、Y は自分の列へ押し出される。Gosched した main は全体の列なので、Y の後
  function* x() { order.push('X'); s.spawn(named('Y'), { name: 'Y', kind: 'goroutine' }); s.spawn(named('Z'), { name: 'Z', kind: 'goroutine' }); }
  function* main() { s.spawn(x(), { name: 'X', kind: 'goroutine' }); yield GOSCHED; order.push('main'); }
  s.run(main(), { name: 'main', kind: 'main' }, () => new Error('deadlock'));
  assert.deepEqual(order, ['X', 'Z', 'Y', 'main']);
});


test('select：準備のできた case が 2 つ以上なら、決まった種の乱数で選ぶ（同じプログラムはいつも同じ出力。両方とも選ばれる）', () => {
  const src = 'package main\n\nimport "fmt"\n\nfunc main() {\n\ta := make(chan int, 1)\n\tb := make(chan int, 1)\n\ts := ""\n\tfor i := 0; i < 16; i++ {\n'
    + '\t\ta <- 1\n\t\tb <- 2\n\t\tselect {\n\t\tcase <-a:\n\t\t\ts += "a"\n\t\t\t<-b\n\t\tcase <-b:\n\t\t\ts += "b"\n\t\t\t<-a\n\t\t}\n\t}\n\tfmt.Println(s)\n}\n';
  const out = () => Buffer.from(runGo(src).stdout).toString();
  const first = out();
  assert.equal(out(), first);
  assert.match(first, /a/);
  assert.match(first, /b/);
  assert.equal(first.trim().length, 16);
});

test('仮の時計：全員が止まったら、いちばん早いタイマーまで進める。同じ時刻のタイマーは作った順に鳴らし、後に起きたものが次に動く席へ', () => {
  const order = [];
  const s = new Scheduler({});
  const sleep = (g, d) => { s.addTimer(d, () => s.ready(g)); g.state = 'waiting'; };
  function* w(n, d) { sleep(s.cur, d); yield BLOCK; order.push(`${n}@${s.now}`); }
  function* main() {
    s.spawn(w('late', 30), { name: 'late', kind: 'goroutine' });
    s.spawn(w('x', 10), { name: 'x', kind: 'goroutine' });
    s.spawn(w('y', 10), { name: 'y', kind: 'goroutine' });
    sleep(s.cur, 50);
    yield BLOCK;
    order.push(`main@${s.now}`);
  }
  s.run(main(), { name: 'main', kind: 'main' }, () => new Error('deadlock'));
  // 最後に作った y が先に動いて先に眠る（タイマーも先）。y・x の順に鳴らすと、後に起きた x が次に動く席に入って先に動く
  assert.deepEqual(order, ['x@10', 'y@10', 'late@30', 'main@50']);
  // タイマーもなければデッドロック
  function* stuck() { yield BLOCK; }
  assert.throws(() => new Scheduler({}).run(stuck(), { name: 'main', kind: 'main' }, () => new Error('deadlock')), /deadlock/);
});

// ── range で回す関数（ADR-010 の 1。P8-002） ──
test('range で回す関数：本体のフレームの名前は本物と同じ（main-range1・入れ子・メソッド・関数リテラルの中・本体の中の関数リテラル）', () => {
  // 本物の runtime.FuncForPC の名前（main. を除く）を、Go 1.27 で確かめた
  const src = `package main

func Count(n int) func(func(int) bool) {
	return func(yield func(int) bool) {
		for i := 0; i < n; i++ {
			if !yield(i) {
				return
			}
		}
	}
}

type T struct{}

func (t *T) M() {
	for x := range Count(1) {
		_ = x
	}
}

func (t T) V() {
	for range Count(1) {
	}
}

func main() {
	f0 := func() {}
	f0()
	for x := range Count(1) {
		_ = x
		g := func() {}
		g()
		for y := range Count(1) {
			_ = y
			h := func() {}
			h()
		}
		for range Count(1) {
		}
	}
	f1 := func() {
		for range Count(1) {
		}
	}
	f1()
	for range Count(1) {
	}
	var t T
	t.M()
	t.V()
}
`;
  const { trace } = runGo(src);
  const names = new Set(trace.flatMap(e => e.callStack.map(f => f.name)));
  for (const n of ['main.func1', 'main-range1', 'main-range1.func1', 'main-range1-range1', 'main-range1-range1.1', 'main-range1-range2',
    'main.func2', 'main.func2-range1', 'main-range2', '(*T).M-range1', 'T.V-range1', 'Count.func1']) assert.ok(names.has(n), `${n} がない：${[...names]}`);
  // 本体のフレームは、イテレーター（Count.func1）から呼ばれる。各回の最初に LoopBinding を記録する
  const b = trace.find(e => e.nodeType === 'LoopBinding' && e.callStack.at(-1)?.name === 'main-range1');
  assert.deepEqual(b.callStack.map(f => f.name), ['main', 'Count.func1', 'main-range1']);
});

test('iter.Pull のデッドロックの一覧：コルーチンは本物と同じ状態 [coroutine] と、利用者の関数（main.Count・main.main.func1）（P8-009）', () => {
  const goOf = (file) => {
    try { runGo(readFileSync(new URL(`./cases/${file}`, import.meta.url), 'utf8')); } catch (e) { return e.cause?.go; }
    return null;
  };
  // 一時停止中のコルーチン（yield で止まった Count）と、チャネルで待つ main
  assert.equal(goOf('154_iter_pull_deadlock_paused.go'),
    'fatal error: all goroutines are asleep - deadlock!\n\ngoroutine 1 [chan receive]:\nmain.main()\n\ngoroutine 2 [coroutine]:\nmain.Count()');
  // next() で手渡したまま（main が [coroutine]）、コルーチンがチャネルで待つ
  assert.equal(goOf('155_iter_pull_deadlock_in_seq.go'),
    'fatal error: all goroutines are asleep - deadlock!\n\ngoroutine 1 [coroutine]:\nmain.main()\n\ngoroutine 2 [chan receive]:\nmain.main.func1()');
});

test('iter.Pull：yield を next の前にもう一度呼んだ panic の位置は、yield を呼んだ所（P8-009）', () => {
  const src = readFileSync(new URL('./cases/151_iter_pull_yield_again.go', import.meta.url), 'utf8');
  const e = (() => { try { runGo(src); } catch (x) { return x; } })();
  assert.equal(e.cause.go.split('\n')[0], 'panic: iter.Pull: yield called again before next');
  assert.equal(e.cause.loc.line, 21);
});

test('iter.Pull（ADR-010 の 2・XR-027・XR-039）：yield で止まっているコルーチンは、flowFrames にフレームの変数を持つ。動いている間・終わった後は持たない。next・stop は coroId で流れを指す', () => {
  const src = 'package main\n\nimport (\n\t"fmt"\n\t"iter"\n)\n\nfunc gen(yield func(int) bool) {\n\tfor n := 1; n <= 2; n++ {\n\t\tsq := n * n\n\t\tif !yield(sq) {\n\t\t\treturn\n\t\t}\n\t}\n}\n\nfunc main() {\n\tnext, stop := iter.Pull(gen)\n\tv, _ := next()\n\tw, _ := next()\n\tstop()\n\tfmt.Println(v, w)\n}\n';
  const { trace } = runGo(src);
  const coroOf = (ev) => ev.flows?.find(f => f.kind === 'generator');
  const framesOf = (ev) => ev.flowFrames?.[coroOf(ev)?.id];
  const paused = trace.filter(ev => ev.flow === 1 && framesOf(ev)).map(ev => { const { n, sq, yield: y } = framesOf(ev)[0]; return `${n} ${sq} ${y?.name}`; });
  assert.deepEqual([...new Set(paused)], ['1 1 iter.Pull[...].func1.1', '2 4 iter.Pull[...].func1.1']);
  assert.ok(trace.every(ev => !coroOf(ev)?.vars), 'flowFrames があるのに vars も作った');
  assert.ok(trace.filter(ev => coroOf(ev) && ev.flow === coroOf(ev).id).every(ev => !framesOf(ev)), '動いている間に flowFrames に入っている');
  assert.ok(!framesOf(trace.at(-1)), '終わった後に flowFrames に入っている');
  const next = trace.at(-2).frameEnvs[0].next;
  assert.equal(next.name, 'iter.Pull[...].func2');
  assert.equal(next.coroId, coroOf(trace.at(-1)).id);
  assert.ok(!Object.keys(next).includes('coroId'));   // 列挙しない（トレースの比べに出ない）
});

test('チャネル（XR-027）：受信の次のイベントの comm に、受け取った値を送った流れと時点。直接の手渡し・バッファ・待っていた送り手・select・time.After（送り手なし）', () => {
  const src = 'package main\n\nimport (\n\t"fmt"\n\t"time"\n)\n\nfunc main() {\n\tch := make(chan int)\n\tbuf := make(chan int, 2)\n\tgo func() {\n\t\tch <- 1\n\t\tbuf <- 2\n\t\tbuf <- 3\n\t\tbuf <- 4\n\t}()\n\ta := <-ch\n\ttime.Sleep(1)\n\tb := <-buf\n\tvar c int\n\tselect {\n\tcase c = <-buf:\n\t}\n\td := <-buf\n\t<-time.After(1)\n\tfmt.Println(a, b, c, d)\n}\n';
  const { trace, stdout } = runGo(src);
  assert.equal(Buffer.from(stdout).toString(), '1 2 3 4\n');
  const comms = trace.map((ev, i) => [ev, i]).filter(([ev]) => ev.comm).map(([ev, i]) => ({
    recvLine: ev.loc.line, recvFlow: ev.flow, sendFlow: ev.comm.flow, sendLine: trace[ev.comm.step].loc.line, before: ev.comm.step < i,
  }));
  // time.After の受信には送り手がいないので comm を付けない
  assert.deepEqual(comms.map(c => [c.sendLine, c.recvLine]), [[12, 17], [13, 19], [14, 22], [15, 24]]);
  assert.ok(comms.every(c => c.sendFlow === 2 && c.recvFlow === 1 && c.before), JSON.stringify(comms));
});

test('型引数を 1 つ書いた総称関数の値 f := Max[int]（台帳 XR-055）：その型の写しを関数の値にする。コールスタックの名前は Max[int]', () => {
  const src = 'package main\n\nfunc Max[T int | float64](a, b T) T {\n\tif a > b {\n\t\treturn a\n\t}\n\treturn b\n}\n\nfunc main() {\n\tf := Max[float64]\n\tprintln(f(1.5, 2))\n}\n';
  const r = runGo(src);
  assert.equal(r.stderr, '2\n');
  assert.ok(r.trace.some(ev => ev.callStack.at(-1)?.name === 'Max[float64]'));
  assert.match(fail(src.replace('Max[float64]', 'Max[string]')).go, /^string does not satisfy int \| float64/);
  assert.equal(fail(src.replace('Max[float64]', 'Max[1]')).go, '1 is not a type');
  // 型引数の一部だけを書いた値（代入の先の型から残りを決める形は本物で通ることがある）は「まだ」
  assert.match(fail('package main\n\nfunc P[K comparable, V any](k K, v V) {}\n\nfunc main() {\n\th := P[string]\n\t_ = h\n}\n').message, /型引数の一部だけを書いた総称関数の値 はまだ対応していません/);
});

test('ゼロ値の strconv.NumError の Error()：Err が nil なので、本物と同じく nil の参照の panic（内部エラーにしない。ADR-012 の追記）', () => {
  const e = runFail('package main\n\nimport "strconv"\n\nfunc main() {\n\tvar z strconv.NumError\n\t_ = z.Error()\n}\n');
  assert.equal(e.cause.kind, 'nil');
  assert.match(e.cause.go, /^panic: runtime error: invalid memory address or nil pointer dereference/);
});

// ── container/heap（ADR-013） ──
const HEAP = 'type H []int\n\nfunc (h H) Len() int           { return len(h) }\nfunc (h H) Less(i, j int) bool { return h[i] < h[j] }\nfunc (h H) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }\nfunc (h *H) Push(x any)        { *h = append(*h, x.(int)) }\nfunc (h *H) Pop() any {\n\told := *h\n\tx := old[len(old)-1]\n\t*h = old[:len(old)-1]\n\treturn x\n}\n';
const heapOut = (body) => Buffer.from(runGo(main(body, HEAP, 'import (\n\t"container/heap"\n\t"fmt"\n)')).stdout).toString();

test('container/heap：Init・Push・Pop・Remove・Fix は本物と同じ並び（goheap.js の上り・下り）', () => {
  assert.equal(heapOut('\th := &H{9, 4, 7, 1, 8, 2}\n\theap.Init(h)\n\tfmt.Println(*h)\n\theap.Push(h, 0)\n\tfmt.Println(*h)\n\tfmt.Println(heap.Pop(h), *h)'),
    '[1 4 2 9 8 7]\n[0 4 1 9 8 7 2]\n0 [1 4 2 9 8 7]\n');
  assert.equal(heapOut('\th := &H{1, 3, 2, 7, 4, 5, 6}\n\tfmt.Println(heap.Remove(h, 1), *h)\n\tfmt.Println(heap.Remove(h, 5), *h)\n\t(*h)[0] = 10\n\theap.Fix(h, 0)\n\tfmt.Println(*h)\n\t(*h)[4] = 0\n\theap.Fix(h, 4)\n\tfmt.Println(*h)'),
    '3 [1 4 2 7 6 5]\n5 [1 4 2 7 6]\n[2 4 10 7 6]\n[0 2 10 7 4]\n');
});

test('container/heap：nil の heap.Interface は nil の参照の panic', () => {
  const e = runFail(main('\tvar h heap.Interface\n\theap.Init(h)', '', 'import "container/heap"'));
  assert.equal(e.cause.kind, 'nil');
});

// ── container/list（ADR-015） ──
const LIST_IMPORTS = 'import (\n\t"container/list"\n\t"fmt"\n)';
const listOut = (body, pre = '') => Buffer.from(runGo(main(body, pre, LIST_IMPORTS)).stdout).toString();

test('container/list：ゼロ値の Element を Remove すると、何もせず Value を返す。構造体のフィールドのゼロ値の List もそのまま使える', () => {
  assert.equal(listOut('\tl := list.New()\n\tfmt.Println(l.Remove(&list.Element{Value: 5}), l.Len())'), '5 0\n');
  assert.equal(listOut('\tvar q Queue\n\tq.items.PushBack("a")\n\tq.items.PushFront("b")\n\tfmt.Println(q.items.Len(), q.items.Front().Value, q.items.Back().Prev().Value)',
    'type Queue struct {\n\titems list.List\n}\n'), '2 b b\n');
});

test('container/list：nil の要素を渡す・nil のリストのゼロ値の要素を Remove すると、本物と同じ nil の参照の panic', () => {
  for (const body of ['\tl := list.New()\n\tl.Remove(nil)', '\tl := list.New()\n\tl.MoveToFront(nil)', '\tl := list.New()\n\tl.InsertBefore(1, nil)',
    '\tvar l *list.List\n\tl.Remove(&list.Element{})', '\tvar e *list.Element\n\t_ = e.Next()', '\tl := list.New()\n\tl.PushBackList(nil)']) {
    const e = runFail(main(`${body}\n\tfmt.Println()`, '', LIST_IMPORTS));
    assert.equal(e.cause.kind, 'nil', body);
    assert.match(e.cause.go, /^panic: runtime error: invalid memory address or nil pointer dereference/, body);
  }
});

test('container/list：すぐ前にある要素の MoveBefore・すぐ後ろにある要素の MoveAfter は、何も変えない（本物の move の e == at）', () => {
  assert.equal(listOut('\tl := list.New()\n\ta := l.PushBack("a")\n\tb := l.PushBack("b")\n\tl.PushBack("c")\n\tl.MoveBefore(a, b)\n\tl.MoveAfter(b, a)\n\tfor e := l.Front(); e != nil; e = e.Next() {\n\t\tfmt.Print(e.Value)\n\t}\n\tfmt.Println(l.Len(), a.Prev() == nil, l.Back().Prev().Value)'),
    'abc3 true b\n');
});

test('container/list：メソッドの中（list.go の写し）はコールスタックに出ない', () => {
  const dbg = new GoDebugger(main('\tl := list.New()\n\tl.PushBack(1)\n\tl.MoveToFront(l.PushBack(2))\n\tfmt.Println(l.Len())', '', LIST_IMPORTS));
  assert.ok(dbg.trace.every(ev => ev.callStack.length <= 1), dbg.trace.map(ev => ev.callStack.length).join(','));
});

test('&[]int{…}・&map[K]V{…} のポインタから、スライス・map の値を書き換えられる（*p = append(*p, …)）', () => {
  const src = main('\tp := &[]int{1}\n\t*p = append(*p, 2)\n\tm := &map[string]int{"a": 1}\n\t(*m)["b"] = 2\n\t*m = map[string]int{"c": 3}\n\tfmt.Println(*p, len(*m))', '', 'import "fmt"');
  assert.equal(Buffer.from(runGo(src).stdout).toString(), '[1 2] 1\n');
});

test('変数のない for range X：中身が x[…] で始まっても読める。同じ行の後ろの桁は、range の前に足した文字の分ずれない', () => {
  assert.equal(Buffer.from(runGo(main('\tx := []int{0}\n\tfor range 3 {\n\t\tx[0]++\n\t}\n\tfmt.Println(x)', '', 'import "fmt"')).stdout).toString(), '[3]\n');
  const e = fail(main('\tfor range 3 { y := 1 }', '', ''));
  assert.deepEqual([e.loc.line, e.loc.column], [5, 16]);
  // 組み直した式（呼び出し・二項演算）の位置も、足した文字の分ずれない（行の終わりの true の後の ; も同じ。0.1.1 までは 1 桁ずれていた）
  const r = runFail(main('\tok := true\n\tfor range 1 {\n\t}\n\tvar m map[string]int\n\tm["x"] = len("ab") + 1\n\t_ = ok', '', ''));
  assert.deepEqual([r.cause.loc.line, r.cause.loc.column], [9, 2]);
  const dbg = new GoDebugger(main('\tok := true\n\tfor range 1 {\n\t}\n\tn := len("ab") + 1\n\t_, _ = ok, n', '', ''));
  const bin = dbg.trace.find(ev => ev.nodeType === 'BinaryExpression');
  assert.deepEqual([bin.loc.line, bin.loc.column], [8, 7]);
});

// ── math/rand・math/rand/v2（ADR-014） ──
const RAND_IMPORTS = 'import (\n\t"fmt"\n\t"math/rand"\n\tv2 "math/rand/v2"\n)';
// 2 つの import を使ったことにする（どちらかを使わない題材がコンパイルエラーにならないように）
const RAND_USE = 'var _, _ = rand.Int, v2.Int\n';
const randOut = (body, opts) => Buffer.from(runGo(main(body, RAND_USE, RAND_IMPORTS), opts).stdout).toString();

test('math/rand：種を決めない関数は、randSeed が同じなら同じ列、違えば違う列（実行ごとの種）', () => {
  const body = '\tfmt.Println(rand.Intn(1000000), rand.Int63(), rand.Float64(), v2.IntN(1000000), v2.Uint64(), rand.Perm(5), v2.Perm(5))';
  assert.equal(randOut(body, { randSeed: 1 }), randOut(body, { randSeed: 1 }));
  assert.notEqual(randOut(body, { randSeed: 1 }), randOut(body, { randSeed: 2 }));
});

test('math/rand の小文字の int31n（Shuffle が使う）：棄却が起きやすい n = 3<<29 で、本物（同じ式を Go で書いたもの）と同じ列', () => {
  // 本物の Shuffle では i+1 が 2^31 近くまで大きくないと棄却が起きないので、取り出し方を直接比べる（期待値は go1.27.4 で求めた）
  const r = new RandV1(new RngSource(1n));
  assert.deepEqual(Array.from({ length: 12 }, () => Number(r.int31nFast(3n << 29n))),
    [973873560, 1514795915, 1070348885, 704988044, 683926560, 1106205988, 105715818, 829808020, 1310458883, 345096121, 755199955, 455858408]);
});

test('math/rand/v2 の rand.N：整数の型（名前を付けた型・time.Duration も）で、その型の値を返す。範囲は 0 以上 n 未満', () => {
  const out = Buffer.from(runGo(main('\tfor range 50 {\n\t\td, s, b, u := rand.N(5*time.Second), rand.N(Score(10)), rand.N(int8(3)), rand.N(uint(7))\n\t\tif d < 0 || d >= 5*time.Second || s < 0 || s >= 10 || b < 0 || b >= 3 || u >= 7 {\n\t\t\tfmt.Println("外", d, s, b, u)\n\t\t}\n\t}\n\tfmt.Printf("%T %T %T %T\\n", rand.N(time.Second), rand.N(Score(2)), rand.N(int8(3)), rand.N(10))',
    'type Score int\n', 'import (\n\t"fmt"\n\t"math/rand/v2"\n\t"time"\n)'), { randSeed: 3 }).stdout).toString();
  assert.equal(out, 'time.Duration main.Score int8 int\n');
});

test('math/rand：0 以下の引数は本物と同じ文字列の panic（Intn・Int63n・Int31n・v2 の IntN・Uint64N・N・Shuffle）。Perm の負は makeslice', () => {
  for (const [call, msg] of [['rand.Intn(0)', 'Intn'], ['rand.Int63n(-1)', 'Int63n'], ['rand.Int31n(0)', 'Int31n'], ['v2.IntN(0)', 'IntN'], ['v2.Int64N(0)', 'Int64N'],
    ['v2.Int32N(-3)', 'Int32N'], ['v2.Uint64N(0)', 'Uint64N'], ['v2.Uint32N(0)', 'Uint32N'], ['v2.UintN(0)', 'UintN'], ['v2.N(0)', 'N'],
    ['rand.Shuffle(-1, func(i, j int) {})', 'Shuffle'], ['v2.Shuffle(-1, func(i, j int) {})', 'Shuffle']]) {
    const e = runFail(main(`\tfmt.Println(1)\n\t${call}`, RAND_USE, RAND_IMPORTS));
    assert.equal(e.cause.go.split('\n')[0], `panic: invalid argument to ${msg}`, call);
    assert.equal(e.cause.value.v, `invalid argument to ${msg}`);
  }
  const e = runFail(main('\tfmt.Println(1)\n\trand.Perm(-1)', RAND_USE, RAND_IMPORTS));
  assert.match(e.cause.go, /makeslice: len out of range/);
  assert.equal(randOut('\tfmt.Println(v2.Uint64N(1), v2.UintN(1), rand.Int63n(1), rand.Intn(1<<40) < 1<<40)'), '0 0 0 true\n');
});

test('math/rand：ゼロ値の rand.Rand・nil の Source は nil の参照の panic。自分で書いた Source は「まだ対応していません」', () => {
  for (const body of ['\tvar r rand.Rand\n\tfmt.Println(r.Intn(3))', '\tvar r v2.Rand\n\tfmt.Println(r.IntN(3))', '\tvar p v2.PCG\n\tfmt.Println(p.Uint64())',
    '\tvar s rand.Source\n\tfmt.Println(rand.New(s).Intn(3))']) {
    assert.equal(runFail(main(body, RAND_USE, RAND_IMPORTS)).cause.kind, 'nil', body);
  }
  const pre = RAND_USE + 'type My struct{}\n\nfunc (My) Int63() int64 { return 1 }\nfunc (My) Seed(int64)    {}\n';
  const e = runFail(main('\tfmt.Println(rand.New(My{}).Intn(3), v2.IntN(1))', pre, RAND_IMPORTS));
  assert.equal(e.unsupported, true);
  assert.equal(e.go, 'custom rand.Source not supported yet');
  assert.match(e.message, /rand\.New に、rand\.NewSource・rand\.NewPCG 以外の Source/);
});

test('math/rand：*rand.Rand は中身を見せない箱（値の JSON・画面とも rand.Rand。v1 と v2 は別の型）。ChaCha8・NormFloat64・r.N は「まだ対応していません」', () => {
  assert.equal(randOut('\tr := rand.New(rand.NewSource(1))\n\tp := v2.New(v2.NewPCG(1, 2))\n\tfmt.Printf("%T %T %T\\n", r, p, rand.NewSource(1))'), '*rand.Rand *rand.Rand *rand.rngSource\n');
  assert.match(fail(main('\tfmt.Println(v2.NewChaCha8([32]byte{}))', RAND_USE, RAND_IMPORTS)).message, /v2\.NewChaCha8 はまだ対応していません|rand\/v2\.NewChaCha8 はまだ対応していません|NewChaCha8 はまだ対応していません/);
  assert.match(fail(main('\tfmt.Println(rand.NormFloat64(), v2.N(1))', RAND_USE, RAND_IMPORTS)).message, /NormFloat64 はまだ対応していません/);
  assert.match(fail(main('\tr := v2.New(v2.NewPCG(1, 2))\n\tfmt.Println(r.N(10), rand.Intn(1))', RAND_USE, RAND_IMPORTS)).message, /math\/rand\/v2\.Rand のメソッド N はまだ対応していません/);
});

test('import の名前：math/rand/v2 は rand（/v2 の前の要素）。別名なしで v2.… と書くと、本物と同じ undefined と、名前の説明', () => {
  const e = fail(main('\tfmt.Println(v2.IntN(3))', 'var _ = rand.IntN\n', 'import (\n\t"fmt"\n\t"math/rand/v2"\n)'));
  assert.equal(e.go, 'undefined: v2');
  const e2 = fail(main('\tfmt.Println(rand.IntN(3))', 'var _ = r.IntN\n', 'import (\n\t"fmt"\n\tr "math/rand/v2"\n)'));
  assert.match(e2.message, /"math\/rand\/v2" は別名 r で import しています/);
  const e3 = fail(main('\tfmt.Println(1)', '', 'import (\n\t"fmt"\n\t"math/rand/v2"\n)'));
  assert.equal(e3.go, '"math/rand/v2" imported and not used');
});

test('slices.Clone（台帳 XR-064）：元の配列が 2 つになる。nil は nil のまま、容量は append の増やし方、構造体の要素は写す', () => {
  const r = runGo(main('\ts := []int{1, 2, 3, 4, 5}\n\tt := slices.Clone(s)\n\tt[0] = 99\n\tvar n []int\n\tm := slices.Clone(n)\n\te := slices.Clone(s[:0])\n'
    + '\tps := []P{{1}}\n\tqs := slices.Clone(ps)\n\tqs[0].X = 2\n\tvar a []int\n\ta = append(a, 1)\n\tb := slices.Clone(a)\n'
    + '\tfmt.Println(s[0], t[0], cap(t), m == nil, e == nil, cap(e), ps[0].X, qs[0].X, cap(a), cap(b))', 'type P struct{ X int }\n', 'import (\n\t"fmt"\n\t"slices"\n)'));
  assert.equal(Buffer.from(r.stdout).toString(), '1 99 6 true false 0 1 2 4 1\n');
});

test('slices の書き換え：要素を指すポインタから見える・空いた要素はゼロ値・同じ配列の一部を挿入できる・元のスライスはエスケープしない', () => {
  const out = (body, pre = '') => Buffer.from(runGo(main(body, pre, 'import (\n\t"fmt"\n\t"slices"\n)')).stdout).toString();
  const P = 'type P struct{ X int }\n';
  assert.equal(out('\ts := []P{{1}, {2}, {3}}\n\tp, q := &s[0], &s[2]\n\tcopy(s, []P{{7}})\n\tx := *p\n\ts = slices.Delete(s, 0, 1)\n\tfmt.Println(x, *p, *q, s[:3])', P), '{7} {2} {0} [{2} {3} {0}]\n');
  assert.equal(out('\ts := make([]int, 4, 10)\n\tcopy(s, []int{1, 2, 3, 4})\n\ts = slices.Insert(s, 0, s[1:3]...)\n\tfmt.Println(s)'), '[2 3 1 2 3 4]\n');
  assert.equal(out('\tvar s []int\n\ts = append(s, 1)\n\ts = slices.Insert(s, 0, 9)\n\tfmt.Println(len(s), cap(s))'), '2 4\n');
  assert.match(runFail(main('\tt, n := "abc", -1\n\t_ = t[n:]')).cause.go, /slice bounds out of range \[-1:\]/);
});

// ── 台帳 XR-071（開発に使っていない題材で見つけた誤り）と log（ADR-016） ──
const out = (src) => Buffer.from(runGo(src).stdout).toString();
const FMT = 'import "fmt"';

test('fmt の引数番号（台帳 XR-071）：%[n]d は n 番目の引数を使い、次の動詞はその次から。範囲の外・形の誤りは BADINDEX、番号を使ったら EXTRA を調べない', () => {
  const p = (args) => out(main(`\tfmt.Printf(${args})\n\tfmt.Println()`, '', FMT));
  assert.equal(p('"%[1]d %#[1]x", 7'), '7 0x7\n');
  assert.equal(p('"%[2]d %[1]d", 1, 2'), '2 1\n');
  assert.equal(p('"%[2]d %d", 1, 2'), '2 %!d(MISSING)\n');
  assert.equal(p('"%[3]d|%[0]d|%[x]d|%[]d", 1, 2'), '%!d(BADINDEX)|%!d(BADINDEX)|%!d(BADINDEX)|%!d(BADINDEX)\n');
  assert.equal(p('"%[1d|%d", 1, 2'), '%!d(BADINDEX)|1\n', '閉じていない [ は、1 文字だけ読み飛ばす');
  assert.equal(p('"%[1]2d|%[1].2d", 3'), '%!d(BADINDEX)|%!d(BADINDEX)\n');
  assert.equal(p('"%[2]*[1]d|%[1]*d|%.[1]*f|%[2]*.[1]*[3]f|", 5, 4, 3.14159'), '   5|    4|%!f(int=00004)|3.14159|\n', '動詞が合わない値も、幅・精度のまま書く');
  assert.equal(p('"%[1]d", 3, 4'), '3\n', '番号を使ったら、余った引数を調べない');
  assert.equal(p('"%d", 3, 4'), '3%!(EXTRA int=4)\n');
  assert.equal(p('"%*d|%.*d|%.*d|%*d|%[2]", "x", 1, -1, 5, "p", 6, 2000000, 7'), '%!(BADWIDTH)1|%!(BADPREC)5|%!(BADPREC)6|%!(BADWIDTH)7|%!(NOVERB)\n');
  assert.equal(p('"%5%|%[1]%|%20000000d|", 1'), '%|%|%!(NOVERB)\n', '大きすぎる幅は、書式の終わりまで読んだことにする');
  // Sprintf・Fprintf・Errorf も同じ読み方。%w の番号も数える
  const src = main('\ts := fmt.Sprintf("%[2]s-%[1]s", "a", "b")\n\tin := errors.New("in")\n\te := fmt.Errorf("%[2]s: %[1]w", in, "bad")\n\tfmt.Fprintf(os.Stdout, "%[1]d+%[1]d\\n", 2)\n\tfmt.Println(s, e, errors.Is(e, in))',
    '', 'import (\n\t"errors"\n\t"fmt"\n\t"os"\n)');
  assert.equal(out(src), '2+2\nb-a bad: in true\n');
});

test('time.Time の表示（台帳 XR-071）：ゼロ値は 0001-01-01 00:00:00 +0000 UTC。IsZero。小文字のフィールドの中では本物と同じ {0 0 <nil>}', () => {
  const src = main('\tvar t time.Time\n\tp := &t\n\tfmt.Println(time.Time{}, t.IsZero(), p.IsZero(), p)\n\tfmt.Printf("%v|%s|%+v\\n", t, []time.Time{t}, h{})\n\tu := <-time.After(1500 * time.Millisecond)\n\tfmt.Println(u.IsZero(), u.String())',
    '\ntype h struct{ at time.Time }\n', 'import (\n\t"fmt"\n\t"time"\n)');
  assert.equal(out(src), '0001-01-01 00:00:00 +0000 UTC true true 0001-01-01 00:00:00 +0000 UTC\n0001-01-01 00:00:00 +0000 UTC|[0001-01-01 00:00:00 +0000 UTC]|{at:{wall:0 ext:0 loc:<nil>}}\n'
    + 'false 2009-11-10 23:00:01.5 +0000 UTC m=+1.500000000\n');
});

test('後で宣言する型を map のキーにする（台帳 XR-071）：内部の誤りにしない。比べられない型は、中身が決まってから本物と同じエラー', () => {
  const src = (k) => `package main\n\nimport "fmt"\n\ntype A struct {\n\tc map[K]int\n\td map[[2]K]bool\n}\n\ntype K struct {\n\tx ${k}\n}\n\nfunc main() {\n\ta := A{c: map[K]int{}}\n\tfmt.Println(len(a.c), a.d == nil)\n}\n`;
  assert.equal(out(src('int')), '0 true\n');
  const e = fail(src('[]int'));
  assert.equal(e.go, 'invalid map key type K');
  assert.equal(e.loc.line, 6);
  // 関数の中の型・自分自身をキーにする型・ポインタ越し（比べられる）
  assert.equal(fail(main('\ttype L struct{ m map[L]bool }\n\tvar l L\n\t_ = l')).go, 'invalid map key type L');
  assert.equal(fail(main('\ttype Q struct{ m map[*Q]bool }\n\tvar q Q\n\t_ = q')), null);
  assert.equal(fail('package main\n\ntype B struct{ m map[C]int }\ntype C = D\ntype D struct{ f func() }\n\nfunc main() {}\n').go, 'invalid map key type C');
});

test('添字で取り出した関数の呼び出し s[i](x)（台帳 XR-071）：変数の添字は型引数ではない。総称関数 Max[int](x)・総称型の変換は今までどおり', () => {
  const pre = '\nfunc double(x int) int { return x * 2 }\n\ntype T struct{ fs []func(int) int }\n\nfunc Max[N int | float64](a, b N) N {\n\tif a > b {\n\t\treturn a\n\t}\n\treturn b\n}\n\ntype Box[V any] struct{ v V }\n';
  const body = '\ts := []func(int) int{double}\n\ti := 0\n\tp := &i\n\tt := T{s}\n\tm := map[string]func(int) int{"d": double}\n\tk := "d"\n\tconst c = 0\n\tq := struct{ i int }{0}\n'
    + '\tfor i := range s {\n\t\ts[i](2)\n\t}\n\tfmt.Println(s[i](5), s[*p](1), s[(i)](2), s[c](4), t.fs[i](7), m[k](3), [][]func(int) int{s}[0][i](6), s[i](1)+1, s[q.i](9))\n'
    + '\tfmt.Println(Max[int](1, 2), Max[float64](1, 2.5), Box[int](Box[int]{3}).v)\n\tdefer s[i](0)\n\tgo s[i](0)';
  assert.equal(out(main(body, pre, FMT)), '10 2 4 8 14 6 12 3 18\n2 2.5 3\n');
  // 添字にできない書き方（型）は、型引数のまま調べる
  assert.match(fail(main('\ts := []func(){}\n\ts[int]()')).go, /s|int/);
});

test('型の決まっていない定数のシフト（台帳 XR-071）：1 << i の 1 は、使われる所の型になる。小数になる所ではエラー', () => {
  const body = '\ti := 3\n\tvar m uint32 = 0xff\n\tm &^= 1 << i\n\tm |= 1 << (i + 1)\n\tvar u8 uint8 = 1 << i\n\tu8 += ^(1 << i) & 3\n\tx := 1<<i | 1\n\tvar big uint64 = 1 << (i + 60)\n'
    + '\tfmt.Printf("%d %T %d %T %d %T %d %v %v %v\\n", m, m, u8, u8, x, x, big, uint16(1<<i), min(1<<i, 5), 1<<i == 8)';
  assert.equal(out(main(body, '', FMT)), '247 uint32 11 uint8 9 int 9223372036854775808 8 5 true\n');
  const err = (stmt) => fail(main(`\ti := 2\n\t${stmt}`))?.go;
  assert.equal(err('var f float64 = 1 << i\n\t_ = f'), 'invalid operation: shifted operand 1 (type float64) must be integer');
  assert.equal(err('f := 1.5\n\tf += 1 << i'), 'invalid operation: shifted operand 1 (type float64) must be integer');
  assert.equal(err('_ = float64(1 << i)'), 'invalid operation: shifted operand 1 (type float64) must be integer');
  assert.equal(err('var s string = 1 << i\n\t_ = s'), 'cannot use 1 << i (untyped int value) as string value in variable declaration');
  assert.equal(err('var u uint8 = 256 << i\n\t_ = u'), '256 (untyped int constant) overflows uint8');
  assert.equal(err('var u uint8 = -1 << i\n\t_ = u'), '-1 (untyped int constant) overflows uint8');
  assert.equal(err('_ = 1.5 << i'), 'invalid operation: shifted operand 1.5 (untyped float constant) must be integer');
  assert.equal(err('_ = "a" << i'), 'invalid operation: shifted operand "a" (untyped string constant) must be integer');
  assert.equal(err('var f float64 = 2\n\t_ = f * (1 << i)'), 'invalid operation: shifted operand 1 (type float64) must be integer');
  assert.equal(err('_ = min(1.5, 1<<i)'), 'invalid operation: shifted operand 1 (type float64) must be integer');
});

test('定数の文字列の添字（台帳 XR-071）："-0+"[d+1] は byte。定数どうしでも結果は定数ではない。範囲の外は、定数ならコンパイルエラー、変数ならパニック', () => {
  const body = '\td := 1\n\tconst signs = "-0+"\n\tc := "-0+"[d+1]\n\tvar b byte = "ab"[1] + 200\n\tfmt.Printf("%c %T %d %v %v\\n", c, c, b, signs[d], "hello"[d:])';
  assert.equal(out(main(body, '', FMT)), '+ uint8 42 48 ello\n');
  assert.equal(fail(main('\t_ = "abc"[5]')).go, 'invalid argument: index 5 out of bounds [0:3]');
  assert.equal(runFail(main('\td := 5\n\t_ = "abc"[d]')).cause.go.split('\n')[0], 'panic: runtime error: index out of range [5] with length 3');
  assert.match(fail(main('\tconst c = "abc"[1]\n\t_ = c')).go, /is not constant/);
});

test('組み込みの print・println・panic の小数は、Go 1.27 と同じいちばん短い形（2.5・1e+21・float32 は 0.1）', () => {
  const r = runGo(main('\tf := 2.5\n\tvar g float32 = 0.1\n\tprintln(f, g, 1e21, f/0, 100000.0)'));
  assert.equal(r.stderr, '2.5 0.1 1e+21 +Inf 100000\n');
  assert.equal(runFail(main('\tpanic(2.5)')).cause.go.split('\n')[0], 'panic: 2.5');
});

test('log と出し先（ADR-016）：既定は標準エラー出力。SetOutput・log.New で os.Stdout・*strings.Builder に変えられる。os.Stdout.Write・WriteString', () => {
  const imports = 'import (\n\t"fmt"\n\t"io"\n\t"log"\n\t"os"\n\t"strings"\n)';
  const body = '\tlog.SetFlags(log.Lshortfile)\n\tlog.Print("a")\n\tlog.SetOutput(os.Stdout)\n\tlog.SetFlags(log.Lmsgprefix | log.Lshortfile)\n\tlog.SetPrefix("P ")\n\tlog.Println("b", 1)\n'
    + '\tvar sb strings.Builder\n\tvar w io.Writer = &sb\n\tl := log.New(w, "L:", 0)\n\tl.Printf("%d", 7)\n\tl.SetOutput(os.Stderr)\n\tl.Print("c\\n")\n\tfmt.Fprint(l.Writer(), "d\\n")\n\tfmt.Fprintln(log.Writer(), "e")\n'
    + '\tn, err := os.Stdout.Write([]byte("wb\\n"))\n\tk, _ := os.Stderr.WriteString("ws\\n")\n\td := log.Default()\n\tfmt.Printf("%q %d %v %d %q %d %v\\n", sb.String(), n, err, k, log.Prefix(), l.Flags(), d.Flags() == log.Flags())';
  const r = runGo(main(body, '', imports));
  assert.equal(Buffer.from(r.stdout).toString(), 'main.go:16: P b 1\ne\nwb\n"L:7\\n" 3 <nil> 3 "P " 0 true\n');
  assert.equal(r.stderr, 'main.go:12: a\nL:c\nd\nws\n');
});

// ── 台帳 XR-084（開発に使っていない題材で見つけた誤りの 2 回目）。期待は本物の Go 1.27 の出力 ──
test('% x・% X（台帳 XR-084）：文字列・[]byte のバイトの間を空白で区切る。# は 0x、精度はバイトの数、0 のフラグは文字列も 0 で埋める', () => {
  const p = (args) => out(main(`\tfmt.Printf(${args})\n\tfmt.Println()`, '', FMT));
  assert.equal(p('"[% x][% X][% x][% X]", "ab", "ab\\xff", []byte("abc"), []byte{0xde, 0xad}'), '[61 62][61 62 FF][61 62 63][DE AD]\n');
  assert.equal(p('"[% x][% x][% x]", "", []byte{}, "a"'), '[][][61]\n');
  assert.equal(p('"[%# x][%# X][%#x][%#X][%#x]", "ab", []byte("abc"), "ab", []byte("abc"), ""'), '[0x61 0x62][0X61 0X62 0X63][0x6162][0X616263][]\n');
  assert.equal(p('"[% 10x][%- 10x]|[% 010x]", "ab", []byte("abc"), "ab"'), '[     61 62][61 62 63  ]|[0000061 62]\n');
  assert.equal(p('"[% .2x][%.2x][%# .2x][%.9x]", "abcd", []byte("abc"), "abcd", "ab"'), '[61 62][6162][0x61 0x62][6162]\n');
  assert.equal(p('"[% x][% x][% x]", 255, -255, []int{10, 11}'), '[ ff][-ff][[ a  b]]\n', '整数では、空白は符号の場所');
  assert.equal(p('"[%05s][%-05s][%05q][%05x][%05s]", "a", "a", "a", "a", "-a"'), '[0000a][a    ][00"a"][00061][000-a]\n');
});

test("ルーンのリテラルの \\'（台帳 XR-084）：'\\'' は 39。'\\\"'・\"\\'\"・\\q は、本物と同じ位置（\\ の次の文字）で unknown escape", () => {
  assert.equal(out(main("\tc := '\\''\n\tfmt.Println(c, string(c), '\"', \"'\", \"\\\"\", '\\\\')", '', FMT)), '39 \' 34 \' " 92\n');
  for (const lit of ["'\\\"'", "\"\\'\"", "'\\q'", '"a\\qb"']) {
    const e = runFail(main(`\tc := ${lit}\n\t_ = c`));
    assert.equal(e.go, 'unknown escape', lit);
    assert.equal(e.column, 7 + lit.indexOf('\\') + 1, lit);
  }
});

test('インターフェース型への型アサーションの panic（台帳 XR-084）：nil は interface is nil、nil でなければ名前の順で最初に足りないメソッド', () => {
  const go = (body, decls = '') => runFail(main(body, decls)).cause.go.split('\n')[0];
  assert.equal(go('\tvar i interface{}\n\t_ = i.(interface{ m() })'), 'panic: interface conversion: interface is nil, not interface { main.m() }');
  assert.equal(go('\tvar i interface{}\n\t_ = i.(I)', 'type I interface{ m() }'), 'panic: interface conversion: interface is nil, not main.I');
  assert.equal(go('\tvar i error\n\t_ = i.(interface {\n\t\tm(a, b int) (x string, err error)\n\t\tM(f func(int) bool, xs ...string)\n\t})'),
    'panic: interface conversion: interface is nil, not interface { M(func(int) bool, ...string); main.m(int, int) (string, error) }');
  assert.equal(go('\tvar i interface{}\n\t_ = i.(interface{})'), 'panic: interface conversion: interface is nil, not interface {}');
  assert.equal(go('\tvar i interface{}\n\t_ = i.(int)'), 'panic: interface conversion: interface {} is nil, not int', '具体的な型への変換は今までどおり');
  assert.equal(go('\tvar i interface{} = 1\n\t_ = i.(interface{ m() })'), 'panic: interface conversion: int is not interface { main.m() }: missing method m');
  assert.equal(go('\tvar i interface{} = T{}\n\t_ = i.(interface {\n\t\tm()\n\t\tb()\n\t\tM()\n\t})', 'type T struct{}\n\nfunc (T) m() {}'),
    'panic: interface conversion: main.T is not interface { M(); main.b(); main.m() }: missing method M');
  assert.equal(go('\tvar e any = struct{ x int }{1}\n\t_ = e.(struct{ y int })'), 'panic: interface conversion: interface {} is struct { x int }, not struct { y int }');
});

test('%T・%#v の名前のない型（台帳 XR-084 と同じ原因）：interface { M(); main.m() }・struct { x int }。入れ子の nil のインターフェースは 型(nil)', () => {
  const p = (args, decls = '') => out(main(`\tfmt.Printf(${args})\n\tfmt.Println()`, decls, FMT));
  assert.equal(p('"%T|%T", []interface {\n\t\tm()\n\t\tA(x int) string\n\t}{}, []interface{}{}'), '[]interface { A(int) string; main.m() }|[]interface {}\n');
  assert.equal(p('"%T|%T|%T", struct{}{}, struct{ x, y int }{}, struct {\n\t\tT\n\t\tp *T\n\t}{}', 'type T struct{ a int }'), 'struct {}|struct { x int; y int }|struct { main.T; p *main.T }\n');
  assert.equal(p('"%#v|%v", struct{ x, y int }{1, 2}, struct{ x, y int }{1, 2}'), 'struct { x int; y int }{x:1, y:2}|{1 2}\n');
  assert.equal(p('"%v|%#v|%#v|%#v", []error{nil}, []error{nil}, []any{nil, 1}, struct{ e error }{}'), '[<nil>]|[]error{error(nil)}|[]interface {}{interface {}(nil), 1}|struct { e error }{e:error(nil)}\n');
  assert.equal(p('"%#v|%v", nil, nil'), '<nil>|<nil>\n', 'いちばん外の nil は <nil>');
});
