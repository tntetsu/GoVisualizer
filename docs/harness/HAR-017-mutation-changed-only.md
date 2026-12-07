# HAR-017：わざと壊す確認（mutation）を、ふだんは変わった通りだけ流す（Cpp-HAR-036 の写し。台帳 XR-034）

- 日付：2026-12-07
- 状態：済み
- 元：CppVisualizer の `docs/harness/HAR-036-mutation-changed-only.md`（コミット 3b308c5。ハーネスの正）。台帳 XR-034

## 起きた失敗

わざと壊す確認（mutation）は、テスト・hook・ループの起動スクリプト（`scripts/loop.mjs`）を変えたコミットのたびに、表のすべての通り（83 通り、1 回 7〜8 分）を流していた。
5 つの言語の記録では、本当のテストの穴はほぼすべて壊し方を足したときに見つかり、その後に流し直した何百回では見逃しはまず出ていない（台帳 XR-034 の「わけ」。このリポジトリは 136 回流して、本当の穴は 1〜2 回）。
ループの 1 回分でも、3 つの確認を同時に流すと約 9 分で前景の上限 10 分に近く、わざと壊す確認を別の呼び出しに分けていた（LOOP-001）。

田中さんの決定（2026-12-07）：ふだん（コミットの前・ループ）は、壊すファイルかテストのファイルが変わった通りだけを流す。全部の通りは、高々 1 日 1 回、人の手で流す（CI には載せない）。

## 変えた仕組み（Cpp-HAR-036 と同じもの）

- `scripts/mutation-check.mjs`：印（`.harness/mutation.json`）を通りごとの鍵（壊し方＋壊すファイル＋テストのファイルの中身のハッシュ。`mutationKey`）にした。
  引数なしは鍵の変わった通りだけ（`selectStale`）、`--all` で全部（見逃しがなければ `fullAt`）、名前の一部でその通りだけ、`--status [ファイル…]` で関わる通りのまだのもの（`touches`。表そのものを変えたら全部が関わる）。
  文書（`docs/`・`manual/`・`CLAUDE.md`・`README`）は鍵に入れず、関わるかも見ない
- `.claude/hooks/commit-gate.py`：`MUTATION_PATHS`（`tests/`・`.claude/hooks/`・`scripts/mutation-check.mjs`・`scripts/loop.mjs`）で全体の印を求める形をやめ、コミットするファイルに関わる通りの印だけを `--status` で照らし合わせる
- `scripts/harness-stamp.mjs`：`TARGETS` から `mutation` を外した
- `.claude/hooks/handoff-show.py`（SessionStart）：全部の通りを流してから 1 日以上たったら知らせる（流すかは利用者に聞く）
- `tests/harness.test.js`：Cpp-HAR-036 のテスト 4 つ。commit-gate のテストを、関わる通りの印だけを見る形に直した
- わざと壊す確認に、選び方を壊す 6 通り（壊す場所の文字列は表の中に同じ並びで書かない。`' + '` で分ける）

## このリポジトリで足したこと

- **ループの起動スクリプト**（`scripts/loop.mjs`）：`MUTATION_PATHS` に入れていた分は、`loop.mjs` を壊す通り（`file: 'scripts/loop.mjs'`。15 通り）が表にあるので、`touches` がそのまま関わるとみなす（`tests/harness.test.js` で確かめる）
- ループが印を見る所：`STAMP_PATHS` から `mutation` を外し、済んだ回のコミットのファイルで `mutation-check.mjs --status` を呼ぶ（`mutationOk`）。すべて済みの確かめは、ファイルを渡さずに全部の通りの印を見る。
  そのため、こちらの `--status` はファイルを渡さないと全部の通りを見る（Cpp は渡さないと何も見ない。`commit-gate.py` は変更のないときに呼ばない）
- ループの hook（`loop-guard.py`）：ループでの `mutation:check -- --all` を止める（全部は人の手で）。`tests/loop.test.js` にテスト
- わざと壊す確認に、上の 2 つを壊す 2 通り（ループが関わる通りの印を見ない・ループで全部を流すのを止めない）。表は 91 通り
- ループの 1 回分の指示（`docs/loops/prompt.md` の 4）：ふだんは `npm run mutation:check`（変わった通りだけ）。`--all` はループでは流さない。時間の説明を今の形に
- HAR-016 と同じ穴（印の番号を固定で持つ）：「ハーネスの写しの印が、CppVisualizer の最新の HAR と食い違う」は番号に頼らない形なので、印を 036 に上げても壊す場所が見つかる（Cpp-HAR-031 のテストで確かめた）

## 確かめ方

- `node --test tests/harness.test.js tests/loop.test.js`
- `npm run mutation:check -- "わざと壊す確認："`（足した 8 通り）、`npm run mutation:check -- --all`（全部。印に `fullAt`）
- 2026-12-07：`--all` で 91 通りすべてを見つけた（4 つ並べて 700 秒。ほかの 3 つのリポジトリの作業と同じ時間帯）。`coverage:check` も通った（171 秒）
- 手で：テストのファイルを 1 つ変えて `node scripts/mutation-check.mjs --status tests/engine.test.js` が、そのテストを使う通りだけを挙げること
