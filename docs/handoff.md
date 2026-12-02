# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-02。Phase 1 は済み。CI の失敗を直した（HAR-005、4559af2。push はまだ）。段階 L の部品ができた。最初の起動の前）

### 今の状態

- 前の引継ぎは [handoff-history.md](handoff-history.md)。段階 S・Phase 0 は済み。ADR-001〜006
- 田中さんの許可（12-02「許可します」）：JSVisualizer の作業ブランチ（`../JSVisualizer-multilang`）の変更と、台帳への登録
- 台帳 **XR-020** を足した（agentic-coding-notes のコミット f483546。CppVisualizer のセッションの push で出た。XR-021 には田中さんの判断「上限は 1,000 段のまま、画面は共通モジュール化のときに直す」が追記された）
- **Phase 1 のスライスの見せ方**：田中さんが 3 案から A を選んだ → [ADR-006](adr/ADR-006-slices-in-memory-view.md)。変数のスライスは `len`・`cap`・`ptr` の 3 マス
  （`ptr` を右端に。左端だとヒープへの矢印が `len`・`cap` を横切った）、`ptr` から元の配列のマスへ矢印、元の配列の下に範囲の帯（`len` まで実線・`cap` まで点線・右に名前）。
  箱の中のスライス（`[][]int` の行・構造体のフィールド）は `len 2 cap 2` と矢印だけで帯なし。`cap` 0 は箱の見出しを指す
  - 作業ブランチ（コミット d330afb・タグ `multilang-2026.12.02`。**push 済み**）：メモリのビュー（valueModel の省略できる `slice(v)` を使う。持たない言語は HTML が今と同じ）・`web/style.css`・言語プロファイルの型の説明（lang の index.js に `slice` を足した）
  - GoVisualizer（コミット f20b1d0。**push 済み**。CI の run 46820410311 は**失敗**：画面のテストがサイトをビルドするのに、CI が画面の依存を入れていなかった。HAR-005 で直した。**直しの push はまだ**）：`src/lang/go.js` に `slice(v)`。テスト `tests/adr-examples.test.js`（ADR-006 例 1〜6）・`tests/ui-memory.test.js`（画面の 5 本）。わざと壊す確認に 1 通り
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

1. 段階 L の部品はコミットした（5f35905）。本物のリポジトリで `--dry-run` を試したら、inbox.md の書き方の例を「まだの項目」と数えて起動しなかった（テストの偽の inbox に例がなかった）。直した（例を数えない・テストは本物の inbox.md から始める）。あわせて、`scripts/loop.mjs` を変えたらわざと壊す確認を求める（印の対象・コミットの hook）、3 か所の対象の一覧が同じことをテストにした。この直しもコミットした（coverage・わざと壊す確認 63 通りが通った）。`--dry-run` の結果はこの下の 2 に
2. `node scripts/loop.mjs --dry-run` は通った（コミット 76b03b1 のあと。次の項目は P2-001）。田中さんに確かめる：push（CI の直し 4559af2 と段階 L）、進捗ファイルの Phase 2 の 12 項目、最初の起動（`node scripts/loop.mjs --items 3`。1 回あたり 5 ドルまで）
3. 最初の起動の結果を見て、段階 L を「済み」にする（開発計画の表）。07 章への書き方は、最初の起動の後（start-plan.md 6 節の 7）
4. 深さの上限を 3,000 段に戻すのは、作業ブランチの呼び出しツリーが直ってから（XR-021）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
