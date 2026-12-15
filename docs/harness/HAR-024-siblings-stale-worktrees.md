# HAR-024：画面の比べ（check-siblings）の一時的な作業ツリーの残りを、次の起動で片付ける（Cpp-HAR-042 の写し）

- 日付：2026-12-15
- 状態：済み
- 元：CppVisualizer の `docs/harness/HAR-042-siblings-stale-worktrees.md`（コミット 1dde32d。ハーネスの正）

## 起きた失敗

このリポジトリでは起きていない。CppVisualizer の `check-siblings` が作った作業ツリーが、JavaVisualizer のリポジトリに登録されたまま残っていた。
抜けるときの片付けは、`SIGKILL` で止められる（裏の時間切れなど）と動かない。こちらの `scripts/check-siblings.mjs` も同じ作りで、同じ穴があった
（HAR-019 で `mutation-check` に足した「起動のときに前の回の残りを片付ける」仕組みがなかった）。

共通コアのタグを上げるコミット（台帳 XR-037）の前に、「ハーネスの写しは最新の HAR まで読んだ印がある」のテストが落ちて気づいた。写してから上げることは田中さんが決めた。

## 変えた仕組み（CppVisualizer の版をそのまま写し、名前だけ直した）

- `scripts/check-siblings.mjs`：作業ツリーの名前に作ったプロセスの番号を入れる（`gov-siblings-<pid>-…`）。起動のときに、画面の作業ブランチと各言語のリポジトリの `git worktree list`、`/tmp` の `gov-siblings-*` を見て、前の回の残りを片付け、`git worktree prune` する。`SIGHUP` でも片付ける
- `scripts/lib/siblings.mjs` の `staleSiblingDirs`：片付けるものの選び方。番号のプロセスがもういないもの。番号のない古い名前は、ほかのセッションが前の版を流している最中かもしれないので、3 時間より古いものだけ。ほかのリポジトリの道具が作ったもの（`cppv-siblings-*` など）には触らない

## 確かめ方

- `node --test tests/siblings.test.js`：選び方と、道具が名前に番号を入れ、兄弟のリポジトリも見ること
- わざと壊す確認（mutation）に 2 通り（生きているプロセスの作業ツリーも片付ける・起動のときに片付けない）
- 偽の残りを置いて実際に流す（下の「結果」）

## 結果

2026-12-15 に、このリポジトリに番号のプロセスがいない作業ツリー `/tmp/gov-siblings-999999-fake`、`/tmp` に 5 時間前の番号のない古い名前のディレクトリと、作ったばかりの番号のない名前のディレクトリを置いて、`node scripts/check-siblings.mjs --only go` を流した：

- 起動のときに「前の回が残した作業ツリーを 2 個片付けた」（番号のプロセスがいないものと 5 時間前のもの）。作ったばかりのものは残した（決めたとおり。流した後に手で消した）
- Go の 39 本は違い 0。流した後、画面の作業ブランチ・PyVisualizer・JavaVisualizer・CppVisualizer・このリポジトリの `git worktree list` に `gov-siblings-*` の残りはなかった
- わざと壊す確認（mutation）は、変わった 19 通りすべてをテストが見つけた

6 つの言語をすべて比べる `--all` は流していない（画面のタグは付けないので、印は要らない）。
