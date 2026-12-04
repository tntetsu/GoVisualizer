/**
 * parse.test.js — 構文の変換（parse.js）が `@lezer/go` の誤りを避けているか（ADR-001・docs/phase0-report.md 4 節）
 *
 * - 式の骨組みの読み直し：`@lezer/go` は後置（呼び出し・添字・セレクタ）を二項演算子・前置の演算子より弱く結び付ける
 * - 行の終わりの true・false・生文字列の後のセミコロン：`@lezer/go` は入れない
 * - [...]T：`@lezer/go` は SliceType と読む
 * - 自動のセミコロンが入る所の誤り（if の { を次の行に書いた・複合リテラルの中の改行）：`@lezer/go` は誤りにしない
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, patchSemicolons } from '../src/engine/parse.js';
import { exprString, check } from '../src/engine/check.js';

/** main の中の 1 つ目の文の式（代入なら右辺） */
function exprOf(code) {
  const ast = parse(`package main\n\nfunc main() {\n\t${code}\n}\n`);
  const st = ast.body[0].body.body[0];
  const e = st.expression ?? st.declarations?.[0]?.init;
  return e.type === 'AssignmentExpression' ? e.right : e;
}

/** 式の木を、かっこを付けて書く（組み方を確かめる） */
function tree(e) {
  switch (e.type) {
    case 'Identifier': return e.name;
    case 'Literal': return e.raw;
    case 'BinaryExpression': case 'LogicalExpression': return `(${tree(e.left)} ${e.operator} ${tree(e.right)})`;
    case 'UnaryExpression': return `(${e.operator}${tree(e.argument)})`;
    case 'CallExpression': return `${tree(e.callee)}(${e.arguments.map(tree).join(', ')})`;
    case 'MemberExpression': return e.computed ? `${tree(e.object)}[${tree(e.property)}]` : `${tree(e.object)}.${e.property.name}`;
    case 'SliceExpression': return `${tree(e.object)}[${e.low ? tree(e.low) : ''}:${e.high ? tree(e.high) : ''}]`;
    case 'CompositeLiteral': return `${exprString(e)}`;
  }
  return `<${e.type}>`;
}

test('後置（呼び出し・添字・セレクタ）は二項演算子・前置の演算子より強い', () => {
  const cases = {
    'x = a + f(b)': '(a + f(b))',
    'x = a > s[i]': '(a > s[i])',
    'x = fib(n-1) + fib(n-2)': '(fib((n - 1)) + fib((n - 2)))',
    'x = *p.x': '(*p.x)',
    'x = &a[0]': '(&a[0])',
    'x = -f(x)': '(-f(x))',
    'x = !ok(v) && y': '((!ok(v)) && y)',
    'x = a * -y.z(1)[2] + w': '((a * (-y.z(1)[2])) + w)',
    'x = a + T{1}.y': '(a + T{…}.y)',
    'x = a + s[1:3][0]': '(a + s[1:3][0])',
  };
  for (const [code, want] of Object.entries(cases)) assert.equal(tree(exprOf(code)), want, code);
});

test('二項演算子の優先順位と左結合（Go の表）', () => {
  const cases = {
    'x = a + b*c<<2 - e': '((a + ((b * c) << 2)) - e)',
    'x = a || b && c == d': '(a || (b && (c == d)))',
    'x = a &^ b | c': '((a &^ b) | c)',
    'x = a - b - c': '((a - b) - c)',
    'x = a == b == c': '((a == b) == c)',
    'x = a ^ b & c': '(a ^ (b & c))',
    'x = -a * b': '((-a) * b)',
  };
  for (const [code, want] of Object.entries(cases)) assert.equal(tree(exprOf(code)), want, code);
});

test('行の終わりの true・false・生文字列の後にセミコロンを足す（行・桁は変わらない）', () => {
  const src = 'package main\n\nfunc main() {\n\tok := false\n\ts := `raw`\n\t_, _ = ok, s\n}\n';
  const { text, inserted } = patchSemicolons(src);
  assert.equal(inserted.length, 2);
  assert.ok(text.includes('false;\n') && text.includes('`raw`;\n'));
  const ast = parse(src);
  const body = ast.body[0].body.body;
  assert.equal(body.length, 3);
  assert.deepEqual(body[2].loc, { line: 6, column: 2 });
  assert.deepEqual(body[2].range.map(p => src[p]), ['_', '\n']);   // 範囲は元のソースの位置
});

test('[...]T は配列の型（`@lezer/go` は SliceType と読む）', () => {
  const e = exprOf('x := [...]int{1, 2, 3}');
  assert.equal(e.typeExpr.kind, 'array');
  assert.equal(e.typeExpr.len, null);
});

test('`@lezer/go` が誤りにしない所の構文エラー（自動のセミコロン）', () => {
  const err = (code) => { try { parse(code); } catch (e) { return [e.loc.line, e.go]; } return null; };
  assert.deepEqual(err('package main\n\nfunc main() {\n\tfor i := 0; i < 3; i++\n\t{\n\t}\n}\n'), [4, 'syntax error: unexpected newline, expected { after for clause']);
  assert.deepEqual(err('package main\n\nx := 1\n\nfunc main() {\n}\n'), [3, 'syntax error: non-declaration statement outside function body']);
  assert.deepEqual(err('package main\n\nfunc main() {\n\tx := []int{1, 2, 3\n\t}\n\t_ = x\n}\n'), [4, 'syntax error: unexpected newline in composite literal; possibly missing comma or }']);
});

test('まだ対応していない構文は、そう説明する（ゴルーチン・チャネル・select・ジェネリクス）', () => {
  const msg = (body) => { try { parse(`package main\n\nfunc main() {\n\t${body}\n}\n`); } catch (e) { return e.message; } return null; };
  // go 文は読む（ADR-009。Phase 7 の土台）
  assert.equal(parse('package main\n\nfunc f() {}\n\nfunc main() {\n\tgo f()\n}\n').body[1].body.body[0].type, 'GoStatement');
  assert.equal(msg('go f'), null);   // 呼び出しでないものは型の検査のエラー（tests/compile-errors/230）
  // チャネルの型・送受信は読む（P7-001。送受信の評価は P7-002 まで型の検査が「まだ対応していません」と言う）
  assert.equal(msg('ch := make(chan int)'), null);
  assert.equal(parse('package main\n\nfunc main() {\n\tch <- 1\n}\n').body[0].body.body[0].type, 'SendStatement');
  assert.equal(parse('package main\n\nfunc main() {\n\tif ch <- 1; true {\n\t}\n}\n').body[0].body.body[0].init.type, 'SendStatement');   // if の初期化の文
  assert.deepEqual(['chan int', 'chan<- int', '<-chan int', 'chan<- chan int'].map(t => { const te = parse(`package main\n\nvar c ${t}\n`).body[0].declarations?.[0]?.typeExpr ?? parse(`package main\n\nvar c ${t}\n`).body[0].typeExpr; return [te.kind, te.dir, te.elem.kind]; }),
    [['chan', 'both', 'name'], ['chan', 'send', 'name'], ['chan', 'recv', 'name'], ['chan', 'send', 'chan']]);
  // select は読む（P7-005）。case の受信は recvExpr（<-ch）と、値を置く文 comm
  const sel = parse('package main\n\nfunc main() {\n\tselect {\n\tcase v, ok := <-ch:\n\tcase x = <-ch:\n\tcase <-ch:\n\tcase ch <- 1:\n\tdefault:\n\t}\n}\n').body[0].body.body[0];
  assert.deepEqual(sel.cases.map(c => [c.comm?.type ?? null, c.recvExpr?.operator ?? null, c.send?.type ?? null, c.default]),
    [['VariableDeclaration', '<-', null, false], ['ExpressionStatement', '<-', null, false], [null, '<-', null, false], [null, null, 'SendStatement', false], [null, null, null, true]]);
  // 総称関数・総称型は読む（ADR-007。P5-001・P5-004）。パッケージの総称型 iter.Seq[int] も読む（P8-005。パッケージの総称関数 slices.Max[[]int] は検査が「まだ」と言う）
  assert.deepEqual(parse('package main\n\nfunc Map[K, V any](x K) K { return x }\n\nfunc main() {}\n').body[0].typeParams.map(t => [t.name, t.constraint.name]), [['K', 'any'], ['V', 'any']]);
  assert.deepEqual(parse('package main\n\ntype S[T any] struct{}\n\nfunc main() {}\n').body[0].typeParams.map(t => t.name), ['T']);
  assert.deepEqual(parse('package main\n\nfunc main() {\n\tvar p Pair[string, int]\n}\n').body[0].body.body[0].typeExpr.args.map(t => t.name), ['string', 'int']);
  assert.equal(msg('x := Max[int](1, 2)'), null);
  const seq = parse('package main\n\nfunc main() {\n\tvar s iter.Seq2[int, string]\n\tt := iter.Seq[int](f)\n}\n').body[0].body.body;
  assert.deepEqual([seq[0].typeExpr.kind, seq[0].typeExpr.name, seq[0].typeExpr.qualified, seq[0].typeExpr.args.map(t => t.name)], ['inst', 'iter.Seq2', true, ['int', 'string']]);
  assert.deepEqual([seq[1].declarations[0].init.callee.kind, seq[1].declarations[0].init.callee.name, seq[1].declarations[0].init.callee.qualified], ['inst', 'iter.Seq', true]);
  assert.equal(msg('x := slices.Max[[]int](s)'), null);
  assert.throws(() => check(parse('package main\n\nimport "slices"\n\nfunc main() {\n\t_ = slices.Max[[]int]([]int{1})\n}\n')), /パッケージの総称関数.*まだ対応していません/);
});

test('型 switch は SwitchStatement に typeSwitch を付ける（変数・初期化の文・case nil・複数の型・default）', () => {
  const sw = (head, body = 'case nil, int:\n\tdefault:') => parse(`package main\n\nfunc main() {\n\t${head} {\n\t${body}\n\t}\n}\n`).body[0].body.body[0];
  const a = sw('switch v := x.(type)');
  assert.equal(a.type, 'SwitchStatement');
  assert.equal(a.typeSwitch.binding.name, 'v');
  assert.equal(a.typeSwitch.expression.name, 'x');
  assert.equal(a.init, null);
  assert.deepEqual(a.cases.map(c => [c.default, c.types.map(t => t?.name ?? null), c.typeNodes.map(t => t.text)]), [[false, [null, 'int'], ['nil', 'int']], [true, [], []]]);
  const b = sw('switch y := f(); y.p.(type)', 'case []int:');
  assert.equal(b.typeSwitch.binding, null);
  assert.equal(b.init.type, 'VariableDeclaration');
  assert.equal(b.typeSwitch.expression.type, 'MemberExpression');
  assert.equal(b.cases[0].types[0].kind, 'slice');
});

test('import の別名は名前を覚える。. の import はまだ対応していない', () => {
  const ast = parse('package main\n\nimport (\n\t"fmt"\n\tstr "strings"\n\t_ "os"\n)\n\nfunc main() {}\n');
  assert.deepEqual(ast.imports.map(i => [i.path, i.alias]), [['fmt', undefined], ['strings', 'str'], ['os', '_']]);
  assert.throws(() => parse('package main\n\nimport . "strings"\n\nfunc main() {}\n'), /import の \. .*まだ対応していません/);
});
