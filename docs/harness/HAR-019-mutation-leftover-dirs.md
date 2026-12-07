# HAR-019：わざと壊す確認（mutation）を止めると、テストの子のプロセスが動き続け、一時的な作業ツリーが /tmp に残りうる（Cpp-HAR-037 の写し。台帳 XR-035）

- 日付：2026-12-07
- 状態：済み
- 元：CppVisualizer の `docs/harness/HAR-037-mutation-leftover-dirs.md`（コミット 8bf254a。ハーネスの正）。台帳 XR-035

## 起きた失敗

このリポジトリでは起きていない（2026-12-07 に `/tmp/gov-mutation-*` と `git worktree list` を見て、残りはなかった）。同じ作りの CppVisualizer で `/tmp` に 4 つ、JSInterpreter（feature/js-lezer）で 18 個残っていた。

- 止めるとき（HAR-009 で足したシグナルの片付け、または 10 分の時間切れ）に、`node --test` の親のプロセスだけを `SIGKILL` で止めていた。子のテストのプロセスは動き続け、消した後の作業ツリーに本物の結果（`tests/.cache/`）を書いて、ディレクトリを作り直す。時間切れのときは CPU も使い続ける
- わざと壊す確認そのものが `SIGKILL` で止められると、`exit` の片付けが動かず、作業ツリーが登録されたまま残る

## 変えた仕組み

- `scripts/mutation-check.mjs`：
  - テストを自分のプロセスグループで動かし（`spawnGroup`。`detached`）、止めるときはグループごと止める（`killGroup`。`process.kill(-pid)`）。時間切れ・シグナルの片付けの両方
  - 作業ツリーの名前に作ったプロセスの番号を入れ（`gov-mutation-<pid>-…`）、起動のときに、番号のプロセスがもういない（または番号のない古い名前の）作業ツリー・ディレクトリを片付ける（`staleMutationDirs`。git の作業ツリーの一覧と `/tmp` の両方を見る。そのあと `git worktree prune`）
- `tests/harness.test.js`：片付ける・残すものの選び方と、孫のプロセスまで止まること
- わざと壊す確認に 2 通り（前の回の残りを片付けない・親だけを止める）

ループ（`scripts/loop.mjs`）は、わざと壊す確認を `--status`（印を読むだけ。同期で短い）でしか呼ばない。回のセッション（`claude -p`）が Bash で流したわざと壊す確認は、回の時間切れで `claude` が止められても、自分で終わって片付ける。途中で止められて残ったものは、次の起動のときに片付く。

## 確かめ方

- `node --test tests/harness.test.js`
- `npm run mutation:check`：流した後に `ls -d /tmp/gov-mutation-*`・`git worktree list` に残りがないこと
