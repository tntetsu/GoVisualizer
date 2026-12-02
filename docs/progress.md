# 進捗（ループが取る項目）

ループ（[loops/README.md](loops/README.md)）が上から順に、まだの項目を 1 つずつ取る。**項目の一覧を作る・変えるのは人とのセッション**（ループは、取った項目のチェックボックスしか変えない。スクリプトが確かめる）。
行の形：`- [ ] P2-NNN 題 — 済みの条件（試した回数: N）`。試した回数は、済まなかった回にスクリプトが上げ、3 回で人に返す。

## Phase 2：入門の範囲を埋める（2026-12-02 の案。田中さんの確認待ち）

エンジンがまだ扱えない書き方（`GoUnsupportedError`）と、入門で使う標準ライブラリの足りない所。どれも、本物の `go run`・`go build` と比べる例を足して済みとする。

- [x] P2-001 長さを書かない配列のリテラル `[...]int{1, 2, 3}` — `tests/cases/` の例が本物と同じ出力。型の位置の `var a [...]int` は本物と同じコンパイルエラー（試した回数: 0）
- [x] P2-002 メソッドの値（`f := c.Inc` のように呼ばずに使うメソッド。値・ポインタのレシーバの両方）— `tests/cases/` の例が本物と同じ出力（レシーバが写されるか共有されるかが分かる例）（試した回数: 0）
- [x] P2-003 import の別名（`import str "strings"`）— `tests/cases/` の例が本物と同じ出力。別名を使わないときは本物と同じコンパイルエラー（試した回数: 0）
- [ ] P2-004 型 switch（`switch v := x.(type)`。`case nil`・複数の型の `case`・`default`）— `tests/cases/` の例が本物と同じ出力。使わない `v` などのエラーが本物と同じ（試した回数: 0）
- [ ] P2-005 メソッドの式（`Counter.Inc`・`(*Counter).Inc`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [ ] P2-006 `init` 関数（`main` の前に、書いた順に呼ぶ。複数書ける）— `tests/cases/` の例が本物と同じ出力。`init` を呼ぶ・値として使うのは本物と同じエラー（試した回数: 0）
- [ ] P2-007 `sort.Slice`・`sort.SliceStable`・`sort.Sort`（`sort.Interface`）— `tests/cases/` の例が本物と同じ出力（試した回数: 0）
- [ ] P2-008 `strings` の残り（`LastIndex`・`TrimPrefix`・`TrimSuffix`・`Trim`・`TrimLeft`・`TrimRight`・`SplitN`・`EqualFold`・`IndexByte`・`ContainsRune`・`Title` を除く）— 本物と同じ出力（試した回数: 0）
- [ ] P2-009 `strconv` の残り（`ParseInt`・`ParseFloat`・`ParseBool`・`FormatInt`・`FormatFloat`・`Quote`。エラーの値の文面も）— 本物と同じ出力（試した回数: 0）
- [ ] P2-010 `bufio.Scanner` で入力を 1 行ずつ読む（`bufio.NewScanner(os.Stdin)`・`Scan`・`Text`。`.stdin` の例）— 本物と同じ出力（試した回数: 0）
- [ ] P2-011 エラーを包む（`fmt.Errorf` の `%w`・`errors.Is`・`errors.Unwrap`）— 本物と同じ出力（試した回数: 0）
- [ ] P2-012 エラーのあとの立ち直り方（phase1-report.md 3 節：誤りのある文のあとも調べ、そこで使った変数を「使っていない」と数えない）— `tests/compile-errors/` の例（`n := 3; var a [n]int; fmt.Println(a, n)`）で本物と同じ最初のエラー（試した回数: 0）
