# Phase 4（アプリ）報告書（2026-12-03）

[開発計画書](development-plan.md) 4 節 Phase 4 の結果。サンプル・マニュアル（日本語・英語）・README・公開の準備をそろえた。
Go の Phase 4 は、ほかの多言語版と違い、**道具を人とのセッションで写し、中身（サンプル・マニュアルの文章）をループに任せた**（2026-12-03 に田中さんが決めた）。

## 1. 結論

**完了条件（全サンプル × 全タブでブラウザのエラー 0 件、マニュアルの形のテスト）を満たした。** 公開（GitHub Pages）は、リポジトリを公開するかを田中さんが決めてから、手動で行う（5 節）。

| 項目 | 結果 |
|---|---|
| サンプル | JS 版の組み込みサンプルに対応する 20 本（01〜14・18〜24。Java・C と同じ番号）と、Go 向けの 10 本、計 30 本（2 節） |
| マニュアル | 日本語・英語（`manual/manual.html`・`manual.en.html`）、スクリーンショット 20 枚 × 2 言語（3 節） |
| README | 日本語・英語（`README.md`・`README.en.md`） |
| 公開の準備 | CI（`.github/workflows/ci.yml`）に、手動で実行したときだけ動く公開のジョブを足した（5 節） |
| 画面の確認 | 30 本 × 全タブ（721 枚）でブラウザのエラー 0 件（`node scripts/capture-spike.mjs`） |
| テスト | `npm test` 480 件（マニュアルの形のテスト 13 件を足した）。わざと壊す確認（mutation）80 通り |

## 2. サンプル

すべて本物の `go run` と出力・終了コード（`tests/oracle.test.js`）、Delve の変数の状態の変化（`tests/line-state.test.js`）を比べている。分類（`samples/go/samples.json`）は JS・C と同じ並び。

| JS 版 | Go 版 | 備考 |
|---|---|---|
| 探索・ソート・数学・データ構造 | 同じ名前の 13 本（01〜10・13・14・19） | 二分木・連結リストは `&Node{…}` と構造体へのポインタ |
| Sort objects（数値・文字列のキー） | `11_sort_structs`・`18_sort_by_string_key` | 構造体のスライスを `sort.Slice` で並べ替える |
| Closure | `12_closure` | Phase 0 の `38_closures` を移した |
| Class & Inheritance | `24_struct_embedding` | Go に継承はないので、構造体の埋め込みとメソッドの昇格、インターフェースで呼び分ける（Java の 24 と同じ番号） |
| 学習課題 4 本（Warm-up・Task 1〜3） | `20_study_warmup`〜`23_study_task3` | JS・Python・Java・C と同じ問い（Task 1 のバグも同じ） |

Go 向け：スライス（`30`）、`map`（`31`）、構造体とメソッド（`32`）、インターフェース（`33`）、エラー（`34`）、`defer` と `recover`（`35`）、文字列とルーン（`36`）、ポインタ（`37`）、入力（`39_scanner_input`。`bufio.Scanner`、`.stdin` つき）。

## 3. マニュアル

CppVisualizer の C 版のマニュアル（JavaVisualizer のものがもと）を写し、画面の使い方の節は Go の例に書き換えた（人とのセッション）。Go に特有の 6 か所は `class="todo"` の段落にして、ループが書いた：

| 項目 | 節 |
|---|---|
| P4-011 | 使える Go の範囲の表（型・文・式・関数とメソッド・組み込みの関数・標準パッケージ・まだ使えないもの）と、本物の Go と違うところ（`map` の繰り返しの順・アドレスの数） |
| P4-012 | 入力を読むとき（`fmt.Scan`・`bufio.Scanner`・`bufio.Reader`、入力が足りないとき） |
| P4-013 | エラーの表（Syntax Error・Compile Error（使っていない変数・`import`）・Runtime Error（panic））と `recover` の例 |
| P4-014 | 値の書き方の表（数・文字列・配列とスライス・`map`・構造体・ポインタ・`nil`・インターフェース・型） |
| P4-015 | スライスのメモリの見方（`len`・`cap`・`ptr`・帯、`s[i:j]`、`append` で共有が切れる時）と HEAP の箱の番号 |
| P4-016 | 困ったとき（使っていない変数・`import` のエラー、まだ対応していない書き方、ゴルーチン、入力が足りない） |

人のセッションが全体を通して読み、本物の文面（`declared and not used: x`・`index out of range [3] with length 3`）、`fmt.Scan` が入力の足りないときに `EOF` を返すこと、
サンプル「Slices」の `cap` が 1・2・4・4・8 と増えることなど、書いてある事実が正しいことを確かめた。

スクリーンショットは `node scripts/capture-manual-screenshots.mjs` で撮り直せる（日本語・英語）。場面は、ポインタ（`37_pointers`）・スライスの共有（`30_slices`）・連結リスト（`19_linked_list`）、
サンプルにない panic の例（`?code=` で開く）。ビルド（`scripts/build.mjs`）がマニュアルを `web/` にコピーし、画面の「?」が開く。

**ハーネス**：マニュアルの形のテスト（`tests/manual.test.js`。Cpp から写した）に、「ループが書く所（`class="todo"`）の数が日本語版・英語版で同じ」を足した。
ループの hook（`loop-guard.py`）は、このテストの変更を止める（ループが自分の済みの判定を弱められない）。

## 4. ループで進めた結果

| 起動 | 回 | 結果 | 時間 | 費用 |
|---|---|---|---|---|
| 6 回目（12:32） | 0032 | P4-001 で人に返した（HAR-011） | 約 3 分 | 0.64 ドル |
| 6 回目のやり直し（12:42〜13:47） | 0033〜0048 | 16 項目すべて 1 回目で済み。hook が止めたのは 0 回、inbox なし | 1 回 2〜7 分、計 65 分 | 計 12.90 ドル |

- サンプルの項目は 1 回 4〜7 分、マニュアルの項目は 2〜3 分で、エンジンを直す Phase 2 の項目（10〜20 分）より短かった
- **人に返した 1 回**（0032）は、人のセッションの誤り：道具を写したとき、わざと壊す確認の壊し方がマニュアルの `18種類のサンプルコード` を固定で持っていたので、
  サンプルを足すとハーネスのテスト（Cpp-HAR-031）が落ちた。ループは原因と直し方を inbox に正しく書いて止まった（ループはこのスクリプトを変えられない）。
  壊し方を数・todo に依らない形に直した（[HAR-011](harness/HAR-011-mutation-pins-loop-edited-text.md)）
- 人のセッションのもう 1 つの見落とし：連結リストの場面の人のステップを直したのに、撮り直さずにコミットしていた。Phase 4 の終わりに撮り直した
- 人の介入は [loops/interventions.md](loops/interventions.md) に記録した（RsVisualizer の実験の材料）

比べる相手：CppVisualizer の Phase 4（C のアプリ）は、人とのセッション 1 回で進めた（サンプルは Phase 2 で作ってあった）。

## 5. 公開の準備

`.github/workflows/ci.yml` に足した（CppVisualizer と同じ形）。

- push・プルリクエスト：テスト（`npm run coverage:check`。`go run`・Delve との比較を含む）とビルドだけ
- 手動で実行したとき（workflow_dispatch）：ビルドした `web/` を GitHub Pages に公開する。テストが `web/samples/` に書く一時的な JSON を混ぜないよう、`web/` を消してからビルドする
- サイトの形：`…/GoVisualizer/`（サイトは 1 つ）

**公開の前の見直し**（2026-12-03、人とのセッション）：

- 公開リポジトリに入れない語（ユーザー設定の hook の一覧）は、作業ツリーにも履歴（コミットの中身・メッセージ）にもない
- 鍵・トークンらしい文字列はない。ループの生のログ（`.loop/`）は `.gitignore` 済み
- 作者のメールアドレス・非公開の agentic-coding-notes への参照・ループの各回の記録（費用を含む）は、すでに公開している CppVisualizer・JavaVisualizer と同じ扱い

公開の手順（どれも利用者の許可を取ってから）：リポジトリを公開する → GitHub の設定で Pages の公開元を GitHub Actions にする → ワークフローを手動で実行する → 公開したサイトでサンプルを実行し、ブラウザのエラー 0 件を確かめる。

## 6. 画面（JSVisualizer）

Phase 4 では画面・共通コアを変えていない（タグは `multilang-2026.12.02` のまま）。

## 7. 残った課題

- Phase 2〜3 の残り：P2-032〜039（5 回目の起動が残した 8 項目。進捗ファイル）
- Phase 5〜8（ジェネリクス・実行の流れの設計・ゴルーチンとチャネル・イテレーター）

## 8. 再現方法

```bash
npm test                                         # 480 件
node scripts/capture-spike.mjs <出力先>          # 30 本 × 全タブのスクリーンショットとブラウザのエラー
node scripts/capture-manual-screenshots.mjs      # マニュアルの画像を撮り直す
node scripts/build.mjs --serve                   # http://127.0.0.1:8129/（「?」でマニュアル）
```

## 追記（2026-12-03）：公開

田中さんの指示（「全部進める」）で、リポジトリを公開し、Pages の公開元を GitHub Actions にして、ワークフローを手動で実行した。
最初の実行（run 47039437343）は、文書のテストが `tests/.cache/` を「ない」として落ち、公開のジョブが動かなかった（[HAR-012](harness/HAR-012-docs-test-ignored-cache-order.md)）。
直して実行し直し（run 47041230673）、テスト・公開とも成功した。https://tntetsu.github.io/GoVisualizer/

公開したサイトで、30 本のサンプルをすべて実行して終わりまで進め、ブラウザのエラー 0 件を確かめた。マニュアル（日本語・英語）と画像も開ける。以後も、公開は手動の実行で行う（main への push では公開しない）。

