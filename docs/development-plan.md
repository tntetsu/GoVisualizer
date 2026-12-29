# GoVisualizer 開発計画書（初版 2026-12-01）

<!-- 反映済み: ADR-016 -->

Go のプログラムの実行過程を可視化する。出発点は [PyVisualizer の docs/multilang-plan.md](../../PyVisualizer/docs/multilang-plan.md) の 4.4 節（範囲・値の表現・正解の取り方）。始め方は [start-plan.md](start-plan.md)（2026-12-01 に決めた。段階 S・L とループの設計）。

ほかの多言語版（Py・Java・Cpp）との違いは、**プロンプト・コンテキスト・ハーネスの 3 層をそろえた状態で始め、Phase 2〜3 と、Phase 4 以降の中身の「範囲を埋める作業」をループ（`claude -p` を 1 項目ずつ呼ぶ起動スクリプト）に任せる**こと（[start-plan.md](start-plan.md) の 1 節・3 節）。比べる相手は、ハーネスの後の CppVisualizer の Phase 2〜10（人とのセッションだけで進めた）。

## 1. 目的と範囲

- 入門の Go（基本の型・`:=`・`for`・配列とスライス・`map`・構造体とメソッド・ポインタ・インターフェース・複数の戻り値と `error`・`defer`/`panic`/`recover`・`fmt`）を可視化する
- **教育的な価値の中心はスライス**（元の配列・長さ・容量・`append` で共有が切れる時）。メモリのビューで共有を見せる
- その先に（2026-12-03 に田中さんが決めた順）、**ジェネリクス**（Phase 5）、言語をまたぐ**実行の流れ**の設計（Phase 6）、**ゴルーチンとチャネル**（Phase 7）、**イテレーター**（Phase 8）。
  ジェネリクスとイテレーターは、Java・C++・Python・JS と見せ方をそろえる（台帳で回す）
- サイトは 1 つ（`…/GoVisualizer/`）。リポジトリは private で始め、Phase 4（アプリ）の後の 2026-12-03 に公開した（CppVisualizer と同じ）

## 2. 構成（予定。CppVisualizer と同じ）

| 役割 | ファイル（予定） |
|---|---|
| ソース → AST・構文エラーの説明 | `src/engine/parse.js`（`@lezer/go`） |
| 静的な検査（コンパイルエラー。Go は使わない変数・`import` もエラー） | `src/engine/check.js` |
| 評価器・値の表現・標準ライブラリ（`fmt`・`strings`・`strconv`・`sort`・`errors`） | `src/engine/` |
| 言語プロファイル | `src/lang/go.js`・`src/app.js` |
| ビルド | `scripts/build.mjs`（`web/`） |
| インタープリター単体（ライブラリ・CLI） | `src/lib/`（表の層・値の JSON・版）、`scripts/build-lib.mjs`（`go-interpreter.js` と CLI）、`scripts/run.mjs`（CLI の本体）。ADR-012、[library.md](library.md) |
| 本物との比較 | `go run`（出力・終了のしかた）と Delve（変数の状態の変化） |

## 3. Phase 0 で決めること（ADR にする。→ 決めた：ADR-001〜004）

| 論点 | 考えること |
|---|---|
| パーサー（ADR-001） | `@lezer/go` 1.0.1 の木をどこまで使えるか（Cpp では式の木を使わずに読み直した）。ジェネリクスの対応 |
| 値の表現（ADR-002） | 型ごとの幅の整数（`int` は 64 ビット。BigInt か範囲を絞るか）・ゼロ値・`float64` の表示（`0.30000000000000004`・`1e+21`）・文字列はバイトの列（`len("あ")` は 3、`for range` はルーン）・スライス（元の配列・`len`・`cap`）・`map` の順序 |
| 静的な検査（ADR-003） | `go vet`・`go build` のエラーのうち、どれを止めるか。文面は `go build` と同じ（英語）、日本語は初学者向けの説明 |
| 比較の方法（ADR-004） | Delve で 1 行ずつ進めて変数を読む方法（段階 S で `dlv exec` に `--init` のコマンドを渡して `locals` が読めることを確かめた。`-gcflags='all=-N -l'` で最適化を切る）。`map` の繰り返しの順序に頼る出力は比較に入れない |

## 4. フェーズ計画

| Phase | 内容 | 誰が回すか | 完了条件 | 状況 |
|---|---|---|---|---|
| **S. 立ち上げ** | S1 リポジトリを作る（private）。S2 Go と Delve を入れる。S3 CppVisualizer のハーネスとコンテキストの仕組みを写す（5 節）。S4 この計画書 | 人とのセッション | `npm test`・`doctor` が通り、6 つの hook が効くことを `tests/harness.test.js` で確かめた。CI（`actions/setup-go`）が通る | **済み（2026-12-01）**。1 セッション（CppVisualizer のセッションから）。GitHub は private（`tntetsu/GoVisualizer`）、CI は成功（run 46573254044、約 1 分）。わざと壊す確認の初回の見逃しから HAR-001（台帳 XR-014） |
| **0. スパイク** | `@lezer/go` の評価、小さな評価器、全ビューに載せる。3 節を決める。画面の道具（5 節の「Phase 0 で写す」）を写す | 人とのセッション | ADR-001〜004、報告書 `docs/phase0-report.md`、Go / No-Go | **済み（2026-12-01）。Go**。1 セッション。`@lezer/go` は式の骨組み（後置を二項演算子より弱く読む）・セミコロンを回避して採用（ADR-001）。本物の Go との出力 47 本・エラー 118 種・乱数の式 1,500 個・Delve の変数の変化 35 本がすべて一致（テスト 266 件、行のカバレッジ 98.8%）。画面は無改造で全ビューに載り、足りないのはスライスの見せ方（Phase 1）。報告書は [phase0-report.md](phase0-report.md) |
| **1. 土台の調整** | 画面の作業ブランチに、スライス（元の配列・`len`・`cap`・共有）の見せ方を足す（Phase 0 で、メモリのビューがスライスを要素の写しの箱に描き、共有が見えないと分かった）。ポインタ・構造体は Cpp の画面を使う（Phase 0 でそのまま使えた） | 人とのセッション（共有の土台なので） | JS・Python・Java・C/C++ の画面が変わらない（`check-siblings --all`）。タグ `multilang-*` | **済み（2026-12-02）**。1 セッション。見せ方は ADR-006（3 案から田中さんが A を選んだ：`len`・`cap`・`ptr` の 3 マス＋元の配列のマスへの矢印＋範囲の帯）。台帳 XR-020。作業ブランチのメモリのビューに `slice(v)` を足し、タグ `multilang-2026.12.02`。`check-siblings --all` で JS・Python・Java・C・C++ の画面が同じ。途中で、深さの上限を 1,000 段に下げた（画面が 3,000 段近くで止まる。XR-021）。報告書は [phase1-report.md](phase1-report.md) |
| **L. ループを作る** | [start-plan.md](start-plan.md) の 3 節のループの仕様書（`docs/loops/`）・進捗ファイル（`docs/progress.md`）・起動スクリプト（`scripts/loop.mjs`）を作り、1 回だけ回して確かめる | 人とのセッション | start-plan.md の 4 節のテストが通る。わざと壊す確認にループの部品を足す | **済み（2026-12-02）**。1 セッション。仕様書 [loops/README.md](loops/README.md)・起動スクリプト `scripts/loop.mjs`・ループの hook `loop-guard.py`・テスト `tests/loop.test.js`（19 件）・わざと壊す確認にループの部品。最初の起動（`--items 3`、約 51 分・3.3 ドル）で P2-001〜003 が 3 つとも済み、hook が止めたのは 0 回。起動の前後の失敗から HAR-006（古い claude を API が断ったのを誤って報告）・HAR-008（実行中に引継ぎの hook とぶつかる・回の途中のログが見えない）。記録は `docs/loops/runs/` |
| **2〜3. エンジン・言語プロファイル** | 1 節の入門の範囲を埋める（進捗ファイルの P2） | **ループ**。人は返ってきた判断と、push の許可 | 進捗ファイルの P2 の項目がすべて済み、確認がすべて通る | **済み（2026-12-03）**。ループの 5 回の起動で 31 回（0001〜0031）、31 項目がすべて 1 回目で済んだ。計 46.5 ドル。人に返したのは 1 回（hook が同じ理由で 2 回。1 回分の指示の書き漏れ）。項目のうち 19 はループ自身が見つけた課題。ループの周りのハーネスの直しは HAR-006〜010。記録は `docs/loops/runs/` |
| **4. アプリ** | サンプル（JS 版の 21 本に対応する 20 本。Java・C と同じ番号。継承は構造体の埋め込みに替える。12 はクロージャ。Go 向け 9 本：今の 30〜37 と入力）、マニュアル（日本語・英語）、デプロイの準備（手動で実行したときだけ公開するジョブ）、README → **リポジトリを公開**（2026-12-03 に田中さんが決めた。Phase 2〜4 を 1 行にまとめたまま、アプリの項目が進捗ファイルになかった） | 道具（マニュアルの撮影・形のテスト・公開のジョブ・マニュアルの骨組み・README）は人、中身（サンプル 1 本ずつ・マニュアルの Go 向けの節）はループ。公開は人（そのたびに許可） | 全サンプル × 全タブでブラウザのエラー 0 件、マニュアルの形のテスト | **済み（2026-12-03）**。道具は人とのセッションで写し、中身（サンプル 10・マニュアル 6 項目）はループの 6 回目の起動（0033〜0048、16 項目すべて 1 回目で済み、12.90 ドル。最初の 0032 は人のセッションの誤りで人に返った：HAR-011）。サンプル 30 本 × 全タブでブラウザのエラー 0 件。2026-12-03 に公開した（https://tntetsu.github.io/GoVisualizer/。公開は手動の実行で）。報告書は [phase4-report.md](phase4-report.md) |
| **5. ジェネリクス** | 総称関数・総称型・制約（`any`・`comparable`・`~int \| ~float64`・`cmp.Ordered`）・`slices`／`maps` パッケージ。見せ方は「型引数が何に決まったか」：呼び出しの名前に型引数（推論したものも。`Max[int](3, 5)`）、変数は実際の型（`int a`）、制約を満たさないエラー。画面は変えない（ADR-007。`maps` は Phase 8）。Java（自作の総称クラス）・C++（テンプレート）に同じ見せ方を台帳で回す | 設計（ADR）は人、埋める作業はループ（P5-001〜006） | 本物の Go との比較テストがすべて通る | **済み（2026-12-03）**。ADR-007（案 A）を人とのセッションで採用し、エンジンはループの 8 回目の起動（0057〜0062、6 項目すべて 1 回目で済み、12.12 ドル）。サンプル 31 本 × 全タブでブラウザのエラー 0 件。Java・C++ は XR-024・XR-025。報告書は [phase5-report.md](phase5-report.md) |
| **6. 実行の流れの設計** | ゴルーチン・ジェネレーター・`iter.Pull` を「実行の流れ」と「切り替わり点」で表す（共通コアのトレースの各イベントに流れの番号）。各ビューの見せ方。切り替える細かさ（既定は止まる所だけ＝チャネル・`sync`・`Gosched`・終わり、選べば文ごと＝データ競合を見せる）。言語をまたぐ ADR と台帳（共通コア・画面の作業ブランチ）。評価器の形は ADR-005（ジェネレーター＋トランポリン。止めて再開できる。Python も同じ形：Py ADR-015） | 人とのセッション（共有の土台なので） | ADR、JS・Python・Java・C/C++ の画面が変わらない（`check-siblings --all`）、タグ `multilang-*` | **済み（2026-12-04）**。[ADR-008](adr/ADR-008-execution-flows.md)：流れ（自分のコールスタックを持つ実行の 1 本）と切り替わりを TraceEvent の任意の欄 `flow`・`flows` で記録。ジェネレーターは呼んだ側のスタックの上につなげ、ゴルーチンは並べる。既定は止まる所だけで切り替え、選べば文ごと。共通コア・画面の変更（画面が変わらない確認・タグ）は Phase 7 で。台帳 XR-026〜029 |
| **7. ゴルーチンとチャネル** | 6 の設計で動かす。ヒートマップは流れごとの線（ほかの流れが動く間は薄く。多いときは上限とまとめ）。実行トレースはコードの列を流れのレーンにし、変数の列は動いている流れに合わせ、共有変数の列を左に固定、流れが変わる所に見出しの行。共有変数の強調（2 つ以上の流れが触った変数をトレース全体から決める）とデータ競合の候補（本物の `go run -race` と比べる）。リーク（`main` の終わりに止まったままのゴルーチン）とデッドロック（本物と同じ文面）。タイムラインのビューを流れのレーンにし、チャネルの送信から受信へ矢印。メモリのビューでチャネルを箱に描く（バッファのマス・待っているゴルーチンの列。スライスの 3 マスと同じ描き方） | 設計（ADR・画面）は人、埋める作業はループ | 本物の Go との比較テスト（順序に頼らない出力・`-race`）がすべて通る | **済み（2026-12-04）**。[ADR-009](adr/ADR-009-goroutines-channels.md)。土台と画面は人とのセッション、エンジンの P7-001〜008 はループの 9 回目の起動（17.51 ドル。0065 は人の項目の誤りで返った）。本物の GOMAXPROCS=1 の順・Delve の流れごとの比較・-race との比較。画面はコールスタック・メモリ・ヒートマップ・実行トレース・ライフタイム（タグ multilang-2026.12.04〜.3）。HAR-014・015。チャネルの矢印は残った課題。報告書は [phase7-report.md](phase7-report.md) |
| **8. イテレーター** | `range` で回す関数（Go 1.23。押し出す：ループの本体がイテレーターの中で `yield` として呼ばれる）・`iter.Pull`（引き出す：コルーチン）。見せ方の語彙を Python のジェネレーター（引き出す。今はジェネレーター式をその場で list にしている＝直す）・JS のジェネレーター／`async`（今は同期で解決）にそろえる（台帳） | 同上 | 同上 | **済み（2026-12-04）**。[ADR-010](adr/ADR-010-iterators.md)：`range` で回す関数は流れなしの入れ子の呼び出し（本体は本物の `main-range1`）、`iter.Pull` はジェネレーターの流れで呼んだ側のスタックの上につなげて描く。土台と画面（タグ multilang-2026.12.04.5）は人とのセッション、P8-001〜010 はループの 10 回目の起動（13.93 ドル、すべて 1 回目で済み）。LOOP-001。報告書は [phase8-report.md](phase8-report.md) |
| **9. 共通化（再帰の深さ・記録の時間・メモリ）** | 各言語に写したトランポリンの駆動役・書き込みの追跡を共通コアへ、画面の呼び出しツリーを深い再帰に強く（台帳 XR-030。XR-019・XR-021 を閉じる）。RsVisualizer より先 | 人とのセッション（共有の土台なので） | 各言語のトレースがまとめる前と後で同一性の形まで同じ、`check-siblings --all`、各言語の深さの上限をそろえて上げる | **共通コア・画面・Go は済み**（12-04。JSInterpreter の ADR-019。Go の深さの上限は 3,000 段に戻した）。Python・Java・C/C++ はそれぞれのセッションで移す（田中さんの判断。手順は [write-tracking-core-plan.md](write-tracking-core-plan.md) の 7 節） |
| **10. インタープリター単体の配布（go-interpreter）** | エンジンを画面とは別に Go のインタープリター単体（`go-interpreter.js` と CLI。タグ `go-interpreter-vX.Y.Z`）として配る。Py・Java・C/C++ に続く 4 つ目（計画は [library-plan.md](library-plan.md)、使い方は [library.md](library.md)） | 人とのセッション（ほかの 3 言語と同じ。API と値の JSON の形を決めるので） | ADR-012 の 3 つの例・`tests/library.test.js`（配布物とソースで全部の題材が同じ・内部が漏れない・Known Limitations の例が本当に扱えない・標準パッケージの数え上げが今のエンジンと同じ） | **0.1.0 を作った**（12-12。[ADR-012](adr/ADR-012-interpreter-library.md)）。panic の種類 `other` を runtime.Error に沿って分け直した（画面は変えない）。npm には出さず、Pages の `lib/` と GitHub の Release で配る |
| **11. 標準ライブラリの足し（container/heap・math/rand・container/list）** | 優先度つきキュー（`container/heap`。台帳 XR-049 の Go の分）と、種を決められる乱数（`math/rand`・`math/rand/v2`。台帳 XR-051）。本物の標準ライブラリを 1 行ずつ写し、利用者のメソッドを呼ぶ順・乱数の列を本物とそろえる | 人とのセッション（ADR を決めるので） | ADR-013・ADR-014 の例・本物と比べる題材（161〜166）・`tests/library-limits.json` | **実装した**（12-12。[ADR-013](adr/ADR-013-container-heap.md)・[ADR-014](adr/ADR-014-math-rand.md)）。go-interpreter 0.1.2 に入れる。`container/list`（両方向の連結リスト。台帳 XR-059）は 0.1.3 で実装した（12-12。[ADR-015](adr/ADR-015-container-list.md)。題材 167〜170）。`container/ring` は扱わない。v2 の `ChaCha8` は後回し |
| **12. ログと標準エラー出力（log）・開発に使っていない題材で見つけた誤り** | `log`・`fmt.Fprint*`・`os.Stdout`・`os.Stderr`・`io.Writer`（台帳 XR-075 の Go の分）。標準エラー出力は、コンソールに出した順に、エラーの行の見た目で出す。`log` の日付と時刻は仮の時計。台帳 XR-071 の 6 つ（`Printf` の引数番号・`time.Time{}` の表示・後で宣言する型の map のキー・`s[i](x)`・`m \|= 1 << i`・`"-0+"[d+1]`） | 人とのセッション（ADR を決めるので） | ADR-016 の例・本物と比べる題材（177〜191。標準エラー出力も比べる）・コンパイルエラー 302〜318 | **実装した**（12-29。[ADR-016](adr/ADR-016-log-and-stderr.md)）。go-interpreter 0.1.6 に入れる |

## 5. ハーネスの写し（段階 S）

ハーネスの正は CppVisualizer（Cpp-HAR-001〜030）。写したものと、あとで写すものの対応。印は [harness/README.md](harness/README.md) の先頭の「反映済み: Cpp-HAR-NNN」。

| 写したもの（段階 S） | 写す元（CppVisualizer） | Go 用に直したこと |
|---|---|---|
| `.claude/settings.json`（hooks 6 つ・push などの確認・台帳を読む場所） | 同じ名前 | なし |
| `.claude/hooks/` の 6 つ | 同じ名前 | 台帳の hook の名前（`REPO = "GoVisualizer"`）。コミットの hook は、まだない文書のテスト（`tests/manual.test.js`）を流さない。HAR の番号を `Cpp-HAR-NNN` に |
| `scripts/harness-stamp.mjs`・`scripts/coverage-check.mjs`・`scripts/lib/worktree-overlay.mjs` | 同じ名前 | `src/` がまだない（0 行の）ときの表示 |
| `scripts/mutation-check.mjs` | 同じ名前 | 壊し方は、ハーネス（hooks・CI・文書のテスト）の 26 通りだけ。エンジンの壊し方は Phase 0 から |
| `scripts/doctor.mjs` | 同じ名前 | `gcc`・`gdb` の代わりに `go`（1.27 以上）・`dlv`。6 つの hook |
| `tests/harness.test.js`・`tests/docs.test.js`・`tests/coverage-allowlist.json` | 同じ名前 | 画面の道具のテスト（Cpp-HAR-013〜015・017・023〜025）は道具と一緒に写す。6 つの hook の登録のテストを足した |
| `.github/workflows/ci.yml` | 同じ名前 | `actions/setup-go`・Delve。公開のジョブは Phase 4 の後 |
| `docs/handoff.md`・`docs/sources-of-truth.md`・`docs/harness/README.md`・CLAUDE.md | 同じ名前 | Go の内容で書いた |

| Phase 0 で写すもの（→ 済み。兄弟の画面の比較は Phase 1） | 写す元（CppVisualizer） |
|---|---|
| ビルドと配信・エンジンだけで動かす | `scripts/build.mjs`・`scripts/run.mjs` |
| 画面の回帰（Cpp-HAR-004・012・013・015・017・023〜025） | `scripts/capture-dom.mjs`・`scripts/lib/`（`dom-capture.mjs`・`dom-cache.mjs`・`page-ready.mjs`・`page-snapshot.mjs`・`serve-free.mjs`・`site-dom-compare.mjs`） |
| 兄弟の画面の比較（Phase 1 で写した。2026-12-02。2026-12-08 に Cpp-HAR-039 を写し直した） | `scripts/check-siblings.mjs`・`scripts/lib/siblings.mjs`・`sibling-select.mjs`・`scripts/siblings-accepted.json`。JS・Python・Java・C・C++・Go の 6 つを比べ、認めた違いの一覧に載った違いは通す（HAR-021） |
| 場面の撮影（Cpp-HAR-014） | `scripts/shot.mjs`・`scripts/capture-spike.mjs` |
| 演算子の優先順位の乱数比較・評価の順序・エラーの英語 | `tests/precedence.test.js`・`tests/eval-order.test.js`・`tests/messages-en.test.js` |
| ADR の例のテスト | `tests/adr-examples.test.js` |

## 6. 比べるために残すもの

[start-plan.md](start-plan.md) の 5 節と、agentic-coding-notes の `docs/agentic-coding/07-engineering-layers.md` の 4.1 節（Phase ごとの所要時間、人の介入の回数と種類、ループの回数・費用・時間・止まった理由、hook が止めた回数、本物との食い違いの件数、後で見つかった回帰の件数）。段階 S は、CppVisualizer のセッションで 2026-12-01 に行った。
