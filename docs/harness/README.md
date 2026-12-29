<!-- 反映済み: Cpp-HAR-044 -->
# ハーネス（エージェントが動く環境）の記録

GoVisualizer のハーネス（テスト・オラクル・hooks・権限・CI・スクリプト）と、その変更の記録。

**ハーネスの正は CppVisualizer**（[sources-of-truth.md](../sources-of-truth.md) の 1 節）。ここにあるものの多くはその写しで、段階 S（2026-12-01）に写した（対応は [development-plan.md](../development-plan.md) の 5 節）。写したファイルの中の `Cpp-HAR-NNN` は CppVisualizer の `docs/harness/` の記録を指す。先頭の `<!-- 反映済み: Cpp-HAR-NNN -->` は、CppVisualizer のどの HAR まで読んで、こちらに要るかを決めたか（`tests/docs.test.js` が、CppVisualizer が手元にあるときに向こうの最新と比べる）。

Cpp-HAR-001〜030 のうち、画面の道具に付いたもの（Cpp-HAR-004 の画面の比較・012〜015・017・023〜025）は、道具を写す Phase 0・1 で一緒に写す（Phase 0 で、ビルド・撮影・画面の回帰の道具と、Cpp-HAR-017・023・024・025 のテストを写した。兄弟の画面の比較（Cpp-HAR-004・013）は Phase 1）。gcc・gdb に付いたもの（Cpp-HAR-002・018）は、Go の比較（`go build`・Delve）を作る Phase 0 で考えた：本物の結果はキャッシュの鍵に Go の版と道具の中身を入れ（`tests/tools/go-oracle.js`・`dlv-states.js`）、Delve は Node から JSON-RPC で動かして、ほかの言語の道具に頼らない（ADR-004）。

Cpp-HAR-034・035（2026-12-05）は、こちらの HAR-009・010 を正の CppVisualizer に戻したもの（台帳 XR-022・XR-023）。Cpp-HAR-041（2026-12-08）は、こちらの HAR-023 を戻したもの（台帳 XR-042）。こちらにはもうあるので、写すものはない。

## ルールと、それを強制している仕組み

CLAUDE.md のルールのうち、仕組みで強制しているもの。仕組みを足したら、ここと CLAUDE.md の該当の行を直す。

| ルール | 仕組み | 確かめているテスト |
|---|---|---|
| JSInterpreter・JSVisualizer・BhvVisualizer（運用中）の main を書き換えない | PreToolUse の hook [`.claude/hooks/protect-production.py`](../../.claude/hooks/protect-production.py)（Cpp-HAR-007・026） | `tests/harness.test.js` |
| push・タグの push・公開・リポジトリの作成と設定につながる操作は、確認を取る | `.claude/settings.json` の `permissions.ask` と、hook [`.claude/hooks/command-guard.py`](../../.claude/hooks/command-guard.py)（`git -C x push` の形も拾う） | `tests/harness.test.js` |
| `pkill -f`・`killall`・`pgrep -f` の結果をそのまま `kill` に渡す形・`while`／`until` の条件の `pgrep -f` を使わない（自分のシェルに当たる） | hook `command-guard.py`（Cpp-HAR-005・HAR-003・HAR-009。Bash と Monitor） | `tests/harness.test.js` |
| 共有のリポジトリ（agentic-coding-notes・作業ブランチの worktree）で、ほかのセッションの未コミットの変更を自分のコミットに入れない | hook `command-guard.py` が、このリポジトリの外での `git add -A`・`.`・ディレクトリ・`git commit -a` を止める（Cpp-HAR-029、台帳 XR-013） | `tests/harness.test.js` |
| 共有のリポジトリで、ほかのセッションのまだ push していないコミットを push しない | hook `command-guard.py` が、このリポジトリの外での `git push` をほかのコマンドとつなぐと止め、ブランチの push は確かめた先頭のコミットを名指しした形（`push origin <コミット>:main`）だけを通し、出ていくコミットの一覧を見せて確かめる（Cpp-HAR-032・Cpp-HAR-040。GoVisualizer も 12-01 に同じ失敗をした。HAR-022） | `tests/harness.test.js` |
| リポジトリと一時ディレクトリの外を `rm -r` で消さない | hook `command-guard.py` が人に確かめる | `tests/harness.test.js` |
| リポジトリの直下に、決まったもの以外を置かない | テスト（Cpp-HAR-006） | `tests/harness.test.js` |
| テストが通り、通っていない行に理由がある状態で main に入れる | CI（[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)。`actions/setup-go`・Delve、`npm run coverage:check`） | `tests/harness.test.js`（CI のタグと CLAUDE.md、CI と `doctor.mjs` の Go の版の一致） |
| `src/`・`tests/`・`samples/` を変えたら、コミットの前に `npm run coverage:check` を通す | `coverage:check` が通ると印（`.harness/coverage.json`）を書き、hook [`.claude/hooks/commit-gate.py`](../../.claude/hooks/commit-gate.py) が `git commit` の前に照らし合わせる | `tests/harness.test.js` |
| `coverage:check` が「理由のない行」と言ったら、流し直して通っても「ぶれ」で済ませない。その行に届くテストがあるかを確かめる（届く例を書いて動かす。届かない守りの行なら理由を登録する）。CppVisualizer では、どのテストも届かない行がふだん「通っている」と数えられ、その行にエンジンの誤りがあった（Cpp-HAR-044 の写し） | 仕組みはない（読み方の決まり） | — |
| エンジン・言語プロファイル・サンプルを変えたら、コミットの前に `npm run test:dom` を流す | `commit-gate.py` が印 `test-dom` を求める。`test:dom`（[`scripts/capture-dom.mjs`](../../scripts/capture-dom.mjs)）は Phase 0 で写した。比べる相手に画面のビルドがない最初のコミットでは、全部を新しいサンプルとして印を書く | `tests/harness.test.js` |
| 画面（JSVisualizer の作業ブランチ）を変えたら、JS・Python・Java・C・C++・Go の画面の違いが、意図して認めた違いだけであることを確かめてからタグを付ける | [`scripts/check-siblings.mjs`](../../scripts/check-siblings.mjs)（ふだんは JS 版と、変更が使う機能を持つ言語だけ。Cpp-HAR-015）が `--all` で、違いがない・または認めた違いの一覧（`scripts/siblings-accepted.json`。前と後の表示のハッシュ。CppVisualizer と同じもの）に載った違いだけなら印（`.harness/siblings.json`）を書き、`commit-gate.py` が `../JSVisualizer-multilang` での `git tag` の前に照らし合わせる。JS 版の比べる相手は相手のタグの `build:interp` のエンジンで作る。印の対象は画面のソース・JS のエンジン・一覧・比べる道具。比べている途中でそれらが変わったら失敗にする（Cpp-HAR-004・Cpp-HAR-039・HAR-021） | [`tests/siblings.test.js`](../../tests/siblings.test.js)・`tests/harness.test.js` |
| テスト・hook・ソースを変えたら、わざと壊す確認（mutation）を通す | [`scripts/mutation-check.mjs`](../../scripts/mutation-check.mjs)（ハーネスの壊し方と、Phase 0 で足したエンジン・本物との比べ方の壊し方。2026-12-07 時点で 95 通り）が、前に通ってから壊し方・壊すファイル・テストのファイルが変わった通りだけを流し、見つけた通りの鍵を印に書く。`commit-gate.py` とループ（`scripts/loop.mjs`）が、コミットのファイルに関わる通りの印を照らし合わせる。全部の通り（`--all`）は高々 1 日 1 回、人の手で流し（ループの hook が止める）、1 日以上たったら SessionStart の hook が知らせる（HAR-017。Cpp-HAR-036） | `tests/harness.test.js`・`tests/loop.test.js` |
| 文書を変えたら、文書のテストを通す。文書が指すファイルは実在する。ADR の写しに反映済みの印 | テスト。文書を変えたコミットの前に、`commit-gate.py` がその場で流す（Cpp-HAR-021・022） | [`tests/docs.test.js`](../../tests/docs.test.js) |
| 他のリポジトリに回した課題を、報告書に書くだけで終わらせない | 台帳 `../agentic-coding-notes/cross-repo/`。SessionStart の hook [`.claude/hooks/cross-repo-ledger.py`](../../.claude/hooks/cross-repo-ledger.py)（Cpp-HAR-016） | `tests/docs.test.js`・`tests/harness.test.js` |
| セッションを終えても、次のセッションで続きができる | Stop の hook [`.claude/hooks/handoff-gate.py`](../../.claude/hooks/handoff-gate.py)（書かせる。Cpp-HAR-020）と SessionStart の hook [`.claude/hooks/handoff-show.py`](../../.claude/hooks/handoff-show.py)（見せる。Cpp-HAR-027） | `tests/harness.test.js` |
| 呼び出しの深さの上限まで再帰しても、画面が止まらない（エンジンのテストだけでは見つからない） | テスト（Cpp-HAR-033。上限 `MAX_CALL_DEPTH` の深さの止まらない再帰を、ブラウザで最後まで進めて全タブを開く）。わざと壊す確認に「上限をなくす」。上限は 3,000 段（12-04、台帳 XR-021 を画面の作業ブランチで直して戻した。XR-030） | `tests/ui-deep-recursion.test.js` |
| ループ（段階 L）に許さないこと（push・タグ・`gh`・リポジトリの外への書き込み・ハーネスとループ自身の変更）を止める。人に返す条件・上限で止まる。hook が効かなければ起動しない | hook `loop-guard.py`（環境変数 `GOVIS_LOOP=1` のときだけ働く）と起動スクリプト `scripts/loop.mjs`（[docs/loops/README.md](../loops/README.md)） | `tests/loop.test.js` |
| 7 つの hook が、決まった出来事に登録されている | `.claude/settings.json` | `tests/harness.test.js`（段階 S の終わりの条件） |

**わざと壊す確認（mutation）について**：テストされる側のコードをわざと壊し、テストが失敗する（誤りを見つける）ことを確かめる。壊し方は、見張り続けたい誤りを人が選んで表（`scripts/mutation-check.mjs` の `MUTATIONS`）に書く。網羅的なミューテーションテストではない。

**まだ文章だけのルール**：ドキュメントを平易な日本語で書く、計画を変えたら開発計画書の表を直す。

## ハーネスの変更の記録（HAR）

失敗が起きたら、指示を足すだけで済ませず、ハーネスの側を直し、ここに記録する。形は ADR と同じ：起きた失敗、変えた仕組み、その仕組みが失敗を止めることの確かめ方。ループで起きた失敗は `docs/loops/LOOP-NNN-*.md`（段階 L）。

| HAR | 失敗・きっかけ | 仕組み | 状態 |
|---|---|---|---|
| [001](HAR-001-sibling-tests-skipped-in-mutation.md) | わざと壊す確認の一時的な作業ツリー（`/tmp`）からは兄弟のリポジトリが見えず、CppVisualizer の HAR・台帳を使うテストが飛ばされて、壊したことを見逃した（段階 S の初回） | `tests/docs.test.js` が兄弟を git の本体の作業ツリーの隣で探す。ほかの言語は台帳 XR-014 | 済み |
| [002](HAR-002-mutation-hung-on-large-diff.md) | わざと壊す確認が、変数の変化の列（数千行）の差分の計算で 40 分以上止まった。テスト 1 つの打ち切り（SIGTERM）も `node --test` が受け止めて効かなかった | `tests/line-state.test.js` は最初に食い違った所の前後だけを比べる。`mutation-check.mjs` は SIGKILL で打ち切り、時間切れを別に表示する | 済み |
| [003](HAR-003-pgrep-kill-own-shell.md) | `pgrep -f` の結果を確かめずに `kill` に渡し、自分のシェルを止めた（hook は `pkill -f` だけを見ていた） | hook `command-guard.py` が `$(pgrep -f …)` と `kill` の組み合わせ・`pgrep -f … \| xargs kill` も止める | 済み |
| [004](HAR-004-mutation-caught-only-by-oom.md) | わざと壊す確認で、メモリが足りずに落ちることで見つけていた壊し方（容量が膨らむ）を、写しの共有の後に見逃した（10 分の時間切れ） | スライスの元の配列に暫定の上限（2^20 個）を設け、超えたら説明して止める。出力の違いで見つかる | 済み |
| [005](HAR-005-ci-missing-ui-deps.md) | 画面のテスト（`tests/ui-*.test.js`）を足したら、CI だけがサイトのビルドで落ちた（画面の依存を入れていなかった。手元には兄弟の `node_modules` がある） | CI に画面の依存と JS のエンジンの bundle の手順を写し、`tests/harness.test.js` が「画面のテストがあれば、CI がその手順を持つ」を確かめる | 済み |
| [006](HAR-006-loop-probe-misreported-api-error.md) | ループの最初の起動で、手元の claude が古く API が断ったのを「hook が効いていない」と報告した。`--help` も読み飛ばして起動しかけた | `scripts/loop.mjs` が API の断りを読み分け、項目の回では試した回数を上げずに人に返す。知らない引数では起動しない。`npm run doctor` が claude の版を調べる | 済み |
| [007](HAR-007-map-range-order-in-state-test.md) | 変数の状態の比較が、map を range で回す例（04_maps.go）を比べていて、CI でたまに落ちた（`_nostate` を付けるのが人の注意だけだった） | `tests/line-state.test.js` が AST から map を回す例を見つけ、`_nostate` がなければ失敗する。例を分けた | 済み |
| [008](HAR-008-loop-running-handoff-and-live-log.md) | ループの実行中、引継ぎの hook が人のセッションに引継ぎを書かせようとした（書くとループの回を「人に返す」にする）。回の途中のログが見えず、Stop の hook で続けた回の時間を短く記録した | ループが実行中の印 `.loop/running` を置き、引継ぎの hook は人のセッションでは止めない。ログは受け取るたびに書き足す。時間は足し合わせる | 済み |
| [009](HAR-009-pgrep-wait-self-match.md) | 確認の終わりを待つ見張り（`while pgrep -f …`）が自分に当たって抜けず、ループの回が 9〜18 分むだに待った。わざと壊す確認は 1 つずつ順に流して 11 分以上かかっていた | hook `command-guard.py` が待ちの条件の `pgrep -f` を止める（Monitor にも）。1 回分の指示に待ち方を書く。わざと壊す確認を 4 つ並べて流す | 済み |
| [010](HAR-010-quoted-redirect-misread.md) | ループの hook が、`node -e "…c=>/^(maybe\|run):/…"` の引用符の中の `=>` と `/` を、リポジトリの外（`/^(maybe`）への書き込みと読んで止めた（0015） | 書き込み先と区切りを読む `protect-production.py` が、引用符の中の `>`・`\|`・`;` を数えない（ループの hook も同じ読み方を使う） | 済み |
| [011](HAR-011-mutation-pins-loop-edited-text.md) | わざと壊す確認の壊し方が、ループが書き換えるマニュアルの文面（サンプルの数・todo の段落）を固定で持ち、6 回目の起動の最初の回（P4-001）でテストが落ちて人に返った | 壊し方を、ループが書き換えない所（数を含まない文・節の始まり）に頼る形にした | 済み |
| [012](HAR-012-docs-test-ignored-cache-order.md) | 文書のテストが、テストを流すうちに作られる `tests/.cache/`（.gitignore 済み）を実在するファイルと数え、テストの組み合わせが変わった CI で落ちて、公開のジョブが動かなかった | `.gitignore` に当たる場所は、実在するかを調べない。ないファイルを見逃さないことは、わざと壊す確認で確かめる | 済み |
| [013](HAR-013-delve-reads-multiline-declaration.md) | Delve が複数の行にまたがる変数の宣言（`students := []Student{…}`）の途中の行で止まり、まだ代入していない変数のごみを読んで、CI の比較が落ちた（手元はキャッシュで隠れていた） | P2-029 の range の見出しと同じく、宣言の途中の行ではその変数を読まない。わざと壊す確認で見張る | 済み |
| [014](HAR-014-goroutine-order-varies-on-slow-machines.md) | 同期のないゴルーチンの出力の順が、本物の GOMAXPROCS=1 でもマシンの速さで変わり（sysmon が席を取り上げる）、CI で本物との比較が落ちた | 名前に `_anyorder` の例は行を並べ替えて比べる。スケジューラーの規則は単体のテストで確かめる | 済み |
| [015](HAR-015-anyorder-missed-by-loop.md) | 同期で決まらない順に頼る例に、ループが `_anyorder` を付け忘れ、CI で落ちた（HAR-014 は指示だけで防いでいた） | `go` 文のある例は本物を同時に 16 個動かして揺れを調べ、揺れたのに `_anyorder` がなければテストが落とす | 済み |
| [016](HAR-016-mutation-pins-cpp-har-number.md) | わざと壊す確認の壊し方が、ハーネスの写しの印の番号（`Cpp-HAR-033`）を固定で持ち、CppVisualizer に HAR が増えて印を上げると古くなった。メモリのビューの画面のテストが、カバレッジの計測で遅いときに帯を引く前に測った | 壊し方を番号に頼らない形にした。画面のテストは帯が引かれるのを待つ | 済み |
| [017](HAR-017-mutation-changed-only.md) | わざと壊す確認（mutation）を、テスト・hook・ループの起動スクリプトを変えるたびに全部の通り（83 通り、7〜8 分）流していたが、テストの穴はほぼすべて壊し方を足したときに見つかっていた（Cpp-HAR-036 の写し。台帳 XR-034） | `mutation-check.mjs`（通りごとの印・変わった通りだけ・`--all`・`--status`）・`commit-gate.py` とループ（関わる通りの印だけ）・`loop-guard.py`（ループで `--all` を止める）・`handoff-show.py`（全部を流してから 1 日たったら知らせる）・テスト・`mutation-check.mjs` に 8 通り | 済み |
| [018](HAR-018-sibling-change-breaks-base-build.md) | 画面の作業ブランチ（JSVisualizer の a88ca48）で JS の言語プロファイルが `describeValue`・`flowOf` も読むようになり、JS のエンジンの代わり（stub）に名前がないので、手元のビルドと `test:dom` の比べる相手のビルドが落ちた（Cpp-HAR-038 の写し。台帳 XR-036） | `build.mjs`（`engineStub`：画面が読み込む名前を集めて出す）・`capture-dom.mjs`（比べる相手の `build.mjs` でビルドできないときだけ、今の `build.mjs` で）・テスト・`mutation-check.mjs` に 2 通り | 済み |
| [019](HAR-019-mutation-leftover-dirs.md) | わざと壊す確認（mutation）を止めると、`node --test` の親だけが止まり、子のテストのプロセスが動き続けて一時的な作業ツリーを作り直す。SIGKILL で止められると作業ツリーが残る（Cpp-HAR-037 の写し。台帳 XR-035。このリポジトリでは残りはなかった） | `mutation-check.mjs`（`spawnGroup`・`killGroup`・名前にプロセスの番号・起動のときに `staleMutationDirs` で片付ける）・テスト・`mutation-check.mjs` に 2 通り | 済み |
| [020](HAR-020-uncommitted-sibling-har.md) | CppVisualizer の別のセッションが HAR-039 を書きかけ（未コミット・「結果」が空欄）のとき、`tests/docs.test.js` が向こうの作業ツリーのファイルを数えて「HAR-039 まで読んで印を上げる」と落ち、hook（`commit-gate.py`）がこちらのコミット（エンジンのタグの上げ）を止めた | `tests/docs.test.js`（`latestCommittedHar`：向こうでコミット済みの HAR だけを数える）・テスト・`mutation-check.mjs` に 1 通り | 済み |
| [021](HAR-021-siblings-accepted-diffs.md) | 画面のタグの前の兄弟の画面の比べが、まったく同じときだけ印を書き、意図した違いを認める道がなかった。JS 版の比べる相手にも今のエンジンを入れていたので、エンジンを置き換えた違いが見えなかった。Go の画面は比べていなかった（Cpp-HAR-039 の写し。台帳 XR-038） | `check-siblings.mjs`（6 つの言語・認めた違いの一覧・`--accept`・JS の相手のエンジン・前のタグにないサンプル）・`scripts/lib/siblings.mjs`・`scripts/siblings-accepted.json`・`harness-stamp.mjs`（印の対象の `also`）・`commit-gate.py` の文言・`tests/siblings.test.js`・`mutation-check.mjs` に 7 通り。`js-dom-compare.mjs`・`site-dom-compare.mjs` を消した | 済み |
| [022](HAR-022-pinned-push.md) | 共有のリポジトリで、push の許可を取ったあとに別のセッションが足したコミットまで出ていった（CppVisualizer の push で、こちらの台帳のコミット 37c160b が出た。Cpp-HAR-040 の写し） | `command-guard.py`（`unpinned_branch_push`：ブランチの push は確かめたコミットを名指しした形だけを通す。タグは通す）・CLAUDE.md・`tests/harness.test.js`（タグの判定はテストの中で作ったリポジトリで）・`mutation-check.mjs` に 2 通り | 済み |
| [023](HAR-023-tag-listing-misjudged.md) | 画面の作業ブランチのタグの一覧を見るだけのコマンド（`git -C JSVisualizer-multilang tag --sort=-creatordate`）を、hook（`commit-gate.py`）がタグを作る形と取り違えて止めた | `commit-gate.py`（`tag_creates`：タグの名前があり、一覧の形の選択肢がないときだけタグを作る形とみなす。選択肢の値は名前とみなさない）・`tests/harness.test.js`・`mutation-check.mjs` に 2 通り | 済み |
| [024](HAR-024-siblings-stale-worktrees.md) | 画面の比べ（`check-siblings`）が SIGKILL で止められると、一時的な作業ツリーが兄弟のリポジトリに登録されたまま残る（CppVisualizer で起きた。Cpp-HAR-042 の写し） | `check-siblings.mjs` が作業ツリーの名前にプロセスの番号を入れ、起動のときに前の回の残りを片付ける（`lib/siblings.mjs` の `staleSiblingDirs`）・`tests/siblings.test.js`・`mutation-check.mjs` に 2 通り | 済み |
| [025](HAR-025-deep-recursion-alone.md) | 3 つの確認を同時に流すと、深い再帰の画面のテストがメモリ不足で時間切れになる（CppVisualizer で起きた。Cpp-HAR-043 の写し。台帳 XR-066） | `scripts/lib/alone-tests.mjs`（単独で流すテストの一覧）・`scripts/test.mjs`・`--defer-alone`（後回し。`npm run test:alone` を流すまでコミットの印が付かない）・ループの指示と `loop-guard.py` | 済み |

## エージェントが使う道具

| 道具 | 使い方 |
|---|---|
| 全テスト | `npm test` |
| カバレッジの抜け | `npm run coverage:check`（通ると印を書く） |
| 単独で流すテスト（深い再帰の画面） | `npm run test:alone`（`coverage:check`・`mutation:check` を `-- --defer-alone` で流したあとに。HAR-025） |
| 環境の点検 | `npm run doctor`（go・dlv・兄弟の worktree のタグ・Chromium・hooks） |
| わざと壊す確認（mutation） | `npm run mutation:check`（前に通ってから変わった通りだけ）・`-- --all`（全部。高々 1 日 1 回、人の手で）・`-- 名前の一部`（見つけた通りを印に足す） |
| 印の確認 | `node scripts/harness-stamp.mjs check coverage｜test-dom｜siblings`・`node scripts/mutation-check.mjs --status [ファイル…]`（わざと壊す確認は通りごと） |
| 画面の回帰テスト | `npm run test:dom`（変更の前と後の、全サンプル × 全タブの表示を比べる。通ると印を書く） |
| 1 つの場面のスクリーンショット | `node scripts/shot.mjs <サンプル｜ファイル.go> [--human N] [--end] [--human-back N] [--tab memory] [-o 出力.png]`（ブラウザのエラーも表示） |
| 全サンプル × 全タブの撮影 | `node scripts/capture-spike.mjs <出力先>`（ブラウザのエラーの一覧） |
| エンジンだけで実行 | `node scripts/run.mjs main.go [入力のファイル]` |
| 確認用（テストではない） | `scripts/dev/`：`dump-tree.mjs`（`@lezer/go` の木）・`cmp.mjs`（本物と並べた一覧）・`state-diff.mjs`（Delve との最初の違い） |
