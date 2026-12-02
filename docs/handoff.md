# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-02。Phase 1 は済み。段階 L の最初の起動（`--items 3`）が走っている。P2-001〜003 は済み）

### 今の状態

- **ループ**：P2-003（import の別名 `import str "strings"`）は済み。構文（`parse.js`）は ImportSpec に `alias` を持たせ、検査（`check.js` の run）は別名の名前で登録する。
  `_` は登録しない（使わなくてもエラーにしない）。`.` の import は「まだ対応していない」（parse.js）。使わない別名は本物と同じ `"strings" imported as str and not used`
  （別名がパッケージの名前と同じなら従来の文面）。別名でもとの名前を書いたとき（`strings.ToUpper`）は `undefined: strings` に「別名 str で import しています」の説明を付けた。
  例 `tests/cases/34_import_alias.go`・`tests/compile-errors/106〜108_import_alias_*.go`・`tests/parse.test.js` に 1 件。npm test・coverage・test:dom（変化なし）・わざと壊す確認（mutation）が通った
  - 見つけたこと（直していない）：パッケージを値として使ったとき（`fmt.Println(fmt)`）の英語の文面が、本物（go1.27）は `use of package fmt not in selector`、
    エンジンは `use of package fmt without selector`（`check.js` の single）。後の項目か人とのセッションで直す
  - 見つけたこと（直していない）：同じ文で別のエラーがあると、その文の中の別名を「使っていない」と数える（本物は数えない。エラーのあとの立ち直り方。報告書 3 節の課題と同じ）

- **ループ**：P2-002（メソッドの値 `f := c.Inc`）は済み。検査（`check.js` の selector）は呼ばずに使うメソッドに `methodValue` の印を付け、評価器（`interpreter.js` の
  methodValue・boundMethod）は、値のレシーバをその時点で写し（呼ぶたびにさらに写す）、ポインタのレシーバはポインタを覚える関数の値を作る。インターフェースはその時点の動的な型で選ぶ
  （nil ならパニック。`err.Error` も）。例 `tests/cases/32_method_values.go`・`33_panic_method_value.go`・`tests/compile-errors/105_method_value_ptr_recv.go`。
  npm test・coverage・test:dom（変化なし）・わざと壊す確認（mutation）が通った
  - 見つけたこと（直していない）：Delve は、関数の値を受ける引数（`func apply(f func())`）を関数の最初の行で `nil` と読む（クロージャを渡しても同じ）。
    状態の比較（`tests/tools/dlv-states.js`）がこれを食い違いにするので、例では関数を引数に渡さずに書いた。比較のツールで扱うかは人が決める

- **ループ**：P2-001（長さを書かない配列 `[...]int{…}`）は済み。リテラルはもとから動いていた。型の位置の `[...]`（`var a [...]int`・`[][...]int`）を
  「未対応」から本物と同じコンパイルエラー `invalid use of [...] array (outside a composite literal)` にした（`src/engine/check.js` の resolveType）。
  例 `tests/cases/31_array_ellipsis.go`・`tests/compile-errors/104_array_ellipsis_type.go`。npm test・coverage・test:dom（変化なし）・わざと壊す確認（mutation）が通った
- 前の引継ぎは [handoff-history.md](handoff-history.md)。段階 S・Phase 0 は済み。ADR-001〜006
- 田中さんの許可（12-02「許可します」）：JSVisualizer の作業ブランチ（`../JSVisualizer-multilang`）の変更と、台帳への登録
- 台帳 **XR-020** を足した（agentic-coding-notes のコミット f483546。CppVisualizer のセッションの push で出た。XR-021 には田中さんの判断「上限は 1,000 段のまま、画面は共通モジュール化のときに直す」が追記された）
- **Phase 1 のスライスの見せ方**：田中さんが 3 案から A を選んだ → [ADR-006](adr/ADR-006-slices-in-memory-view.md)。変数のスライスは `len`・`cap`・`ptr` の 3 マス
  （`ptr` を右端に。左端だとヒープへの矢印が `len`・`cap` を横切った）、`ptr` から元の配列のマスへ矢印、元の配列の下に範囲の帯（`len` まで実線・`cap` まで点線・右に名前）。
  箱の中のスライス（`[][]int` の行・構造体のフィールド）は `len 2 cap 2` と矢印だけで帯なし。`cap` 0 は箱の見出しを指す
  - 作業ブランチ（コミット d330afb・タグ `multilang-2026.12.02`。**push 済み**）：メモリのビュー（valueModel の省略できる `slice(v)` を使う。持たない言語は HTML が今と同じ）・`web/style.css`・言語プロファイルの型の説明（lang の index.js に `slice` を足した）
  - GoVisualizer（コミット f20b1d0。CI の失敗は HAR-005 で直し、2c9e772 まで **push 済み**）：`src/lang/go.js` に `slice(v)`。テスト `tests/adr-examples.test.js`（ADR-006 例 1〜6）・`tests/ui-memory.test.js`（画面の 5 本）。わざと壊す確認に 1 通り
- **深さの上限を 3,000 → 1,000 段に下げた**（田中さんが選んだ）。Cpp の HAR-033 を写したテスト `tests/ui-deep-recursion.test.js` で、Go も 3,000 段近くで画面が
  `Maximum call stack size exceeded` で止まると確かめた（2,000 段は動く。直す先は作業ブランチの呼び出しツリー、台帳 XR-021）。XR-021 が直ったら 3,000 段に戻す
- ハーネス：Cpp-HAR-033 まで反映。`scripts/check-siblings.mjs`・`scripts/lib/js-dom-compare.mjs`・`sibling-select.mjs` を写し、C 版・C++ 版とも比べるようにした
  （`site-dom-compare.mjs` に 5 番目の引数でサイトを選ぶ）。比べる言語の選び方のテストを `tests/harness.test.js` に写した
- 配列の長さのエラーの文面を本物（types2）と同じ 4 通りに分けた（`src/engine/check.js`。カバレッジの抜けから見つけた）。`tests/compile-errors/100〜103_array_len_*.go`
- 見つけた課題（Phase 2）：エラーのあとの立ち直り方が本物と違う（誤りのある文のあとを調べず、そこで使った変数を「使っていない」と数える）。報告書 3 節
- Phase 1 の報告書 [phase1-report.md](phase1-report.md) （済み）
- 確かめたこと：`npm test` 全部・`coverage:check`（通って印を書いた）・作業ブランチの jest 232 件。check-siblings --all は Python 27 本・Java 30 本・C 26 本が同じ。
  JS 版 3,479 件・C++ 版 33 本も同じで、**印を書いた**。`test:dom`：スライスを使う 7 本のメモリのタブだけが変わった（意図どおり。印を書いた）。わざと壊す確認（mutation）50 通りがすべて見つかった

- **段階 L**（田中さん「段階 L を進めてください」）：仕様書 [loops/README.md](loops/README.md)・指示 `docs/loops/prompt.md`・`inbox.md`・進捗ファイル [progress.md](progress.md)・
  起動スクリプト `scripts/loop.mjs`・ループの hook `.claude/hooks/loop-guard.py`（`GOVIS_LOOP=1` のときだけ。設定に登録して 7 つ目）・テスト `tests/loop.test.js`（14 件。偽の claude で、
  hook が効かなければ起動しない・人に返す条件のそれぞれ・上限・hook の許す／止める）・わざと壊す確認 12 通り（全部見つかる）
  - stream-json で hook が止めたことは `system`／`hook_response` の `output` に `permissionDecision: deny` と理由が入る（haiku で 1 回確かめた。0.015 ドル）
  - ループの hook の書いてよい一時の場所は `/tmp/claude-*` だけ（`/tmp` 全体だと、わざと壊す確認の作業ツリーから見た兄弟まで通した）

### 次にやること

1. 12-02 田中さんが決めた：push する（2c9e772 まで push した）・Phase 2 の 12 項目はこのまま・最初の起動は `--items 3`
2. 最初の起動は走った（P2-001 は済み）。その前は止まっていた：手元の `claude`（`/usr/bin/claude`、root の npm で入れた 2.1.142）が古く、既定のモデルを API が断った（2.1.280 以上が要る。費用 0 ドル）。
   起動スクリプトはそれを「hook が効いていない」と誤って報告した → HAR-006 で直した（API の断りを読み分ける・項目の回では試した回数を上げない・知らない引数で起動しない・doctor が claude の版を調べる）。
   **田中さんが** `sudo npm i -g @anthropic-ai/claude-code`（または `claude update`）で更新し、`npm run doctor` の claude が ✓ になったら、`node scripts/loop.mjs --items 3` を起動する
3. push の後の CI（run 46828968276）が `tests/line-state.test.js` の 04_maps.go でたまに落ちた（map を回す順序）→ HAR-007 で直した（AST から map を回す例を見つけ、`_nostate` がなければ失敗。例を分けた）。HAR-006・007 の直しはコミット d5e965d（coverage・わざと壊す確認 67 通りが通った）。**push はまだ**（田中さんの許可を取る）
4. 最初の起動の結果を見て、段階 L を「済み」にする（開発計画の表）。07 章への書き方は、最初の起動の後（start-plan.md 6 節の 7）
5. 深さの上限を 3,000 段に戻すのは、作業ブランチの呼び出しツリーが直ってから（XR-021）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
