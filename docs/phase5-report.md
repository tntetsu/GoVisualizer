# Phase 5（ジェネリクス）報告書（2026-12-03）

[開発計画書](development-plan.md) 4 節 Phase 5 の結果。型パラメータ（ジェネリクス）を本物の Go と同じに動かし、画面では「型引数が何に決まったか」を見せる。
設計（[ADR-007](adr/ADR-007-generics.md)）は人とのセッションで決め、エンジンの作業はすべてループに任せた（2026-12-03 に田中さんが決めた）。

## 1. 結論

**完了条件（本物の Go との比較テストがすべて通る）を満たした。** 6 項目（P5-001〜006）はループの 8 回目の起動で、すべて 1 回目で済んだ。画面（JSVisualizer の作業ブランチ）・共通コアは変えていない。

| 項目 | 結果 |
|---|---|
| 総称関数 | 宣言と呼び出し、型引数を書く形（`Max[int](3, 5)`）・推論（`Max(3, 5)`）・一部だけ書く形 |
| 制約 | `any`・`comparable`・型の和（`int \| float64`・`~int`）・メソッドを持つインターフェース・`cmp.Ordered`。本体で使える演算子は制約で決まる |
| 推論 | 本物の順（型のある引数 → 制約の 1 つの型 → 定数の既定の型）。関数の型 `func(T) U`・`map[K]V` の引数からも |
| 総称型 | `type Stack[T any] struct{…}`・`Pair[K, V]` とそのメソッド（`func (s *Stack[T]) Push(v T)`）、`var z T`。`%T` は `main.Pair[string,int]` |
| 標準パッケージ | `cmp`（`Compare`・`Less`）、`slices`（`Sort`・`SortFunc`・`Contains`・`Index`・`Max`・`Min`・`Reverse`・`Equal`・`BinarySearch`）。`SortFunc` は比べる関数を呼ぶ順も本物と同じ（本物の pdqsort を写した） |
| エラー | `does not satisfy`・`cannot infer T`・`mismatched types … (cannot infer T)`・`cannot use generic type … without instantiation` など、英語は本物の文面（`tests/compile-errors/` 185〜229） |
| サンプル | `40_generics`（`Max`・`Map`・`Stack[T]`・`slices`）。31 本に |
| マニュアル・README | 「使える Go の範囲」「まだ使えないもの」をジェネリクスに合わせて直した |

## 2. 画面での見せ方（ADR-007 の案 A）

- 呼び出しの名前に、推論したものも含めて決まった型引数を付ける。`Max(3, 7)` と書いても、コールスタック・呼び出しツリー・ライフタイムには `Max[int](3, 7)` と出る
- 変数は実際の型で書く（`int a = 3`。`T a` とは書かない）。名前の `[int]` と合わせて「`T` が `int` に決まった」と読める
- 総称型の値は `Stack[string]{items: nil}`、メソッドの名前は `(*Stack[string]).Push`

人のセッションが `40_generics` をブラウザで開いて確かめた：コールスタックに `Max[int](3, 7)` と `int a = 3`・`int b = 7`、
メモリのビューに `Map[string, int](…)` のフレームと、スライスの `ptr` から元の配列への矢印（ADR-006 の見せ方のまま）。
`tests/adr-examples.test.js` の ADR-007 例 1〜4 が、名前・変数の型・値・エラーを確かめる。

## 3. ループで進めた結果

| 回 | 項目 | 時間 | 費用 |
|---|---|---|---|
| 0057 | P5-001 総称関数の骨組み | 約 16 分 | 2.71 ドル |
| 0058 | P5-002 制約 | 約 18 分 | 2.41 ドル |
| 0059 | P5-003 推論とそのエラー | 約 10 分 | 1.39 ドル |
| 0060 | P5-004 総称型 | 約 16 分 | 2.38 ドル |
| 0061 | P5-005 `cmp`・`slices` | 約 18 分 | 1.99 ドル |
| 0062 | P5-006 サンプル・マニュアル・README | 約 8 分 | 1.24 ドル |

- 計 1 時間 25 分（16:08〜17:33）、12.12 ドル。inbox なし、hook が止めた回もない
- 1 回の費用は Phase 2 の項目（約 1.3 ドル）のおよそ倍。パーサー・型の検査・評価器をまたいで直す項目だった
- 0057 が ADR-007 の例のテストを足し、ADR の見出しを「利用者に見える例」に改めた（ADR に書いた手順のとおり）
- 人の介入は、設計の 3 つの決定（見せ方・範囲・進め方）と、push・起動の許可だけ（[loops/interventions.md](loops/interventions.md)）

比べる相手：Java・C++ の版には、自分で書く総称クラス・テンプレートの手本がない（ADR-007 の背景）。Go が最初の言語になった。

## 4. 確認

- 各回が、3 つの確認（`npm run coverage:check`・`npm run test:dom`・わざと壊す確認（mutation））を通してからコミットした
- 人のセッション：31 本 × 全タブ（744 枚）のスクリーンショットでブラウザのエラー 0 件（`node scripts/capture-spike.mjs`）、マニュアルの画像を撮り直した（変わったのは実行画面の 2 枚だけ）

## 5. 残った課題

各回が「本物と違うまま残した」と書いたこと（詳しくは [handoff-history.md](handoff-history.md) の 12-03 の 8 回目の起動の節）。どれもこのリポジトリで直す。

- `f := Max[int]`（総称関数を値として取り出す）が `without instantiation` の誤ったエラーになる。マニュアルには「まだ使えない」と書いた
- 制約の中の型パラメータ（`[S ~[]E, E any]`）、総称関数の本体の中での `slices` の呼び出し、`xs...` からの推論
- 使われない総称型のメソッドの本体を検査しない、`List[int](x)` の変換、パッケージの総称型
- 単項演算子（`-x`）・`T(x)`・`nil` との比較は、型パラメータのままでは検査しない（型引数ごとの写しで検査する）
- エラーの文面で `rune`・`byte` を `int32`・`uint8` と書く（Phase 0 からの既知の違い）
- `slices.Sort` の -0・NaN の並び、`strings.Compare`
- ほかの言語に同じ見せ方を回す（ADR-007 の決定の 7）：Java は XR-024、C++ は XR-025

## 6. 再現方法

```bash
npm test                                         # 本物の go run・Delve との比較を含む
node scripts/run.mjs samples/go/40_generics.go   # エンジンだけで実行
node scripts/shot.mjs 40_generics --human 3      # コールスタックの Max[int](3, 7)
node scripts/capture-spike.mjs <出力先>          # 31 本 × 全タブのスクリーンショットとブラウザのエラー
```

## 追記（2026-12-03）：公開と HAR-013

田中さんの指示（「全て進めて」）で公開した。その前に、8 回目の起動のコミット（1ffff2c）の CI が、変数の状態の比較（`11_sort_structs`）で落ちていた。
Delve が複数の行にまたがる変数の宣言の途中の行で止まり、まだ代入していない変数のごみを読んでいた（ごみが出るかは実行ごとに変わり、手元はキャッシュで隠れていた）。
比べ方の道具を直し、決まった結果になる単体のテストとわざと壊す確認で見張る形にした（[HAR-013](harness/HAR-013-delve-reads-multiline-declaration.md)、529ee72）。
CI が通ってから公開のワークフローを手動で実行し（run 47117526435）、公開したサイトで `40_generics` を実行して、コールスタックの `Max[int](3, 7)` とブラウザのエラー 0 件を確かめた。

