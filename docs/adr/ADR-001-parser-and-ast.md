# ADR-001: パーサー — `@lezer/go` を使い、式の骨組みは自前で組み直す

- ステータス: 採用（Phase 0）
- 日付: 2026-12-01

## 背景

Go のソースを、共通の形（ESTree の名前の AST。CLAUDE.md の方針）に直す方法を決める（[development-plan.md](../development-plan.md) 3 節の「パーサー」）。候補は `@lezer/go`（1.0.1。CodeMirror の Go の色分けと同じ文法）と、パーサーを全部自前で書くこと。CppVisualizer は `@lezer/cpp` を使い、式の木だけ使わずに読み直した（Cpp の ADR-001）。

Phase 0 で `@lezer/go` の木を調べた結果（[phase0-report.md](../phase0-report.md) 4 節）：

- 文・宣言・関数・型・複合リテラル・関数リテラルの形は正しく読める
- **式の木は優先順位を誤る**：後置（呼び出し・添字・`.x`）を、二項演算子・前置の演算子より弱く結び付ける（`x + f(y)` を `(x + f)(y)`、`x > s[i]` を `(x > s)[i]`、`*p.x` を `(*p).x`、`&a[0]` を `(&a)[0]`）
- **行の終わりの `true`・`false`・生文字列（`` `…` ``）の後に、セミコロンを自動で入れない**（`found := false` の次の行が読めない）
- `[...]T` を `SliceType` と読む
- 本物がエラーにする所を誤りにしない（`if`・`for` の `{` を次の行に書いた・関数の外の `x := 1`・複合リテラルの中で `,` を忘れて改行した）
- 読めない形がある（`x < y == true`・行の終わりの `true` の後の `[[2]int{…}]` を添字にする形）

## 利用者に見える例

テストは `tests/adr-examples.test.js`（ADR-001 例 1〜4）。

```go
fmt.Println(fib(n-1) + fib(n-2))   // 2 つの呼び出しの和（(fib(n-1) + fib)(n-2) ではない）
p := &a[0]                          // a[0] を指すポインタ（(&a)[0] ではない）
found := false                      // 次の行もふつうに読める
if x > 0                            // 「if の { は、if と同じ行に書きます」と説明する
{
```

```go
ch := make(chan int)                // 「チャネル はまだ対応していません」と説明する（go 文は ADR-009 で読むようになった。2026-12-04）
```

## 決定

1. **`@lezer/go` を使う**。文・宣言・型・複合リテラル・関数リテラルの形は木から作る（`src/engine/parse.js` の `Converter`）
2. **式の骨組みは組み直す**：演算子と後置の式の木を「被演算子・前置の演算子・後置・二項演算子」の並びに平らにし、Go の優先順位の表（5 段）と左結合で組み直す（`flatten`・`rebuild`）。被演算子の中（関数リテラル・複合リテラル・型・引数の並び）は木をそのまま使う。Cpp のように字句から全部読み直さずに済むのは、`@lezer/go` が被演算子の範囲と順序は正しく読むため
3. **セミコロンを補う**：読む前に、自前の字句解析（`lexer.js`。Go の仕様の Semicolons と同じ規則）で、行の終わりの `true`・`false`・生文字列の直後に `;` を足す（`patchSemicolons`）。行の終わりに足すので行・桁は変わらず、AST の `range` は元のソースの位置に戻す
4. **`@lezer/go` が誤りにしない構文エラー**は、木と字句を照らし合わせて見つける（`newlineError`：自動のセミコロンが `if`・`for`・`switch` の `{` の前・複合リテラル・引数・かっこの中に入る所）
5. **構文エラーの説明**は、本物の `go build` と同じ英語の文面（`syntax error: unexpected newline, expected { after if clause` など）と、初学者向けの日本語の説明を対にする。Phase 0 では、よくある 14 種を本物と同じ行・文面にした（`tests/syntax-errors/`）。分類できない誤りは `unexpected 字句` と書く（Phase 2 で広げる）
6. **まだ対応しない構文**は「〜はまだ対応していません」と説明する：ゴルーチン・チャネル・`select`（Phase 5）、型パラメータ（ジェネリクス）・型 `switch`・`goto`・メソッドの値と式・`import` の別名・複素数
7. **AST の名前**：意味が同じ構文には ESTree の名前を使う。Go 固有の構文には型を足した（表）

| Go の構文 | AST |
|---|---|
| `x := 1`・`var x int = 1` | `VariableDeclaration`（`kind` は `':='`・`'var'`。`declarations` は名前ごと。`a, b := f()` は `tupleInit`） |
| `a, b = b, a` | `AssignmentExpression`（`left`・`right` の代わりに `targets`・`values`） |
| `for … range` | `ForOfStatement`（`key`・`value`・`right`。各回の代入は `LoopBinding` のイベント） |
| `s[1:3]` | `SliceExpression`（Go 固有） |
| `T{…}` | `CompositeLiteral`（Go 固有） |
| `x.(T)` | `TypeAssertion`（Go 固有） |
| `defer f()` | `DeferStatement`（Go 固有。呼ぶときは `DeferredCall` のイベント） |
| `const`・`type` | `ConstDeclaration`・`TypeDeclaration`（Go 固有。評価器は何もしない） |
| `fallthrough` | `FallthroughStatement`（Go 固有） |
| 型を書いた所 | `TypeExpr`（`kind` は `name`・`pointer`・`slice`・`array`・`map`・`struct`・`func`・`iface`） |

## 影響

- `@lezer/go` の版を上げたら、`tests/parse.test.js`（読み違いの回避）と `tests/precedence.test.js`（乱数の式 1,500 個を本物と比べる）が、回避が要るかを教える
- 読めない形（`x < y == true` など）は、Phase 2 で「`@lezer/go` が読めない形」として説明を足すか、式の部分を字句から読む方法に変えるかを決める（このリポジトリで直す）
