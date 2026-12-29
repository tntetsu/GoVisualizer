# CLAUDE.md

このファイルは、Claude Code がこのリポジトリで作業する際のガイドです。

<!-- 反映済み: ADR-016 -->

## プロジェクト概要

**GoVisualizer** は、Go のプログラムの実行過程をステップごとに可視化する、プログラミング教育用の Web アプリです。[JSVisualizer](../JSVisualizer)（JS 版。授業で本番稼働中）、[PyVisualizer](../PyVisualizer)、[JavaVisualizer](../JavaVisualizer)、[CppVisualizer](../CppVisualizer)（C/C++ 版）に続く言語で、同じ画面・同じ 12 種類のビューを使います。

多言語化の全体の計画は [PyVisualizer の docs/multilang-plan.md](../PyVisualizer/docs/multilang-plan.md)（4.4 節が Go）。このリポジトリの計画は [docs/development-plan.md](docs/development-plan.md)、始め方（段階 S・L とループの設計）は [docs/start-plan.md](docs/start-plan.md)。**作業を始めるときは、まず [docs/handoff.md](docs/handoff.md)（引継ぎ）を読む**（「0. 最新」の節は、SessionStart の hook がセッションの始まりに見せる。Cpp-HAR-027）。

方針の要点（CppVisualizer と同じ）：

- **評価器は Go 用に新しく書く**。JS・Python・Java・C/C++ の評価器には変換しない
- **共通化はトレース（実行状態の配列）より上の層で行う**。JSInterpreter の共通コア（`Recorder`・`TraceDebugger`・ステップ操作・TraceEvent の形）と、JSVisualizer の画面（12 種類のビュー・言語プロファイル）を使う
- **実行時の状態はすべて配列に記録する**（オムニシェント・デバッグ）
- **AST のノード型名は、意味が同じ構文には JS（ESTree）の名前を使い**、Go 固有の構文には新しい型を足す
- 言語ごとの差は**言語プロファイル**でフロントエンドに渡す
- パーサーは `@lezer/go` ＋ 自前の AST 変換（式の骨組みは組み直す。構文エラーの説明は自前。ADR-001）
- **人が決めることと、ループに任せることを分ける**（[docs/start-plan.md](docs/start-plan.md) の 1 節）。設計の判断（ADR）と共有の土台の変更は人とのセッションで、決まった範囲を埋める作業はループ（段階 L で作る）で行う

**現在のステータス**（2026-12-04）: **段階 S・Phase 0（スパイク）は済み**（Go）。`@lezer/go` は式の骨組みを組み直して使う（ADR-001）。値の表現・型の検査・本物との比べ方は ADR-002〜004。本物の Go・Delve との比較がすべて一致し、全ビューに載った。Phase 1（スライスの見せ方。ADR-006）・段階 L（ループを作る）・Phase 2〜3（ループで 31 項目）・Phase 4（アプリ。2026-12-03 に GitHub Pages で公開）・Phase 5（ジェネリクス。ADR-007）・Phase 6（実行の流れの設計。ADR-008）・Phase 7（ゴルーチンとチャネル。ADR-009）・Phase 8（イテレーター。ADR-010）も済み。共通化（XR-030）は共通コア・画面・Go が済み。段階ごとの内容は [docs/development-plan.md](docs/development-plan.md) の 4 節の表（経緯はそちらを正とし、ここには書き足さない）。今の作業の状態は [docs/handoff.md](docs/handoff.md)。どの文書が正かは [docs/sources-of-truth.md](docs/sources-of-truth.md)。

## 関連リポジトリ

| リポジトリ | 役割 | GoVisualizer との関係 |
|---|---|---|
| [../CppVisualizer](../CppVisualizer) | C/C++ 版 | **第一の手本で、ハーネスの正**。構成・テスト・スクリプト・CI・文書は、CppVisualizer のものを写して Go 用に直す（[docs/development-plan.md](docs/development-plan.md) の 5 節）。ポインタ・構造体の画面も Cpp のものを使う |
| [../JavaVisualizer](../JavaVisualizer)・[../PyVisualizer](../PyVisualizer) | Java 版・Python 版 | 型付きの変数とゼロ値の見せ方は Java のものを使う。画面を変えたら、両方の画面が変わらないことを確かめる |
| [../JSInterpreter](../JSInterpreter) | JS のインタプリタ | 共通コア `js-interpreter/core` を使う（作業ブランチ `feature/interp-core`、worktree `../JSInterpreter-core`） |
| [../JSVisualizer](../JSVisualizer) | JS 版のサイト（画面とビュー） | 画面を言語プロファイルで共有する（作業ブランチ `feature/multilang`、worktree `../JSVisualizer-multilang`） |
| [../BhvVisualizer](../BhvVisualizer) | 学習ログの収集・分析（Firebase） | 授業で本番稼働中。学期中は触らない |

## リポジトリ全体の地図

Visualizer のファミリーの一覧と依存の関係は、[../agentic-coding-notes/docs/projects-map.md](../agentic-coding-notes/docs/projects-map.md)（非公開）。ここには写さない。

**他のリポジトリの参照と更新**（正は地図の同じ名前の節）：他のリポジトリの内容は自由に参照してよい。更新は田中さんが許可したときだけ行い、push・公開はそのたびに確認を取る。授業で稼働中の JSVisualizer・JSInterpreter・BhvVisualizer の main は、学期中は許可があっても更新しない（hook `.claude/hooks/protect-production.py` が止める）。作業ブランチの worktree（`../JSVisualizer-multilang`・`../JSInterpreter-core`）・agentic-coding-notes は、ほかのセッションも同じ作業ツリーを使う。コミットするときは `git -C <リポジトリ> status --short` を見て、自分が変えたファイルだけを名指しして `git add` する（`git add -A`・`git commit -a` は hook `command-guard.py` が止める。Cpp-HAR-029）。push の前は `git -C <リポジトリ> log --oneline @{u}..HEAD` で出ていくコミットが自分のものだけかを見て、確かめた先頭のコミットを名指しした push だけのコマンド（`git -C <リポジトリ> push origin <コミット>:main`）で行う（ほかのコマンドとつなぐ・名指ししないと hook が止める。Cpp-HAR-032・Cpp-HAR-040）。

**共通コア・JS のエンジンのタグを上げる依頼**（2026-12-08、田中さんが決めた）：JSInterpreter の feature/js-lezer のセッション（jsinterpreter-lezer）から、共通コア（multilang-core-*）・JS のエンジン（multilang-lezer-*）のタグを上げる依頼が来たら、次までは田中さんに尋ねずに進めてよい：CI（`.github/workflows/ci.yml`）のタグ（INTERP_CORE_REF・INTERP_LEZER_REF）と CLAUDE.md のタグの一覧の書き換え、いつもの確認（重い確認は、ほかのセッションと重ならないよう 1 つずつ）、このリポジトリへのコミット、台帳 XR-037 への 1 行のコミット（台帳は push しない）。
共通コアが変わるときは、いつもの確認に加えて、古いタグの共通コアと新しいタグの共通コアで、このリポジトリの題材とテストのプログラムの止まり方（humanStep の停止点・ステップ数・出力・エラーの文面）を比べる（いつもの確認は、前も後も手元の今の共通コアで比べるので、共通コアの違いが見えない）。依頼に書かれていない違いがあれば、「想定していないこと」として田中さんに尋ねる。
済んだら依頼元に、コミットの番号と確かめたこと（test:dom の結果と、依頼に書かれた振る舞いの変化を確かめた結果）を返す。
**push・公開は、依頼元のセッションが田中さんの許可を取って、コミットを名指しした形で行う**（このセッションでは push しない）。push の後の CI の結果は、依頼元のセッションが見て、このリポジトリのセッションに一言返す（成功なら run の番号、落ちたらその知らせ。落ちたときに直すのはこのリポジトリのセッション）。
想定していないこと（ハーネスの新しい HAR でコミットが止まる、画面や止まり方が意図せず変わるなど）は、これまでどおり田中さんに尋ねる。

## 作業上の注意

### 授業で本番稼働中のリポジトリ

JSVisualizer と BhvVisualizer は「ソフトウェア基礎論」（2026-09-30〜2027 年 1 月）で本番稼働中。

- JSInterpreter・JSVisualizer・BhvVisualizer の **main には触らない**（**hook が強制する**）。マージは学期後（2027 年 2 月以降。台帳 XR-001）
- 画面・共通コアに Go のために足すもの（スライスの見せ方・ゴルーチン）は、**作業ブランチ**に足す。足したら、ほかの言語の画面が変わらない（変わったら、意図した違いだけである）ことを `scripts/check-siblings.mjs` で確かめる（タグの前は `--all` で JS・Python・Java・C・C++・Go の 6 つ。意図した違いは読んでから `--accept <言語>=<理由>` で認めた違いの一覧に入れる。Cpp-HAR-039）
- **土台の参照はタグで固定する**。2026-12-27 時点の最新は、JSInterpreter の `multilang-core-2026.12.15`・`multilang-master-2026.11.25.2`・`multilang-lezer-2026.12.27`、JSVisualizer の `multilang-2026.12.11`。CI はこのタグを参照する（`tests/harness.test.js` が CI の `env` との食い違いを調べる）
- 手元の開発は、兄弟ディレクトリの worktree を `file:` で参照する（`package.json`）

### ハーネス（[docs/harness/](docs/harness/README.md)）

- ルールは、できるだけ文章でなく仕組み（hooks・権限・テスト・CI）で強制する。どのルールをどの仕組みが強制しているかは [docs/harness/README.md](docs/harness/README.md) の表。**ハーネスの正は CppVisualizer**。向こうに HAR が増えたら読み、要るものを写して「反映済み: Cpp-HAR-NNN」の印を上げる（**テストが強制する**：`tests/docs.test.js`）
- **他のリポジトリに回す課題**は、台帳 [../agentic-coding-notes/cross-repo/](../agentic-coding-notes/cross-repo/README.md) に 1 件 1 ファイルで載せ、報告書・ADR からは番号（`XR-NNN`）で指す（**テストが強制する**）
- **引継ぎは、頼まれなくても応答を終える前に今の状態にする**（**hook が強制する**：Stop の hook `.claude/hooks/handoff-gate.py`）
- **失敗が起きたら、指示を足すだけで済ませない**。その回のうちにハーネスの側を直し、`docs/harness/HAR-NNN-*.md` に記録する。ループで起きた失敗は `docs/loops/LOOP-NNN-*.md`（段階 L で作る）
- hook に止められたら、返された理由に従う。hook の判定が誤っているときは、hook を直し、`tests/harness.test.js` に例を足す
- CI（`.github/workflows/ci.yml`）は push・プルリクエストで `npm run coverage:check` を流す。文書だけ（`docs/`・直下の `*.md`）の push では走らない（Cpp-HAR-028）

### 確認を取ること

- push、GitHub のリポジトリの作成・公開設定の変更、タグの push、デプロイにつながる操作は、実行する前に確認を取る（**仕組みが強制する**：`.claude/settings.json` の `permissions.ask` と hook `command-guard.py`）
- 計画・方針を変えたら [docs/development-plan.md](docs/development-plan.md) の表を更新する（**テストが強制する**：このファイルのステータスは 600 字まで）。ADR を足したら、[docs/sources-of-truth.md](docs/sources-of-truth.md) の 2 節の写しを読み、「反映済みの印」を上げる

### ドキュメント

- ドキュメントは日本語で書く（初学者にも分かる平易な日本語。英語のマニュアル・README は別に用意する）
- 設計上の決定は `docs/adr/ADR-NNN-*.md` に記録する。Phase ごとに報告書（`docs/phaseN-report.md`）を書く

### テスト

- テストは Node 標準の `node:test` を使う
- **Go の意味の正しさは、本物の処理系と比べるテストで確認する**：同じプログラムを `go run` で実行し、(1) 出力と終了のしかた、(2) 変数の状態の変化の列（Delve で取り出す。ADR-004）を比べる。`map` の繰り返しの順序に頼る出力は比べない。ゴルーチンは本物を `GOMAXPROCS=1` で動かし、同期で決まらない順に頼る例は `_anyorder`（行を並べ替えて比べる。HAR-014）
- **エラーメッセージ**：日本語は初学者向けの説明、英語表示では本物（`go build`・`go run`）と同じ文面。訳し漏れを検出するテストを最初から作る（`tests/messages-en.test.js`）
- **ルーチン**：`src/` を変えたら、コミットの前に `npm run coverage:check`（**hook が強制する**）。エンジンか言語プロファイルを変えたら `npm run test:dom`（**hook が強制する**）。テスト・hook・ソースを変えたら `npm run mutation:check`（わざと壊す確認（mutation）。変わった通りだけ。関わる通りの印を **hook が強制する**）。全部の通り（`-- --all`）は高々 1 日 1 回、人の手で（HAR-017）。確認を同時に流すときは、`coverage:check` と `mutation:check` に `-- --defer-alone` を付け、すべて終わってから `npm run test:alone`（深い再帰の画面のテストは単独で流す。流すまでコミットの印が付かない。HAR-025）

## コマンド

```bash
npm install                     # 兄弟ディレクトリに ../JSInterpreter-core・../JSVisualizer-multilang が必要（file: 依存）
npm test                        # 全テスト
npm run coverage:check          # カバレッジの抜けの確認（通ると印を書く）
npm run test:alone              # 単独で流すテスト（深い再帰の画面）だけ。coverage:check・mutation:check を -- --defer-alone で流したあとに（HAR-025）
npm run test:dom                # 画面の回帰テスト（変更の前と後の全サンプル × 全タブの表示を比べる。通ると印を書く）
npm run doctor                  # 開発環境の点検（go・dlv・兄弟の worktree・Chromium・hooks）
npm run mutation:check          # わざと壊す確認（mutation）：わざと壊して、テストが見つけるか（前に通ってから変わった通りだけ。-- --all で全部）
node scripts/build.mjs --serve  # ビルドして http://127.0.0.1:8129/ で配信
node scripts/run.mjs main.go    # エンジンだけで実行（出力と終了コード）
node scripts/shot.mjs 30_slices --human 12 --tab memory   # 1 つの場面のスクリーンショット（ブラウザのエラーも）
go run main.go                  # 本物で実行（比較の正解。Go は ~/.local/go、Delve は ~/go/bin。どちらも ~/.local/bin にリンク）
go build -gcflags='all=-N -l' -o /tmp/x main.go && dlv exec /tmp/x   # 変数の状態を見る（最適化を切る）
```
