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
- [ ] P2-030 import の別名を付けたパッケージの型（`import str "strings"` の `var b str.Builder`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [ ] P2-031 `strings.Title`・`strings.EqualFold` のまれな文字（タイトル文字・Unicode の大文字小文字の対応）と、`strconv.ParseFloat(s, 32)` の丸め — `tests/cases/` の例が本物と同じ出力（試した回数: 0）
