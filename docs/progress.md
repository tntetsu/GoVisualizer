# 進捗（ループが取る項目）

ループ（[loops/README.md](loops/README.md)）が上から順に、まだの項目を 1 つずつ取る。**項目の一覧を作る・変えるのは人とのセッション**（ループは、取った項目のチェックボックスしか変えない。スクリプトが確かめる）。
行の形：`- [ ] P2-NNN 題 — 済みの条件（試した回数: N）`。試した回数は、済まなかった回にスクリプトが上げ、3 回で人に返す。

## Phase 2：入門の範囲を埋める（2026-12-02。田中さんが確認した。P2-013〜015 は最初の起動で、P2-016〜022 は 2 回目の起動でループが見つけた課題。P2-023〜031 は 3・4 回目の起動でループが残した課題を、12-03 に田中さんの「進めてください」で人のセッションが項目にした）

エンジンがまだ扱えない書き方（`GoUnsupportedError`）と、入門で使う標準ライブラリの足りない所。どれも、本物の `go run`・`go build` と比べる例を足して済みとする。

- [x] P2-001 長さを書かない配列のリテラル `[...]int{1, 2, 3}` — `tests/cases/` の例が本物と同じ出力。型の位置の `var a [...]int` は本物と同じコンパイルエラー（試した回数: 0）
- [x] P2-002 メソッドの値（`f := c.Inc` のように呼ばずに使うメソッド。値・ポインタのレシーバの両方）— `tests/cases/` の例が本物と同じ出力（レシーバが写されるか共有されるかが分かる例）（試した回数: 0）
- [x] P2-003 import の別名（`import str "strings"`）— `tests/cases/` の例が本物と同じ出力。別名を使わないときは本物と同じコンパイルエラー（試した回数: 0）
- [x] P2-004 型 switch（`switch v := x.(type)`。`case nil`・複数の型の `case`・`default`）— `tests/cases/` の例が本物と同じ出力。使わない `v` などのエラーが本物と同じ（試した回数: 0）
- [x] P2-005 メソッドの式（`Counter.Inc`・`(*Counter).Inc`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-006 `init` 関数（`main` の前に、書いた順に呼ぶ。複数書ける）— `tests/cases/` の例が本物と同じ出力。`init` を呼ぶ・値として使うのは本物と同じエラー（試した回数: 0）
- [x] P2-007 `sort.Slice`・`sort.SliceStable`・`sort.Sort`（`sort.Interface`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-008 `strings` の残り（`LastIndex`・`TrimPrefix`・`TrimSuffix`・`Trim`・`TrimLeft`・`TrimRight`・`SplitN`・`EqualFold`・`IndexByte`・`ContainsRune`・`Title` を除く）— 本物と同じ出力（試した回数: 0）
- [x] P2-009 `strconv` の残り（`ParseInt`・`ParseFloat`・`ParseBool`・`FormatInt`・`FormatFloat`・`Quote`。エラーの値の文面も）— 本物と同じ出力（試した回数: 0）
- [x] P2-010 `bufio.Scanner` で入力を 1 行ずつ読む（`bufio.NewScanner(os.Stdin)`・`Scan`・`Text`。`.stdin` の例）— 本物と同じ出力（試した回数: 0）
- [x] P2-011 エラーを包む（`fmt.Errorf` の `%w`・`errors.Is`・`errors.Unwrap`）— 本物と同じ出力（試した回数: 0）
- [x] P2-012 エラーのあとの立ち直り方（phase1-report.md 3 節：誤りのある文のあとも調べ、そこで使った変数を「使っていない」と数えない）— `tests/compile-errors/` の例（`n := 3; var a [n]int; fmt.Println(a, n)`）で本物と同じ最初のエラー（試した回数: 0）
- [x] P2-013 パッケージを値として使ったとき（`fmt.Println(fmt)`・`x := fmt`）の英語の文面を本物（go1.27 の `use of package fmt not in selector`）と同じにする（`src/engine/check.js`）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-014 同じ文に別のエラーがあっても、その文の中の import の別名を「使っていない」と数えない（P2-012 と同じ立ち直り方の課題。P2-012 の後に取る）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-015 関数の値を受ける引数（`func apply(f func(int) int, x int)`）を、変数の状態の比較で扱う（Delve は関数の最初の行でその引数を `nil` と読む）。扱い方を `tests/tools/dlv-states.js` のコメントに書く — 関数の値を引数に渡す `tests/cases/` の例が、`tests/line-state.test.js` の比較で一致する（`_nostate` にしない）（試した回数: 0）
- [x] P2-016 `any` の値と型のない定数の演算（`var v any = 1; _ = v + 1`）の英語の文面を本物（`mismatched types any and untyped int`）と同じにする — `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-017 値の switch で `default` が 2 つ・条件が nil のときも、後の case を調べ、使っていない import を先に出さない（P2-012 と同じ立ち直り方の課題。P2-012 の後に取る）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-018 変数の状態の比較で、同じ時点に 2 つの変数が現れたときの並び順を Delve とそろえる（`switch y := a; t := y.(type)`）— その形の `tests/cases/` の例が、`tests/line-state.test.js` の比較で一致する（`_nostate` にしない）（試した回数: 0）
- [x] P2-019 インターフェースのメソッドの式（`Stringer.String`・`f := fmt.Stringer.String`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-020 関数リテラルを違う関数の型に渡したときの英語の文面を本物と同じにする（本物は `func(a, b int) int {…}`・`func(a int, b int) int` と引数の名前つきで書く）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-021 `strings.Repeat` の負の回数のパニックの文面を本物と同じにする（`runtime error:` を付けない。`errorPanic`）— `tests/cases/` のパニックの例が本物と同じ出力と終了コード（試した回数: 0）
- [x] P2-022 `sort.Stable`・`sort.Reverse`・埋め込んだインターフェースのメソッドを `sort.Sort` から呼ぶ — `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-023 インターフェースの埋め込み（`type Named interface { Stringer; Name() string }`・`error` を埋め込む形）— `tests/cases/` の例が本物と同じ出力。埋め込んだメソッドが足りない型を代入したときの英語の文面が本物と同じ（試した回数: 0）
- [x] P2-024 `errors.As`・`errors.Join` と、`strconv` のエラーの値を本物と同じ `*strconv.NumError`（`Func`・`Num`・`Err`。`errors.Is(err, strconv.ErrSyntax)`・`errors.As` で取り出す）にする — `tests/cases/` の例が本物と同じ出力（`%T` も）（試した回数: 0）
- [x] P2-025 `bufio` の残り（`bufio.NewReader(os.Stdin)` の `ReadString('\n')`・`Scanner` の `Split(bufio.ScanWords)`・`Bytes`）— `.stdin` の例が本物と同じ出力（試した回数: 0）
- [x] P2-026 `fmt.Scan` と `bufio.Scanner` を混ぜて読んだときの順序を本物と同じにする（本物は `Scanner` が先に入力をまとめて読む）— `.stdin` の例が本物と同じ出力（試した回数: 0）
- [x] P2-027 インターフェースの値の大小の比較（`var v any = 1; _ = v < 1`）を本物と同じエラー（`operator < not defined on interface`）にし、空でないインターフェースと文字列・真偽の定数の演算（`var e error; _ = e + "a"`）の英語の文面を本物と同じにする — `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-028 メソッドの引数の型だけが違う型をインターフェースに代入したときの英語の文面を本物（`(wrong type for method M)`）と同じにする（エンジンは `(missing method M)`）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-029 Delve との変数の状態の比較が食い違う 2 つの形（構造体のスライスを range する前のゼロ値の変数・1 行に同じ関数を 3 回呼ぶ）を調べ、比べ方かエンジンを直す — その形の `tests/cases/` の例が、`tests/line-state.test.js` の比較で一致する（`_nostate` にしない）（試した回数: 0）
- [x] P2-030 import の別名を付けたパッケージの型（`import str "strings"` の `var b str.Builder`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-031 `strings.Title`・`strings.EqualFold` のまれな文字（タイトル文字・Unicode の大文字小文字の対応）と、`strconv.ParseFloat(s, 32)` の丸め — `tests/cases/` の例が本物と同じ出力（試した回数: 0）

## Phase 4：アプリ（2026-12-03。田中さんが決めた。開発計画書の 4 節。道具（マニュアルの撮影・形のテスト・公開のジョブ・マニュアルの骨組み・README）は人とのセッションで写した）

サンプルは `samples/go/` に置き、`samples/go/samples.json` に足す。サンプルは本物の `go run` と出力（`tests/oracle.test.js`）・Delve の変数の状態（`tests/line-state.test.js`）を比べ、
画面の回帰（`npm run test:dom`）が全タブを新しいサンプルとして撮る（ブラウザのエラー 0 件）。サンプルの数と分類の表は、マニュアルの日本語版・英語版の両方に合わせる（`tests/manual.test.js`）。
番号は Java・C と同じ（CppVisualizer の `samples/c/` が手本）。マニュアルは `manual/manual.html`・`manual.en.html` の `class="todo"` の段落を、日本語版・英語版の両方で同じ節を書いて置き換える（本文に書いたことは、エンジン・画面で確かめる）。

- [x] P4-001 `04_euclid_recursive`（ユークリッドの互除法の再帰）— サンプルが本物と同じ出力・状態で、マニュアルの数と表が合う（試した回数: 0）
- [x] P4-002 `06_selection_sort`（選択ソート）— 同上（試した回数: 0）
- [x] P4-003 `07_linear_search`（線形探索）— 同上（試した回数: 0）
- [x] P4-004 `09_quick_sort`（クイックソート）— 同上（試した回数: 0）
- [x] P4-005 `11_sort_structs`（構造体のスライスを数値のキーで並べ替える。`sort.Slice`）・`18_sort_by_string_key`（文字列のキー）— 同上（試した回数: 0）
- [x] P4-006 `12_closure`（今の `38_closures` を移す。JS の Closure に当たる番号。samples.json の分類も直す）— 同上（試した回数: 0）
- [x] P4-007 `24_struct_embedding`（JS・Java の Class & Inheritance の代わり：構造体の埋め込みとメソッドの昇格、インターフェースで呼び分ける）— 同上（試した回数: 0）
- [x] P4-008 学習課題 `20_study_warmup`〜`23_study_task3`（JS・Python・Java・C と同じ問い。Task 1 のバグも同じ。CppVisualizer の `samples/c/20〜23` が手本）— 同上（試した回数: 0）
- [x] P4-009 入力のサンプル `39_scanner_input`（`bufio.Scanner` で行を読む。`.stdin` を添える）— 同上（試した回数: 0）
- [x] P4-010 samples.json の分類を JS・C と同じ並びにする（Search・Sort (basic)・Sort (advanced)・Sort (structs)・Math / Algorithms・Data Structures・Go・Study Tasks）。マニュアルの分類の表も合わせる — `tests/manual.test.js` が通り、画面のサンプル選択が新しい並び（試した回数: 0）
- [x] P4-011 マニュアル：使える Go の範囲の表と、本物の Go と違うところ（`class="todo"` の P4-011。表の各行のコードは日本語版・英語版で同じ）— `tests/manual.test.js` が通る（試した回数: 0）
- [x] P4-012 マニュアル：入力を読むとき（`fmt.Scan`・`bufio.Scanner`・`bufio.Reader`、入力が足りないとき）— 同上（試した回数: 0）
- [x] P4-013 マニュアル：エラーの表（Syntax Error・Compile Error（使っていない変数・import）・Runtime Error（panic と recover））— 同上（試した回数: 0）
- [x] P4-014 マニュアル：値の書き方の表（スライス・配列・map・構造体・ポインタ・nil・インターフェース・型）— 同上（試した回数: 0）
- [x] P4-015 マニュアル：スライスのメモリの見方（`len`・`cap`・`ptr`、`append` で共有が切れる時、`s[i:j]`）と HEAP の箱の番号 — 同上（試した回数: 0）
- [x] P4-016 マニュアル：困ったとき（Go に特有のもの）を表に足し、`class="todo"` の段落がなくなる — 同上。`manual/manual.html` に `class="todo"` が残っていない（試した回数: 0）

## Phase 2〜3 の残り（Phase 4 の後に取る。2026-12-03、5 回目の起動でループが残した課題を、田中さんの「案のとおりで」で人のセッションが項目にした）

上から順に取るので、Phase 4 の項目を足したあとは、そちらが先になる。

- [x] P2-032 ソースの途中の BOM（U+FEFF）を、本物と同じく `invalid BOM in the middle of the file` で止める — `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-033 `strings.Reader`・`strings.NewReader`（`bufio.NewScanner(strings.NewReader(s))` で文字列を 1 行ずつ読む形を含む）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-034 インターフェースの型の変数を、エラーの文面で本物と同じく `(variable of interface type any)` と書く（`v + w` など。ほかの文面への効き方も確かめる）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [x] P2-035 `fmt.Scan` の数の読み方を本物と同じにする（int の `0x`・`0b`・`0o`・先頭の `0`（8 進）・`_`、float は数の文字だけを読む（`1.5abc`）、int の範囲の外）— `.stdin` の例が本物と同じ出力（試した回数: 0）
- [x] P2-036 `*bufio.Reader` の残りのメソッド（`ReadLine`・`ReadRune`・`ReadByte` など、入門で使うもの）— `.stdin` の例が本物と同じ出力（試した回数: 0）
- [x] P2-037 recover した値でもう一度 panic したときの本物の文面（`[recovered, repanicked]`）— `tests/cases/` のパニックの例が本物と同じ出力と終了コード（試した回数: 0）
- [x] P2-038 `errors.As` が、エラーの `As(any) bool` のメソッドも使う — `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-039 fmt の `String()`・`Error()` と型アサーションが、構造体に埋め込んだフィールドのメソッドも探す（interpreter.js の `findMethod`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）

## Phase 5：ジェネリクス（2026-12-03。ADR-007。田中さんが決めた。エンジンの作業をループに任せる）

ADR-007 の範囲。どれも本物の `go run`（出力・`%T`）と比べる例を足し、コールスタックの名前（`Max[int]`）と変数の型（実際の型）が ADR-007 の 1 のとおりかを `tests/adr-examples.test.js` の ADR-007 の例で確かめる。

- [ ] P5-001 総称関数の骨組み：型パラメータのある関数の宣言と呼び出し（型引数を書く `Max[int](3, 5)`・推論 `Max(3, 5)`）、制約 `any`・`cmp.Ordered`。parse.js の「まだ対応していません」を外す。コールスタックの名前は `Max[int]`、変数は実際の型 — `tests/cases/` の例が本物と同じ出力。ADR-007 の例のテスト（`'ADR-007 例`）が通る（試した回数: 0）
- [ ] P5-002 制約：型の和（`int | float64`・`~int | ~float64`）・`comparable`・メソッドを持つインターフェース。本体で使える演算子は制約で決まる（`+` が使える・`<` が使えない）— `tests/cases/` の例が本物と同じ出力、`tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [ ] P5-003 推論とそのエラー：型の決まっていない定数の既定の型、型引数を一部だけ書く形、`cannot infer T`・`mismatched types … (cannot infer T)`・`does not satisfy` — `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [ ] P5-004 総称型：型パラメータのある構造体（`Stack[T]`・`Pair[K, V]`）とそのメソッド（`func (s *Stack[T]) Push(v T)`）、`var z T`・`T(x)`。`%T` は `main.Pair[string,int]`、値は `Stack[string]{…}`。`cannot use generic type … without instantiation` — 例が本物と同じ（試した回数: 0）
- [ ] P5-005 `cmp`（`Compare`・`Less`）と `slices`（`Sort`・`SortFunc`・`Contains`・`Index`・`Max`・`Min`・`Reverse`・`Equal`・`BinarySearch`）— `tests/cases/` の例が本物と同じ出力（`SortFunc` は比べる関数を呼ぶ順も本物と同じ）（試した回数: 0）
- [ ] P5-006 サンプル `40_generics`（総称関数・総称型・`slices`）と、マニュアルの「使える Go の範囲」「まだ使えないもの」・README を直す — サンプルが本物と同じ、`tests/manual.test.js` が通る（試した回数: 0）
