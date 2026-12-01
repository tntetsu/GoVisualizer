# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-01。ADR-005 の書き換えと写しの共有を済ませ、共有を共通コアへ移した。push・CI まで済み）

### 今の状態

- 段階 S・**Phase 0（スパイク）が済み**。決定は ADR-001〜005。前の引継ぎは [handoff-history.md](handoff-history.md)
- **評価器を ADR-005 のとおりに書き換えた**（コミット 37e9adf）：駆動役は [src/engine/trampoline.js](../src/engine/trampoline.js)。`interpreter.js` の子を評価する関数 23 個をジェネレーター関数にした。書き換えの前と後で 84 本のトレースが同じ
- **写しの共有**（田中さん「案のやり方で直す。他の言語にも効かせる」「どちらも OK」）：このリポジトリで作って確かめ、**共通コアへ移した**（JSInterpreter の `feature/interp-core` のコミット b39951c、ADR-018、タグ `multilang-core-2026.12.01`。台帳 XR-016）。`Recorder` に `enter()`・`exit()` と共有（既定で共有。`share: false` か `Recorder.shareSnapshots = false` で切れる）。GoVisualizer は共通コアの `Recorder` を使い、CI の参照を新しいタグにした
  - 共有あり・なしのトレースが、JS 28・Python 70・Java 71・C 50・C++ 61・Go 47 本で同一性の形まで同じ（違いは、共有なしどうしでも実行ごとに変わる 3 本だけ）。JS は `compare-js-core.mjs` で master と 194 本一致。各言語のテストが通る（Python 463・Java 515・C/C++ 1,052・JSVisualizer の作業ブランチ 232・共通コア 299）
  - 画面：循環を含む値・BigInt の、変わっていないのに出ていた「変わった」の強調が消える（Python 14,777 件・Java 11,842 件・Go の test:dom で 3 本。JS・C・C++ は 0 件。逆向きは起こらない）
  - 移すときに直したこと：Python の tuple の写しは凍結されていて付け替えで落ちた。参照のまま残す値（Python の小数など）は同じ物かで比べる
- 確かめたこと（GoVisualizer）：`npm test` 274 件・`coverage:check`・`test:dom`（前のコミットの自前の共有と、18 本・1,278 件の表示が同じ）・わざと壊す確認（mutation。共有の壊し方は共通コアのテストへ移したので 44 通り）
- 残った壁は**時間**（深さの 2 乗。sum(1000) 5.5 秒）。呼び出しの深さの上限 1,000 段。スライスの元の配列に暫定の上限 2^20 個（HAR-004）
- 見つけたこと（Python の側。共有と関係ない）：Python の `id()` の見かけの番号が、同じプロセスで実行し直すと続きから振られる（Go の `0xc000…` と同じ誤りで、Go は直した）
- push（田中さんの許可）：JSInterpreter の `feature/interp-core`（b39951c）とタグ `multilang-core-2026.12.01`、GoVisualizer の main（8bfebc2）、agentic-coding-notes（3ebe328。共有のリポジトリで、ほかのセッションの未 push の 1 コミット 38b6960「XR-015 を済みに」も一緒に出た）。GoVisualizer の CI は成功（run 46629370096、約 4 分）
- 利用者の確認待ち：(1) Python・Java・C/C++ の CI の参照を新しいタグに上げる（各リポジトリのセッションで。台帳 XR-016 の残り）、(2) Phase 1 の作業ブランチの変更と台帳の登録

### 次にやること

1. 時間の 2 乗を直すか決める（写す前に「変わっていない」と分かる仕組み。言語ごとの評価器の協力が要る）
2. Phase 2 の課題：スライスの上限（暫定 2^20 個）の値と文面を決める
3. **Phase 1（土台の調整）**：スライスの見せ方（報告書 3.3 節）。`../JSVisualizer-multilang` を変えるので、許可を取り、台帳に載せる。`check-siblings.mjs` を写す
4. 段階 L → ループの最初の起動

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
