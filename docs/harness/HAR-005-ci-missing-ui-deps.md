# HAR-005：画面のテストを足したら、CI だけが落ちた（CI が画面の依存を入れていなかった）

- 日付：2026-12-02（Phase 1）
- 状態：済み（このリポジトリ）

## 起きた失敗

Phase 1 で、ブラウザで開いて確かめるテスト（`tests/ui-memory.test.js`・`tests/ui-deep-recursion.test.js`）を足した。手元では `npm test`・`coverage:check` が通り、push したところ、
CI（run 46820410311）がサイトのビルドで `Could not resolve "codemirror"` などで落ちた。

それまでの画面の道具のテスト（Cpp-HAR-025）は、ビルド済みの小さなページしか開かず、サイトをビルドしなかった。CI は画面（JSVisualizer の作業ブランチ）を
取ってくるだけで、その依存（`npm ci`）と JS のエンジンの bundle（`npm run build:interp`）を入れていなかった。手元には兄弟の worktree の `node_modules` が
あるので、手元の確認では見つからない。CppVisualizer の CI には、この手順が最初からあった（Cpp-HAR-009）が、段階 S で写すときに Go では要らないと落としていた。

## 変えた仕組み

- `.github/workflows/ci.yml`：「Install JSVisualizer dependencies and build its JS engine bundle」の手順を写した
- `tests/harness.test.js`：サイトをビルドするテスト（`tests/ui-*.test.js`）があるなら、CI が画面の依存を入れ、JS のエンジンの bundle を作ることを確かめる

## 確かめ方

- `node --test tests/harness.test.js`
- わざと壊す確認（mutation）に「CI から画面の依存を入れる手順を外す」を足し、見つけることを確かめた
- push して CI が通ること
