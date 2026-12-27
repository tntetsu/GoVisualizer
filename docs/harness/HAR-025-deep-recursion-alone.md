# HAR-025：深い再帰の画面のテストを、単独で流す（Cpp-HAR-043 の写し）

- 日付：2026-12-28
- 状態：済み
- 元：CppVisualizer の `docs/harness/HAR-043-deep-recursion-alone.md`（コミット 8f1d78e。ハーネスの正）・台帳 XR-066

## 起きた失敗

このリポジトリで時間切れになったことは確かめていない。CppVisualizer で、3 つの確認（`coverage:check`・`test:dom`・`mutation:check`）を同時に流すと、
深い再帰の画面のテスト（`tests/ui-deep-recursion.test.js`）が、空きメモリの少ないときに 3 回のうち 2 回時間切れになった。単独では通る。
こちらにも同じテストがあり、`npm test` でほかのテストと並べて流していた。

## 変えた仕組み（CppVisualizer の版を写し、ループの所だけ足した）

- [`scripts/lib/alone-tests.mjs`](../../scripts/lib/alone-tests.mjs)：単独で流すテストの一覧（今は 1 つ）。足すときはここだけを変える
- ふだん（`npm test`・`coverage:check`・`mutation:check`。CI も）：ほかのテストが終わってから、このテストを 1 つだけ流す。使い方は前と同じ
- 確認を同時に流すとき：`coverage:check` と `mutation:check` に `-- --defer-alone` を付けて後回しにし、すべて終わってから `npm run test:alone`（[`scripts/test.mjs`](../../scripts/test.mjs)）を流す
- 流し忘れを止める：後回しにした `coverage:check` は途中の印（`coverage-part`）だけを書く。`test:alone` が通り、ソースが変わっていなければ `coverage` の印になる。それまで `commit-gate.py` がコミットを止める
- こちらだけの所：ループの指示（`docs/loops/prompt.md`）の同時に流す形を `--defer-alone` と `test:alone` にした。`loop-guard.py` は、`scripts/test.mjs` を裏で流すことと、足した 2 つのスクリプトの変更も止める。`scripts/loop.mjs` の印の対象にも足した

## 確かめ方

- `tests/harness.test.js`：並べて流すテストと単独で流すテストを合わせると `tests/` のテスト全部になる。後回しにしただけではコミットが止まり、`test:alone` の後は通り、ソースが変わっていたら印を仕上げない
- `tests/loop.test.js`：ループの hook が、足したスクリプトの変更と、裏で流すことを止める
- わざと壊す確認（mutation）に 3 通り（ほかと並べて流す・後回しでも全部の印を書く・ソースが変わっても印を仕上げる）
- 3 つの確認を新しい形で同時に流す（下の「結果」）

## 結果

2026-12-28 に、`coverage:check`・`mutation:check` に `-- --defer-alone` を付けて `test:dom` と同時に流し、続けて `npm run test:alone` を流して、すべて通った（1 回）：

| 確認 | 終わるまで | 結果 |
|---|---|---|
| `coverage:check` | 284 秒 | 理由のない行 0（途中の印だけを書いた） |
| `mutation:check` | 348 秒 | 変わった 70 通りをすべて見つけた |
| `test:dom` | 377 秒 | 39 本・2769 件が同じ |
| `test:alone`（3 つの後） | 8 秒 | 通った。`coverage` の印になった |

空きメモリの最小は約 1.6 GB。今回は深い再帰のテストを使う通り（呼び出しの深さの上限をなくす）が変わっていなかったので、その通りを `test:alone` で流す所は、まだ実際には通っていない。ループでの確かめは次の起動で。
