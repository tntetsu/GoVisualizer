# HAR-001：わざと壊す確認の一時的な作業ツリーから、兄弟のリポジトリが見えず、壊したことを見逃した

- 日付：2026-12-01（段階 S。CppVisualizer のセッションから）
- 状態：済み（このリポジトリ）。CppVisualizer・JavaVisualizer・PyVisualizer の同じ書き方は台帳 XR-014

## 起きた失敗

段階 S で写した `scripts/mutation-check.mjs` を初めて流したとき、25 通りのうち 2 通りを見逃した。

1. 「ハーネスの写しの印が、CppVisualizer の最新の HAR より古い」：`tests/docs.test.js` は、CppVisualizer の `docs/harness/` を `ROOT/../CppVisualizer` で探し、なければテストを飛ばす（CI・ほかの PC のため）。わざと壊す確認は `/tmp` の下に一時的な作業ツリーを作って、そこでテストを流すので、`/tmp/../CppVisualizer` は見つからず、テストが飛ばされて「通った」ことになった。台帳（`../agentic-coding-notes/cross-repo`）を使うテストも同じで、一時的な作業ツリーでは毎回飛ばされていた
2. 「agentic-coding-notes のファイルを、このリポジトリのファイルとして探す」：壊し方は正しかったが、このリポジトリの文書に、agentic-coding-notes のパスを書いた例がまだなかった（見張る相手がいない）

## 変えた仕組み

- `tests/docs.test.js` が、兄弟のリポジトリを `git rev-parse --git-common-dir`（git の本体の作業ツリー）の隣で探す。一時的な作業ツリーからも、本物の兄弟が見える
- 開発計画書の 6 節に、agentic-coding-notes の 07 章のパスを書いた（実際に参照するもの）

## 確かめ方

`npm run mutation:check` で 25 通りすべてを見つけた（直す前は 2 通りを見逃した）。

## ほかのリポジトリ

CppVisualizer・JavaVisualizer・PyVisualizer の `tests/docs.test.js` も、台帳（と Java・Py は CppVisualizer の HAR）を `ROOT/../` で探している。今は、その飛ばされるテストを見張る壊し方がないので見逃しは出ていないが、足したときに同じことが起きる。台帳 XR-014。CppVisualizer の側は同じ日に直った（Cpp-HAR-030）。こちらにも、台帳を使うテストを見張る壊し方（台帳にない番号を引継ぎに書く）を足した。
