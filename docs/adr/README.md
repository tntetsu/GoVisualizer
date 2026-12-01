# 設計の決定の記録（ADR）

`ADR-NNN-*.md` を 1 件 1 ファイルで置く（JSVisualizer・PyVisualizer・JavaVisualizer・CppVisualizer と同じ流儀）。最初の ADR は Phase 0 で書く（パーサー・値の表現・静的な検査・比較の方法。[development-plan.md](../development-plan.md) の 3 節）。

ADR を足したら、[sources-of-truth.md](../sources-of-truth.md) の 2 節の写しを読み、追いつかせて「反映済みの印」を上げる（`tests/docs.test.js` が強制する）。利用者に見える例のある ADR には、同じ番号の例のテスト（`tests/adr-examples.test.js`）を付ける。
