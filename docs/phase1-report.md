# Phase 1（土台の調整）報告書（2026-12-02）

[開発計画書](development-plan.md) 4 節 Phase 1 の結果。目的は、Phase 0 で分かった画面の足りない所（メモリのビューのスライス。[phase0-report.md](phase0-report.md) 3.3 節）を、
JSVisualizer の作業ブランチ（`feature/multilang`）に足し、ほかの言語の画面を変えないこと。

## 1. 結論

**メモリのビューで、Go のスライスを「元の配列のどこからどこまで」として描けるようになった（ADR-006）。ほかの言語の画面は変わらない。**

- 変数のスライスは `len`・`cap`・`ptr` の 3 マス。`ptr` から元の配列のマスへ矢印、元の配列の下に範囲の帯（`len` まで実線、`cap` の終わりまで点線、右に変数の名前）
- `s := arr[1:3]` の `s` が `arr` の中を指すこと、`append` で書かれる所（`cap` の残り）、`append` で新しい配列に移った時（矢印の先が変わる）が、図で分かる
- 作業ブランチの変更は、言語プロファイルの省略できる関数 `slice(v)` を持つ言語（Go）だけに効く。JS・Python・Java・C・C++ の画面は、全サンプル × 5 時点 × 全タブで同じ（`check-siblings --all`。4 節）

## 2. 作ったもの

| 場所 | 中身 |
|---|---|
| 作業ブランチ `src/views/memory-view/index.js` | `slice(v)` を使う描き方：変数の行の 3 マス、箱の中のスライスのマス（`len 2 cap 2` と矢印）、範囲の帯（SVG。箱の下に帯の数だけ余白を取り、マスは折り返さない） |
| 作業ブランチ `web/style.css`・`src/lang/index.js` | 3 マスと帯の見た目、`slice` の型の説明 |
| `src/lang/go.js` | `slice(v)`：スライスなら `{ target（元の配列）, offset, len, cap }` |
| `tests/adr-examples.test.js`・`tests/ui-memory.test.js` | ADR-006 の例 1〜6（値の段）と、画面の段 5 本（矢印の先の印・3 マスの並び・帯の位置・`cap` 0・`[][]int`・構造体のフィールド） |
| `scripts/check-siblings.mjs` ほか | CppVisualizer から写し、C 版・C++ 版とも比べるようにした（5 節） |

試作の画面で 1 つ直した：3 マスを ADR の図のとおり `ptr`・`len`・`cap` の順にすると、ヒープへ右に出る矢印が `len`・`cap` のマスを横切った。`ptr` を右端に置いた（ADR-006 の決定 1）。

## 3. 途中で見つけたこと

- **呼び出しの深さの上限まで再帰すると、画面が止まる**（CppVisualizer の HAR-033 を写したテストで確かめた）。上限 3,000 段近くで、作業ブランチの呼び出しツリーが
  JS のスタックを使い切る（2,000 段は動く）。田中さんの判断で、**上限を 1,000 段に下げた**（`src/engine/interpreter.js`）。直す先は作業ブランチ（台帳 XR-021）。直ったら 3,000 段に戻す
- **配列の長さのエラーの文面が本物と違った**（カバレッジの抜けから見つけた）。本物（types2）は、名前で定数でない（`invalid array length n`）・名前が見つからない
  （`undefined array length k or missing type constraint`）・式で定数でない（`… must be constant`）・整数でない（`… must be integer`）を分ける。同じに分けた（`tests/compile-errors/` に 4 本）
- **エラーのあとの立ち直り方が本物と違う**：エンジンの型の検査は、誤りのある文のあとの文を調べないことがあり、そこで使った変数を「使っていない」と数える
  （`n := 3; var a [n]int; fmt.Println(a, n)` で、本物は `invalid array length n` だけ、エンジンは先に `declared and not used: n`）。このリポジトリで直す（Phase 2 の課題）

## 4. ほかの言語の画面（check-siblings）

比べる相手は作業ブランチのタグ `multilang-2026.12.01.4`。

| 言語 | 結果 |
|---|---|
| JS 版 | 21 サンプル・28 記事、3,479 件：すべて同じ |
| Python 版 | 27 本・1,917 件：すべて同じ |
| Java 版 | 30 本・2,130 件：すべて同じ |
| C 版 | 26 本・1,846 件：すべて同じ |
| C++ 版 | 33 本・2,343 件：すべて同じ |

Go の画面（`npm run test:dom`）：18 本のうち 7 本（スライスを使う 05・08・10・13・30・31・33）のメモリのタブだけが変わった。ほかのタブ・サンプルは同じ。
`10_merge_sort` では、再帰の各段の `a`・`left` が、`main` の `nums` と同じ 1 つの配列の一部を指していることが、帯の重なりで見える。

## 5. ハーネス

- `scripts/check-siblings.mjs`・`scripts/lib/js-dom-compare.mjs`・`sibling-select.mjs` を CppVisualizer から写した。Go では C 版・C++ 版とも比べる。
  `site-dom-compare.mjs` に、1 つのリポジトリの複数のサイト（CppVisualizer の `web/c/` と `web/`）から選ぶ引数を足した
- Cpp-HAR-033 を写した（`tests/ui-deep-recursion.test.js`、わざと壊す確認に「上限を 3000 段にする」）
- わざと壊す確認に「`slice` を返さない」を足した（`tests/ui-memory.test.js` が見つける）

## 6. 残った課題

- 呼び出しの深さの上限を 3,000 段に戻す：作業ブランチの呼び出しツリーを、深さだけ再帰しない形に直してから（台帳 XR-021）
- エラーのあとの立ち直り方（3 節）：このリポジトリで直す（Phase 2）
- 長い配列（25 個以上）は、画面が 24 個までしかマスを描かないので、帯もそこまで。マスを折り返さないので、横に長くなる：使ってみて困ったら、このリポジトリの ADR-006 に追記して決める
- 帯の名前は変数の名前だけなので、再帰の別の段の同じ名前（`10_merge_sort` の `a` が 3 本）を区別できない：使ってみて困ったら、帯の名前にフレームを添えるかを決める（このリポジトリの ADR-006 に追記）
