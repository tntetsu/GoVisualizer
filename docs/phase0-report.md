# Phase 0（スパイク）報告書（2026-12-01）

[開発計画書](development-plan.md) 4 節 Phase 0 の結果。目的は「共通の契約（TraceEvent・ESTree 名の AST・言語プロファイル）で Go を進めてよいか」の判断と、`@lezer/go` の評価、値の表現・静的な検査・本物との比べ方の決定（計画書 3 節）。

## 1. 結論

**計画どおり進めてよい（Go）。`@lezer/go` も採用してよい。ただし式の骨組みは組み直す（ADR-001）。**

- **JSInterpreter と JSVisualizer を 1 行も変えずに**、Go のエンジンを載せた画面が動いた。サンプル 18 本 × 全 12 タブ × 2 時点（途中・最後）で、ブラウザのエラーは 0 件
- **本物の Go との比較がすべて一致**：出力（バイト列）・終了コード・パニックの文面 47 本、コンパイルエラー 99 種・構文エラー 19 種の行と文面、乱数で作った式 1,500 個、**変数の状態の変化の列 35 本（Delve）**
- 値の表現（[ADR-002](adr/ADR-002-values.md)）：整数の幅と折り返し、**正確な定数**（`0.1 + 0.2` は定数なら `0.3`）、**バイトの列の文字列**（`len("あ")` は 3）、**本物と同じに伸びるスライスの容量**（`runtime.growslice` と同じ）、インターフェースの動的な型、本物と同じ文面のパニック
- **予想していなかった課題**：`@lezer/go` の式の木が、後置（呼び出し・添字・`.x`）を二項演算子より弱く結び付ける（`fib(n-1) + fib(n-2)` を `(fib(n-1) + fib)(n-2)` と読む）。ほかに、行の終わりの `true`・`false` の後にセミコロンを入れない、など（4 節）。どれも変換の側で回避した
- 12 タブのうち、構造が壊れたビューはない。Go で足りないのは**スライスの見せ方**（今は要素を写した別の箱に見え、元の配列との共有が見えない。3.3 節）。Phase 1 で画面に足す

## 2. 作ったもの

| ファイル | 行数 | 内容 |
|---|---|---|
| [src/engine/parse.js](../src/engine/parse.js) | 946 | `@lezer/go` の木 → ESTree 名の AST、式の骨組みの組み直し、セミコロンの補い、構文エラーの説明（本物の文面） |
| [src/engine/lexer.js](../src/engine/lexer.js) | 174 | 字句（自動のセミコロン）、リテラルの値 |
| [src/engine/check.js](../src/engine/check.js) | 1779 | 型の検査（式の型・定数の値・インターフェースの印・コンパイルエラー） |
| [src/engine/types.js](../src/engine/types.js)・[rat.js](../src/engine/rat.js) | 330 | Go の型、正確な小数の定数（有理数） |
| [src/engine/values.js](../src/engine/values.js)・[sizes.js](../src/engine/sizes.js) | 445 | 値の持ち方（整数の幅・バイトの列・箱・スライス・map・ポインタ）、型の大きさと `append` の容量 |
| [src/engine/interpreter.js](../src/engine/interpreter.js) | 1243 | 評価器（パニック・`defer`・`recover`・回ごとのループの変数・クロージャ・メソッド・インターフェース） |
| [src/engine/fmt.js](../src/engine/fmt.js)・[floatfmt.js](../src/engine/floatfmt.js) | 488 | `fmt`（`Println`・`Printf` の動詞・幅・`%v` の小数・`map` のキーの順・`String()`・`Error()`） |
| [src/engine/builtins.js](../src/engine/builtins.js)・[packages.js](../src/engine/packages.js) | 304 | `fmt`・`strings`・`strconv`・`math`・`errors`・`os`・`sort`・`unicode` の一部 |
| [src/engine/go-debugger.js](../src/engine/go-debugger.js) | 74 | 共通コアの `TraceDebugger` の派生 `GoDebugger`、ノードの分類 |
| [src/lang/go.js](../src/lang/go.js) | 174 | 言語プロファイル（値の見せ方は仮） |
| [scripts/build.mjs](../scripts/build.mjs) ほか | — | ビルド・撮影・画面の回帰（CppVisualizer から写した。`build.mjs`・`run.mjs`・`shot.mjs`・`capture-spike.mjs`・`capture-dom.mjs`・`lib/`） |
| [samples/go/](../samples/go/) | — | JS 版・C 版のサンプルに対応する 9 本と、Go 向けの 9 本（スライス・map・構造体とメソッド・インターフェース・error・defer と recover・文字列とルーン・ポインタ・クロージャ） |
| [tests/](../tests/) | — | 266 件（7 節） |

対象範囲は計画書 1 節の入門の Go のほぼ全部（`goto`・型 `switch`・ジェネリクス・メソッドの値を除く）。`fmt.Scan` も入力欄から読める。スパイクのコードは捨てずに Phase 2 の土台にする。

## 3. 共通化の検証

### 3.1 無改造で使えたもの

| 部品 | 結果 |
|---|---|
| 共通コア（`Recorder`・`Scope`・`createCloner`・制御シグナル・`TraceDebugger`・`finalizePartialTrace`） | そのまま使えた。`break L`・`continue L` のラベルは、制御シグナルの派生クラスで持った。複製の hook は配列の箱の情報（`__g`）を保つだけ |
| ステップ操作・humanStep | ノードの分類（`GO_NODE_CATEGORIES`）を渡すだけで動いた |
| 言語プロファイル（`valueModel`・`traceRowTypes`・`varType`・`syntaxTokens`・`editorExtension`・入力欄） | Java 版・C 版までに作った仕組みがそのまま使えた。`@codemirror/lang-go` で編集の色分けも Go になる |
| メモリのビューのポインタ（Cpp の Phase 1） | 変数・配列の要素を指すポインタの矢印、ヒープの箱（`&Node{…}`）と箱の番号がそのまま使えた（[画像](phase0/pointers-memory.png)・[二分木](phase0/binary-tree-memory.png)） |
| ビルド・撮影のスクリプト | CppVisualizer のものを写して、名前・ポート・サイトの数を直すだけで使えた |

### 3.2 共通コアで分かったこと

なし。

### 3.3 画面（JSVisualizer）の問題 → Phase 1 で決める

| ビュー | 結果 | Go 版での問題 |
|---|---|---|
| コールスタック・変数・実行トレース | ○（[画像](phase0/errors-callstack.png)） | 型は表示される（`int x`・`[]int s`・`error err`）。値の書き方（`&[1]`・`error("…")`）は仮 |
| 置換・式評価・配列・ヒートマップ・呼び出しツリー・ライフタイム・制御フロー | ○ | なし（ブラウザのエラー 0 件） |
| **メモリ** | △（[画像](phase0/slices-memory.png)） | **スライスが「要素を写した別の箱」に見え、元の配列との共有が見えない**（`s := arr[1:3]` の `s` が `arr` と別の箱になる）。`len`・`cap` は見出しの文字だけ。`append` で共有が切れる時が図で分からない |
| オブジェクト | ○ | なし |

## 4. `@lezer/go`（1.0.1）の評価

**採用を推奨する。ただし式の骨組みは組み直す**（[ADR-001](adr/ADR-001-parser-and-ast.md)）。

- 文・宣言・関数・メソッド・型・複合リテラル・関数リテラルは正しく読めた
- **式の木は優先順位を誤る**：

| 書いたもの | `@lezer/go` の木 | 正しい読み方 |
|---|---|---|
| `fib(n-1) + fib(n-2)` | `(fib(n-1) + fib)(n-2)` | 2 つの呼び出しの和 |
| `a > s[i]` | `(a > s)[i]` | `a > (s[i])` |
| `*p.x` | `(*p).x` | `*(p.x)` |
| `&a[0]` | `(&a)[0]` | `&(a[0])` |
| `-f(x)` | `(-f)(x)` | `-(f(x))` |

  → 式の木を平らにして、Go の優先順位で組み直す（約 150 行）。Cpp（字句から全部読み直した。約 300 行）より小さく済んだ。乱数の式 1,500 個を本物と比べるテストで確かめた
- **セミコロン**：行の終わりの `true`・`false`・生文字列の後に入れない（`found := false` の次の行が読めない）→ 読む前に `;` を補う
- **誤りにしないもの**：`if`・`for` の `{` を次の行に書いた・関数の外の `x := 1`・複合リテラルの中で `,` を忘れた改行 → 木と字句を照らし合わせて見つける
- **読めない形**：`x < y == true`、行の終わりの `true` の後に `[[2]int{…}]` を添字にする形 → 構文エラーになる（Phase 2 で扱いを決める）
- `[...]T` を `SliceType` と読む → 変換で配列にする

構文エラーの説明：よくある 14 種を、本物の `go build` と同じ行・文面にした（`unexpected newline, expected { after if clause` など）。分類できない誤りは `unexpected 字句`（Phase 2）。

## 5. 本物の Go との比較

計画書 3 節の方法がすべて実現できた（[ADR-004](adr/ADR-004-comparison-with-real-go.md)）。

| 比べるもの | 方法 | 結果 |
|---|---|---|
| 出力・終了コード・パニック | `go build` で作って実行し、標準出力のバイト列・終了コード・標準エラーの 1 行目を比べる（[tests/oracle.test.js](../tests/oracle.test.js)）。入力は `.stdin` | テストケース 29 本＋サンプル 18 本がすべて一致。整数のあふれ・`%v` の小数・`Printf` の動詞と幅・`map` のキーの順・`append` の容量・`defer` の順・`recover`・パニックの文面と終了コード 2 まで同じ |
| コンパイルエラー・構文エラー | 最初のエラーの行と文面（[tests/compile-errors.test.js](../tests/compile-errors.test.js)） | 99 種＋19 種すべて一致 |
| 演算子の優先順位 | 乱数で作った式 1,500 個（前置・後置・二項演算子すべて）を 1 つのプログラムにして比べる（[tests/precedence.test.js](../tests/precedence.test.js)） | すべて一致 |
| 変数の状態の変化 | **Delve をヘッドレス（JSON-RPC）で動かし**、1 行ずつ進めて引数とローカル変数を読む（[tests/tools/dlv-states.js](../tests/tools/dlv-states.js)・[tests/line-state.test.js](../tests/line-state.test.js)）。スライスの `len`・`cap` も比べる | 35 本すべて一致（初回は 1 本 1〜3 秒。結果はキャッシュする） |

比べて見つかり、直したもの（出力の比較では見えなかったものを含む）：

- 定数の計算を double で行っていた（`0.1 + 0.2` が `0.30000000000000004`）→ 有理数で正確に計算する
- `7 == 4 && f()` のように、定数の比較が定数でない `&&` の中にあると、定数の値が評価器に渡っていなかった（乱数の式のテストが見つけた）
- `recover` が返す値の動的な型（本物は `runtime.errorString`・`runtime.boundsError`）、`nil` の map への書き込みのパニックの文面（本物は `runtime error:` を付けない）
- クロージャの名前（本物と同じく `main.func1`）を、同じノードを 2 回数えて `main.func2` にしていた（Delve の比較が見つけた）
- `[]byte("abc")`（定数の文字列）の容量は長さちょうど、`[]rune(s)` は割り当ての大きさの区分に切り上げる

比べ方で決めたこと（本物の止まり方に合わせる。ADR-004）：関数に入った最初の停止は記録しない、クロージャが取り込んだ変数・1 行で書いた関数・パニックの後のフレームは比べない、比べるテストケースは 1 行 1 文で書く、など。

**本物と同じにできないもの**（ADR-002）：関数の外へ出ないスライスの最初の `append`・`[]rune(s)` の容量（本物はエスケープ解析で 32 バイトのスタックの領域を使う）。エンジンはヒープの規則に合わせ、比べるテストケースではスライスを `fmt.Println` に渡す形にした。

## 6. 決めたこと（ADR）

| # | 論点（計画書 3 節） | 決定 |
|---|---|---|
| 1 | パーサー | `@lezer/go` を使い、式の骨組みを組み直す。セミコロンを補い、`@lezer/go` が誤りにしない構文エラーを自前で見つける（[ADR-001](adr/ADR-001-parser-and-ast.md)） |
| 2 | 値の表現 | 整数は number か BigInt の正規形と型の幅、定数は正確、文字列はバイトの列、スライスは元の配列を共有し容量は本物と同じに伸ばす、`map` は入れた順（[ADR-002](adr/ADR-002-values.md)） |
| 3 | 静的な検査 | 型の検査を自前で書き、`go build` と同じ文面で、位置の順の最初のエラーを出す（[ADR-003](adr/ADR-003-type-check.md)） |
| 4 | 比較の方法 | `go build` の出力・終了コード・パニック、Delve の JSON-RPC で変数の状態の変化（[ADR-004](adr/ADR-004-comparison-with-real-go.md)） |

## 7. テスト

`npm test` で 266 件（本物の結果がキャッシュにあれば 1〜2 分。初回は go・Delve を動かして数分）。

| ファイル | 件数 | 内容 |
|---|---|---|
| `oracle.test.js` | 47 | 出力・終了コード・パニックを本物と比べる |
| `compile-errors.test.js` | 118 | コンパイルエラー・構文エラーの行と文面を本物と比べる |
| `line-state.test.js` | 35 | 変数の状態の変化の列を Delve と比べる |
| `precedence.test.js` | 1 | 乱数の式 1,500 個を本物と比べる |
| `parse.test.js` | 6 | `@lezer/go` の読み違いの回避、まだ対応しない構文の説明 |
| `adr-examples.test.js` | 14 | ADR-001〜003 の利用者に見える例 |
| `messages-en.test.js` | 1 | エラーを作る呼び出しに英語の文面があるか |
| `value-model.test.js` | 4 | 言語プロファイル（値の見せ方・ポインタの指す先・プロファイルの形・英語表示） |
| `engine.test.js` | 5 | 本物と比べられないもの（まだ対応しない形の説明・深い再帰・トレースのイベント） |
| `harness.test.js`・`docs.test.js` | 35 | ハーネス（hooks・CI・印・画面の道具）と文書の約束 |

`npm run coverage:check`：行 98.8%・分岐 89.7%。通っていない 63 行はすべて理由を登録した（`tests/coverage-allowlist.json`。検査が先に止める守りの行・`@lezer/go` が誤りにしたときの予備の説明など）。**カバレッジの抜けにテストを足すと、本物との食い違いがいくつも見つかった**（Cpp と同じ）：`x++`・`x += 1` は「変数を使った」に数える（`x = 2` だけが数えない。最初の理解が誤っていた）、`fmt.Scan` は読めない語を読み進めない、`String()` を持つ値の panic の書き方、`switch x` の後の改行は構文エラーでなく「`x` を使っていない」になる、`} else` の後の改行の `{` は誤りでない、Go 1.26 から `new(式)` が書ける、コンパイルエラーの文面 12 種の細部。

わざと壊す確認（mutation）に、エンジンの壊し方 16 通りを足した（優先順位・結合の向き・組み直しをやめる・セミコロン・整数の幅・定数・容量・共有・ループの変数・バイトの数え方・使わない変数・エラーの順・本物との比べ方）。ハーネスの 26 通りと合わせて 42 通り。

## 8. 残った課題

- **再帰の深さ**（ADR-005 の評価器の書き換えで直す）：150 段ほどで「関数の呼び出しが深くなりすぎました」と止まる（Go の 1 段の呼び出しに、評価器の JS の関数の呼び出しが数十段使われ、JS のスタックが先にあふれる）。CppVisualizer の評価器も同じ深さで止まる。入門の再帰（`fib(10)`・`factorial(10)`）は動くが、`sum(1000)` のような深い再帰は動かない。Phase 2 で、評価器の 1 段あたりの JS の呼び出しを減らせるかを調べる（このリポジトリで直す）
  - **12-01 追記**：ADR-005 の書き換えで、JS のスタックではあふれなくなった（`sum(1000)` が動く）。代わりに、記録のメモリが深さの 2 乗で増えることが分かり、変わっていない写しを共有して直した。時間の 2 乗も書き込みの追跡で直し、上限は 3,000 段（残りはトレースの形によるメモリの 2 乗。ADR-005 の「書き換えの結果」）
- **大きなスライスのメモリ**：トレースの各時点が、スライスの元の配列を複製する（全状態を記録する方式の費用）。要素が数千のスライスに何千回も `append` すると、メモリが足りなくなる（1,200 回は動く）。Phase 2 で上限と説明を決める（このリポジトリで直す）。**12-01 追記**：暫定の上限 2^20 個を入れた（HAR-004）
- **エスケープ解析による容量の違い**（ADR-002）、**`@lezer/go` が読めない形**（ADR-001）、**分類できない構文エラーの文面**（Phase 2）
- メモリのビューのスライスの見せ方（3.3 節）は Phase 1。台帳への登録は、Phase 1 を始めるときに確かめる

## 9. 計画への反映

- **Phase 1（土台の調整）**：メモリのビューで、スライスを「元の配列のどこからどこまで」として描く（`len` と `cap` の範囲、同じ元の配列を共有する 2 つのスライス、`append` で新しい配列に移った時）。言語プロファイルに渡す形（`valueModel` にスライスの元の配列と範囲を尋ねる関数を足すなど）を決め、JS 版・Python 版・Java 版・C/C++ 版の画面が変わらないことを確かめ、タグを付ける
- **Phase 2〜4（ループ）**：スパイクのコードを土台にする。残りは、構文エラーの説明を広げる、`go vet` の警告の扱い、値の書き方の仕上げ（`&[1]` を `&nums[1]` に）、`strings.Builder`・`sort.Slice` など、サンプルとマニュアル

## 10. 再現方法

```bash
npm install                         # 兄弟ディレクトリに ../JSInterpreter-core・../JSVisualizer-multilang が必要
npm test                            # 266 件（go・dlv が必要）
npm run coverage:check              # カバレッジの抜けの確認
node scripts/build.mjs --serve      # http://127.0.0.1:8129/
node scripts/run.mjs samples/go/01_fibonacci.go          # エンジンだけで実行
node scripts/capture-spike.mjs <出力先>                  # 全サンプル × 全タブのスクリーンショットとブラウザのエラー
node scripts/shot.mjs 30_slices --human 12 --tab memory  # 1 つの場面のスクリーンショット
go run main.go                                          # 本物で実行（比較の正解）
```
