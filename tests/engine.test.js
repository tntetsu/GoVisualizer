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

const main = (body, pre = '', imports = '') => `package main\n${imports}\n${pre}\nfunc main() {\n${body}\n}\n`;
const fail = (src) => { try { check(parse(src)); } catch (e) { return e; } return null; };
const runFail = (src) => { try { runGo(src); } catch (e) { return e; } assert.fail('止まらなかった'); };

test('まだ対応しない形は「まだ対応していません」と説明する（本物はコンパイルできる）', () => {
  assert.match(fail(main('\tx := 1\n\tp := new(x)\n\t_ = p')).message, /new\(式\).*まだ対応していません/);   // Go 1.26 から
  assert.match(fail(main('\tvar b strings.Builder\n\t_ = b', '', 'import "strings"')).message, /型 strings\.Builder はまだ対応していません/);
  assert.match(fail(main('\tt := time.Now()\n\t_ = t', '', 'import "time"')).message, /パッケージ "time" はまだ対応していません/);
  assert.match(fail(main('\tf := T.M\n\t_ = f', 'type T struct{}\n\nfunc (T) M() {}\n')).message, /メソッドの式.*まだ対応していません/);
  assert.match(fail(main('\tvar t T\n\tf := t.M\n\t_ = f', 'type T struct{}\n\nfunc (T) M() {}\n')).message, /メソッドの値.*まだ対応していません/);
  assert.match(fail(main('\tvar c complex128\n\t_ = c')).message, /型 complex128 はまだ対応していません/);
  assert.match(fail(main('L:\n\tgoto L')).message, /goto はまだ対応していません/);
  assert.match(fail('package foo\n\nfunc main() {\n}\n').message, /パッケージの名前は main にします/);
  assert.match(fail(main('\ts := "\\q"\n\t_ = s')).message, /文字列の中の \\ の後の文字が正しくありません/);
  // main がない（本物はリンクのエラーで、./main.go:行:桁 の形でないので、比べるテストに入れられない）
  assert.match(fail('package main\n\nfunc f() {}\n').message, /main 関数（func main\(\) \{ … \}）がありません/);
});

test('再帰が止まらないと、深くなりすぎたと説明して止まる（本物は 1 GB のスタックを使い切るまで時間がかかる）', () => {
  const e = runFail(main('\tf(0)', 'func f(n int) int {\n\treturn f(n+1) + 1\n}\n'));
  assert.match(e.message, /関数の呼び出しが深くなりすぎました/);
  assert.equal(e.exitCode, 2);
  assert.ok(e.partialTrace.length > 0);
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
