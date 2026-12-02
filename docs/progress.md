# 進捗（ループが取る項目）

ループ（[loops/README.md](loops/README.md)）が上から順に、まだの項目を 1 つずつ取る。**項目の一覧を作る・変えるのは人とのセッション**（ループは、取った項目のチェックボックスしか変えない。スクリプトが確かめる）。
行の形：`- [ ] P2-NNN 題 — 済みの条件（試した回数: N）`。試した回数は、済まなかった回にスクリプトが上げ、3 回で人に返す。

## Phase 2：入門の範囲を埋める（2026-12-02。田中さんが確認した。P2-013〜015 は最初の起動でループが見つけた課題）

エンジンがまだ扱えない書き方（`GoUnsupportedError`）と、入門で使う標準ライブラリの足りない所。どれも、本物の `go run`・`go build` と比べる例を足して済みとする。

- [x] P2-001 長さを書かない配列のリテラル `[...]int{1, 2, 3}` — `tests/cases/` の例が本物と同じ出力。型の位置の `var a [...]int` は本物と同じコンパイルエラー（試した回数: 0）
- [x] P2-002 メソッドの値（`f := c.Inc` のように呼ばずに使うメソッド。値・ポインタのレシーバの両方）— `tests/cases/` の例が本物と同じ出力（レシーバが写されるか共有されるかが分かる例）（試した回数: 0）
- [x] P2-003 import の別名（`import str "strings"`）— `tests/cases/` の例が本物と同じ出力。別名を使わないときは本物と同じコンパイルエラー（試した回数: 0）
- [x] P2-004 型 switch（`switch v := x.(type)`。`case nil`・複数の型の `case`・`default`）— `tests/cases/` の例が本物と同じ出力。使わない `v` などのエラーが本物と同じ（試した回数: 0）
- [x] P2-005 メソッドの式（`Counter.Inc`・`(*Counter).Inc`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [x] P2-006 `init` 関数（`main` の前に、書いた順に呼ぶ。複数書ける）— `tests/cases/` の例が本物と同じ出力。`init` を呼ぶ・値として使うのは本物と同じエラー（試した回数: 0）
- [ ] P2-007 `sort.Slice`・`sort.SliceStable`・`sort.Sort`（`sort.Interface`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [ ] P2-008 `strings` の残り（`LastIndex`・`TrimPrefix`・`TrimSuffix`・`Trim`・`TrimLeft`・`TrimRight`・`SplitN`・`EqualFold`・`IndexByte`・`ContainsRune`・`Title` を除く）— 本物と同じ出力（試した回数: 0）
- [ ] P2-009 `strconv` の残り（`ParseInt`・`ParseFloat`・`ParseBool`・`FormatInt`・`FormatFloat`・`Quote`。エラーの値の文面も）— 本物と同じ出力（試した回数: 0）
- [ ] P2-010 `bufio.Scanner` で入力を 1 行ずつ読む（`bufio.NewScanner(os.Stdin)`・`Scan`・`Text`。`.stdin` の例）— 本物と同じ出力（試した回数: 0）
- [ ] P2-011 エラーを包む（`fmt.Errorf` の `%w`・`errors.Is`・`errors.Unwrap`）— 本物と同じ出力（試した回数: 0）
- [ ] P2-012 エラーのあとの立ち直り方（phase1-report.md 3 節：誤りのある文のあとも調べ、そこで使った変数を「使っていない」と数えない）— `tests/compile-errors/` の例（`n := 3; var a [n]int; fmt.Println(a, n)`）で本物と同じ最初のエラー（試した回数: 0）
- [ ] P2-013 パッケージを値として使ったとき（`fmt.Println(fmt)`・`x := fmt`）の英語の文面を本物（go1.27 の `use of package fmt not in selector`）と同じにする（`src/engine/check.js`）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [ ] P2-014 同じ文に別のエラーがあっても、その文の中の import の別名を「使っていない」と数えない（P2-012 と同じ立ち直り方の課題。P2-012 の後に取る）— `tests/compile-errors/` の例が本物と同じ最初のエラー（試した回数: 0）
- [ ] P2-015 関数の値を受ける引数（`func apply(f func(int) int, x int)`）を、変数の状態の比較で扱う（Delve は関数の最初の行でその引数を `nil` と読む）。扱い方を `tests/tools/dlv-states.js` のコメントに書く — 関数の値を引数に渡す `tests/cases/` の例が、`tests/line-state.test.js` の比較で一致する（`_nostate` にしない）（試した回数: 0）
