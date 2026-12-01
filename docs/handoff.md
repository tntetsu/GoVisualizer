# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-01。段階 S）

### 今の状態

- 段階 S（[start-plan.md](start-plan.md) の 2 節）を、CppVisualizer のセッションから行った（計画書は agentic-coding-notes の `drafts/` からここへ移した）
- S2：Go 1.27.4 を `~/.local/go`、Delve 1.27.2 を `go install`（`~/go/bin`）で入れ、どちらも `~/.local/bin` にリンクした（管理者の権限なし）。`go run` と `dlv exec … --init`（`locals`）が動くことを確かめた
- S3：CppVisualizer のハーネスを写した（[development-plan.md](development-plan.md) の 5 節の表。hooks 6 つ・印・わざと壊す確認・文書のテスト・`doctor`・CI）。画面の道具は Phase 0 で写す
- S4：[development-plan.md](development-plan.md)
- 確かめたこと：`npm test`（31 件。6 つの hook の判定と登録を含む）・`npm run doctor`（20 項目）・`npm run coverage:check`（`src/` はまだ 0 行）・わざと壊す確認（mutation、25 通りすべて見つけた）。印は `.harness/` に書いた
- 途中で直したこと：わざと壊す確認の初回で 2 通りを見逃した（一時的な作業ツリーから兄弟のリポジトリが見えず、テストが飛ばされた）。HAR-001 に記録し、Cpp・Java・Py の同じ書き方は台帳 XR-014 に載せた
- GitHub：`tntetsu/GoVisualizer` を private で作り、2 コミットを push した（利用者の許可）。CI（`actions/setup-go`・Delve・`coverage:check`）は成功（run 46573254044）。段階 S を「済み」にしたコミットも、XR-014 のコミットと一緒に push 済み。この引継ぎの push の結果の書き足しは未コミット
- 台帳 XR-014（CppVisualizer のセッションから）：CppVisualizer が Cpp-HAR-030 で直したので、写しの印を Cpp-HAR-030 に上げ、わざと壊す確認に「台帳にない番号を引継ぎに書く」を足した（26 通りすべて見つけた）。push 済み（CI 成功、run 46575500998）

### 次にやること

1. **以後は GoVisualizer で起動したセッションで**（このリポジトリの hooks が効くのは、ここで起動したセッションだけ）：Phase 0（スパイク）→ Phase 1 → 段階 L → ループの最初の起動（3 項目）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
