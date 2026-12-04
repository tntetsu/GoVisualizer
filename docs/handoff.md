# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-04。Phase 2〜7 は済み、Phase 5 まで公開。Phase 8（イテレーター）は ADR-010 を採用、P8 の項目を書いた。その後に共通化（XR-030））

### 今の状態

- 8 回目の起動（P5-001〜006）の各回の中身と残したことは [handoff-history.md](handoff-history.md) の 12-03 の節と各回のコミット
- 6 回目の起動のやり直し（0033〜0048）の中身・前の引継ぎは [handoff-history.md](handoff-history.md)。段階 S・Phase 0・1・段階 L・Phase 2〜3 は済み（開発計画の表）。ADR-001〜006
- 田中さんの許可（12-02「許可します」）：JSVisualizer の作業ブランチ（`../JSVisualizer-multilang`）の変更と、台帳への登録
- 深さの上限は 1,000 段（田中さんが選んだ）。3,000 段に戻すのは XR-021（作業ブランチの呼び出しツリー）が直ってから
- **ループの起動**（記録は `docs/loops/runs/`、各回の中身・残したことは各回のコミットと [handoff-history.md](handoff-history.md)）
  | 起動 | 回 | 項目 | 1 回の時間 | 費用 | 止まり方 |
  |---|---|---|---|---|---|
  | 1 回目（12-02 16:32〜17:23） | 0001〜0003 | P2-001〜003 | 16〜18 分 | 計 3.26 ドル | 回数の上限 |
  | 2 回目（17:59〜19:41） | 0004〜0007 | P2-004〜007 | 18〜38 分（見張りの待ちを含む。HAR-009） | 計 7.47 ドル | 人に返した（hook が同じ理由で 2 回。指示を直した） |
  | 3 回目（20:07〜21:10） | 0008〜0011 | P2-008〜011 | 12〜18 分 | 計 7.28 ドル | 田中さんの依頼で人のセッションが止めた |
  | 4 回目（21:13〜22:51） | 0012〜0021 | P2-012〜021 | 9〜11 分 | 計 10.15 ドル | 回数の上限。hook の誤判定 1 回（HAR-010） |
  | 5 回目（12-03 09:44〜12:02） | 0022〜0031 | P2-022〜031 | 8〜23 分 | 計 18.38 ドル | 回数の上限。inbox なし |
  | 6 回目（12:32・12:42〜13:47） | 0032〜0048 | P4-001〜016 | 2〜7 分 | 計 13.54 ドル | 0032 で人に返した（HAR-011）。直してやり直し、回数の上限（16 回） |
  - 5 回目は、3 つの確認を同時に流す形（prompt.md の 4）を全回が使った。hook が止めたのは 0025・0027 の 1 回ずつで、どちらもコミットの前の文書のテスト（引継ぎの長さ・リンクの先）。
    prompt.md の 5 に「コミットの前に `node --test tests/docs.test.js`」を足した（12-03、田中さん「進めてください」）
  - 5 回目に起きたこと（handoff-history.md の 12-03 の節）：0026 で、3 つを同時に流した負荷で、わざと壊す確認の「壊す前の確認」の tests/loop.test.js が落ちた（mutation だけを流し直して通った）。
    0027 で、回のセッションが自分の書いた文を確認の終わりの知らせと取り違え、まだ動いている確認のログを読みに行った（前景で待ち直した）。どちらも済みにはなった
  - 5 回目の回が残したこと（進捗ファイルにはまだない）：ソースの途中の BOM／`strings.Reader`・`NewReader`／`(variable of interface type any)` の文面／
    `fmt.Scan` の int の `0x`・8 進・`_`・float の読み方・範囲の外／`ReadLine` など bufio の残り／recover して同じ値で再び panic したときの `[recovered, repanicked]`／
    `errors.As` の `As(any) bool`／fmt の `String()`・`Error()` と型アサーションが埋め込んだフィールドのメソッドを探さない
- **計画を直した**（12-03、田中さん。開発計画書の 1 節・4 節、start-plan.md、CLAUDE.md）：
  - Phase 2〜4 を 1 行にまとめた計画で、アプリの項目が進捗ファイルになかった。「2〜3 エンジン・言語プロファイル（済み）」と「4. アプリ → 公開」に分けた
  - 4 の後は、5 ジェネリクス・6 実行の流れの設計（言語をまたぐ ADR）・7 ゴルーチンとチャネル・8 イテレーター。見せ方の方針は開発計画書の表
  - Phase 4 のサンプル：JS の 21 本に対応する 20 本（Java・C と同じ番号。04・06・07・09・11・18・12 クロージャ（38 を移す）・20〜23 学習課題・継承は構造体の埋め込み）＋Go 向け 9 本（30〜37・入力）
  - 分け方：道具（マニュアルの撮影 `capture-manual-screenshots.mjs`・形のテスト `tests/manual.test.js`・公開のジョブ・マニュアルの骨組み・README）は人とのセッションで Cpp から写す。中身（サンプル 1 本ずつ・マニュアルの Go 向けの節）はループ
- **Phase 4 の道具を写した**（12-03、田中さん「案のとおりで進めてください」）：
  - `scripts/capture-manual-screenshots.mjs`（Cpp から。場面は 37_pointers 4・30_slices 6・19_linked_list 34 の人のステップ、panic の例は ?code= で）。撮った画像 20 枚 × 2 言語（ブラウザのエラー 0 件）
  - `manual/manual.html`・`manual.en.html`（Cpp の C 版から。Go 向けの節は `class="todo"` の 6 段落で、P4-011〜016 がループの書く所）。深さの上限・ステップ数の上限の文面はエンジン・画面で確かめた
  - `tests/manual.test.js`（Cpp から。`class="todo"` の数が日本語版・英語版で同じ、を足した）。ループの hook（loop-guard.py）がこのテストの変更を止める
  - `.github/workflows/ci.yml` に公開のジョブ（workflow_dispatch のときだけ。pages・id-token の権限）。README（日本語・英語）を書き直した
  - 進捗ファイル：Phase 4 の節に P4-001〜016（サンプル 10・マニュアル 6）、その後ろに「Phase 2〜3 の残り」P2-032〜039（5 回目の残り 8 つ。Phase 4 の後に取る）
- **人の介入の記録**（12-03、田中さん。RsVisualizer の実験の材料。07 章 4.4 節）：Phase 4〜8 で人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す
- **ハーネスの直し**：HAR-006〜010（すべて push 済み）。HAR-009 は台帳 XR-022、HAR-010 は XR-023 で、正の CppVisualizer に戻して Java・Py に写す
- 3 つの確認を同時に流す（HAR-009 の追記）：順に 507 秒、同時に約 375 秒
- agentic-coding-notes：07 章 2.5 節（1〜4 回目の起動・HAR-009・010・同時に流した測定）、4.4 節（RsVisualizer でループの範囲を設計まで広げる構想）、XR-022 の追記・XR-023
- ループの実行中は、人のセッションはこのリポジトリのファイルに触らない（引継ぎも書かない。[loops/README.md](loops/README.md) の 6 節）

### 次にやること

1. **Phase 4・5 は済み・公開した**（12-03）：報告書 [phase4-report.md](phase4-report.md)・[phase5-report.md](phase5-report.md)。https://tntetsu.github.io/GoVisualizer/ （公開は手動の実行。最後は run 47117526435）。
   7 回目（P2-032〜039）・8 回目（P5-001〜006）の起動の各回の中身は [handoff-history.md](handoff-history.md)。公開の前に CI が Delve のごみで落ち、直した（[HAR-013](harness/HAR-013-delve-reads-multiline-declaration.md)）。4ddb424 まで push 済み
2. **Phase 6 は済み**（12-04、田中さん「Phase 6 の ADR を進めて」、4 つの論点を案のとおりに）：[ADR-008](adr/ADR-008-execution-flows.md)、報告書 [phase6-report.md](phase6-report.md)、台帳 XR-026〜029。4f26572・agentic-coding-notes 9ce5d1d まで push 済み
5. **Phase 7 は済み**（12-04、田中さん「push して、画面の作業の残りを進めて」）：報告書 [phase7-report.md](phase7-report.md)。画面はコールスタック・メモリ・ヒートマップ・実行トレース・ライフタイム。
   push 済み：画面 481067e・タグ multilang-2026.12.04.3、GoVisualizer 5825033（CI 成功）。その後の分：画面 0bbe168（ライフタイムのレーン）、GoVisualizer e4f3dba・
   a49e73f（マニュアルのゴルーチンの場面・画像 3 枚 × 2 言語・撮影の場面・報告書・計画書・CLAUDE.md）・8872e34（撮り直しで変わった英語版の画像 2 枚）。
   田中さん「push」で、画面 0bbe168・タグ multilang-2026.12.04.4 と GoVisualizer 5adfeaa を push した（CI の参照を更新。5adfeaa の CI run 47260863360 は成功）
   - 残った課題：チャネルの送信→受信の矢印（エンジンが組を記録していない）、競合のない共有変数の印
6. **ADR-010（Phase 8 イテレーター）を採用した**（12-04、田中さん「Phase8を進めてください」、3 つの論点を案のとおりに）：[ADR-010](adr/ADR-010-iterators.md)。
   本物（Go 1.27・Delve）で、本体のフレーム `main.main-range1`・`break`/`return`/`defer` の動き・3 つの panic の文面・`iter.Pull` が別のゴルーチン（`[coroutine]`）で動くことを確かめた。
   決めたこと：本体のフレームの名前は本物の `main-range1`、`iter.Pull` は Phase 8 で全部作る、標準は入門で使うもの（`iter`・`slices`・`maps`）。印は ADR-010 に上げた。台帳 XR-027 に追記（agentic-coding-notes。未コミット）。
   進捗ファイルに P8-001〜008（`range` で回す関数・`iter.Seq`・標準・Delve・サンプル 47）。**コミット・push・ループの起動はまだ**
7. **競合・デッドロック・リークのサンプルを足した**（12-04、田中さんの依頼）：`44_data_race_counter`（`-race` と同じ組）・`45_deadlock`・`46_goroutine_leak`（37 本に。マニュアルの数と表・Phase 7 の報告書に追記）。
   `tests/race.test.js` の対象にサンプルも加えた。npm test 724 件・わざと壊す確認（mutation）84 通り・3 本 × 全タブのブラウザのエラー 0 件。**コミット・push はまだ**
   - 残した課題：`sum += <-results`（受け取りで待つ式の中の代入）の 1 行で、Delve の列と順が食い違った（本物は `k=1` の後に `sum=1`）。サンプルは 2 行に分けて避けた。エンジンと Delve の観察のどちらの問題かは未調査（ループの項目にする候補）
9. **iter.Pull の土台を作った**（同じ指示）：ADR-010 の 2 の追記のとおり。
   - エンジン：trampoline.js（`Handoff`・`Scheduler.coro`）、write-tracking.js（`switchFlow` の `next`/`yield` でスタックをつなげる・`joinedTo`/`base`）、interpreter.js（関数の値の `native`・`iterPull`）、
     packages.js・check.js（`iter.Pull`/`Pull2` と、型 `Seq`/`Seq2` から V を読む）。例 `tests/cases/135〜138`・`tests/compile-errors/254・255`。npm test 731 件が通った（compile-errors を足す前）
   - 画面（`../JSVisualizer-multilang`）：state-view のつなぎ目の線・呼んだ側のカードを描かない、i18n の `flow-join`、style.css。3 例 × 全タブ × 2 時点でブラウザのエラー 0 件
   - 進捗ファイルに P8-009（Pull の残り）・P8-010（サンプル 48・マニュアル）。済み：`check-siblings --all`（5 言語すべて同じ）→ 画面 ab16195・タグ multilang-2026.12.04.5→ CI の参照を .5 に → coverage・test:dom・わざと壊す確認（mutation）→ コミット。まだのもの：メモリのビューの一時停止中のジェネレーターの箱、組み込みの関数の中から呼んだ関数での `next()`
10. **push して、ループを起動した**（12-04、田中さん「push して、ループを起動してください」）：画面 ab16195・タグ multilang-2026.12.04.5、GoVisualizer f6f067b（前のセッションの 7d1af13・a68cdf7 を含む）、agentic-coding-notes 27c1634。
   ループの 10 回目の起動（`--items 10 --hours 4`。P8-001〜010）。**実行中は、人のセッションはこのリポジトリのファイルに触らない**。終わったら記録（`docs/loops/runs/`）と inbox を読み、push（許可）。その後に共通化（XR-030）→ RsVisualizer
   - P8-001 済み（ループ）：check.js の `rangeFuncYield`（`rangeKind = 'func'`・本物の 7 つの文面）、例 `compile-errors/256〜265`
   - P8-002 済み（ループ）：interpreter.js の `rangeFunc`（yield は `native` の関数の値。本体は新しいフレーム `main-range1` で、`env.fn` は囲む関数。break は false、return・外へのシグナルは false を返してイテレーターの後に続ける）。名前は `nameClosures`（本物で確かめた：`main-range1-range1`・`main-range1.func1`・`main-range1-range1.1`・`(*T).M-range1`）。parse.js で変数なしの `for range X` を通した（`bareRange`）。例 `tests/cases/139・140_*_nostate`（Delve の比較は P8-007 で `frameName` を直して `_nostate` を外す）。誤った使い方の panic（P8-004）は未検査。P8-003 済み（ループ）：エンジンは直さずに本物と一致した。例 `tests/cases/141_range_func_exit.go`（値つき・名前つきの return、外へのラベルつき break・continue、本体の defer、入れ子の return）・`tests/cases/142_range_func_panic_nostate.go`（panic がイテレーターの defer を通る・recover・終了コード 2）。P8-004 済み（ループ）：`rangeFunc` に本物と同じ状態（ready・done・panic・exit）を持たせ、誤った使い方を runtime error の panic にした（3 つ＋本物にある 4 つ目 `continued iteration after loop body panic`。recover の値も本物どおり）。例 `tests/cases/143〜146_*_nostate`。P8-005 済み（ループ）：`iter.Seq[V]`・`Seq2[K, V]` を packages.js の `genericType` と check.js の `pkgGenericType`（型引数ごとに 1 つの名前つきの型 `iter.Seq[int]`。%T も本物どおり）で作った。parse.js は `iter.Seq[int]` の型と変換 `iter.Seq[int](f)` を読む（`slices.Max[[]int]` の「まだ」は検査が言う）。例 `tests/cases/147・148_*_nostate`・`tests/compile-errors/266〜271`。P8-006 済み（ループ）：`slices` の All・Values・Backward・Collect・Sorted・AppendSeq、`maps` の Keys・Values・All・Collect・Insert は interpreter.js の `iterStd`（返すものは組み込みのジェネレーターの関数の値 `slices.All[...].func1`、受け取るものは組み込みの yield を渡して seq を呼ぶ）、maps の Clone・Copy・DeleteFunc・Equal は builtins.js。検査は packages.js の新しい形 `'M'`（map の K・V）と check.js の `pkgTypeInst`（結果の型 `iter.Seq2[int,E]`）。例 `tests/cases/149・150_*_nostate`・`tests/compile-errors/272・273`（npm test 764 件・coverage・test:dom・わざと壊す確認（mutation）が通った）。P8-007 済み（ループ）：`tests/tools/dlv-states.js` の `sourceInfo` が range で回す関数の本体（`bodyName`。for の行で入る）と総称関数の写しの中の本体（`Filter.func1-range1`）を関数の表に入れ、本体のフレームは取り込んだ変数を読まない。標準パッケージの本体（`slices.AppendSeq[…]-range1`）を通ってきた同じ行の停止は記録する（Delve は次の繰り返しを行を止めずに進める）。例 139・140・141・147・148・149 の `_nostate` を外し、Delve と同じ列（142〜146 は終了コードが 0 でないので比べない、150 は map の順）（npm test 771 件・coverage・わざと壊す確認（mutation）84 通りが通った。push はまだ）。P8-008 済み（ループ）：サンプル `samples/go/47_iterators.go`（自作の `Count`・`Evens` のつなぎ・`break` の後始末の defer・`slices.All`・`slices.Collect`・`slices.Sorted(maps.Keys(m))`。エンジンは直さずに本物と同じ出力。samples.json に登録、38 本に）。マニュアル（日本語・英語）の「使える Go の範囲」の for に関数、標準パッケージに slices の残り・maps・iter を足し、「まだ使えないもの」を `iter.Pull` に。README も同じ。coverage が P8-006 の検査の 4 行（maps の関数に map でない値・nil を渡す）の抜けで落ちていた（HEAD でも）ので、文面を本物に合わせて（`Map (type int) does not satisfy ~map[K]V`・`cannot infer Map (declared at $GOROOT/src/maps/iter.go:25:11)`。packages.js の maps の `at`）例 `tests/compile-errors/274〜277` を足した（npm test 777 件）。この回も 0027 と同じく、待つ間に自分の書いた `<task-notification>` の形の文を本物の知らせと取り違えた（2 回。ps で確かめて前景で待ち直した。prompt.md に「待つ間に知らせの形の文を書かない」を足すか、人が判断）。P8-009 済み（ループ）：例 `tests/cases/151〜155`（yield を外に持ち出して next の前に呼ぶ panic・Pull の入れ子と `iter.Seq[int]` の値・`runtime.NumGoroutine`・コルーチンが止まったままのデッドロック 2 通り）。interpreter.js：native の関数に呼び出しのノードを渡し、panic の位置を yield を呼んだ所に。本物は Pull の時点でコルーチンを作る（NumGoroutine が 2）ので、まだ動き始めていない Pull を `rt.pullsNotStarted` で数える（エンジンは最初の手渡しで作るまま。画面の流れは変えない）。デッドロックの一覧のコルーチンは `fname`（seq の関数 `main.Count`・`main.main.func1`。本物のスタックの利用者のフレーム）。一覧の形は tests/engine.test.js で確かめる（出力の比較は 1 行目だけ）。152・153 は Delve の流れごとの列と同じ。残したこと：ゴルーチンの番号は本物（コルーチンは 7）とエンジン（2）で違う（今までのゴルーチンと同じ扱い）。P8-010 済み（ループ）：サンプル `samples/go/48_iter_pull.go`（`Merge` が `iter.Pull` を 2 つ作り `defer stop()`、`next` で小さい方から交互に取り出す・終わらない `Count(10)` から 3 つ取って `stop()`、その後の `next` はゼロ値と false。エンジンは直さずに本物と同じ出力。samples.json に登録、39 本に）。マニュアル（日本語・英語）に「イテレーターの見方」の節（`main-range1` のフレーム・`break` の後始末・Pull のつなぎ目の線・`stop()`。**画像はまだ**：人が shot の場面を足して撮る）。使える範囲の表の iter に Pull・Pull2、「まだ使えないもの」から `iter.Pull` を外した。README も同じ。これで P8 の項目はすべて済み（npm test 788 件・coverage・test:dom（38 本は変わらず、48 は新しい）・わざと壊す確認（mutation）84 通りが通った。push はまだ。coverage が古い登録 1 件（check.js の `break;`）を知らせた：人が見て外す）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
