# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-04。Phase 2〜6 は済み。Phase 5 まで GitHub Pages に公開した。ADR-009（ゴルーチンとチャネル）を採用。次は Phase 7 の土台）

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
3. **ADR-009（Phase 7）を採用した**（12-04、田中さん「push して、Phase 7 の ADR を進めて」、4 つの論点を案のとおりに）：[ADR-009](adr/ADR-009-goroutines-channels.md)。本物を `GOMAXPROCS=1` で動かすと順が毎回同じ（runnext・直接渡し）なのを確かめ、
   その規則をまねて出力の順まで比べる。範囲は入門書（go・チャネル・select・WaitGroup・Mutex・仮の時計の time）、競合の候補に印（-race と比べる）、「この流れだけ進む」は試作して決める。**コミット・push はまだ**
4. **Phase 7 の土台を作っている**（12-04、田中さん「push して、Phase 7 の土台作りを進めて」。f40f055 まで push 済み）
   - エンジンの土台はコミット済み（b80df30。push はまだ）：Scheduler（本物の GOMAXPROCS=1。main after 56 まで同じ）・go 文・Gosched・流れの記録 flow・flows・デッドロックの文面。チャネルはループに回した（ADR-009 の 6 の追記）
   - 画面（JSVisualizer の作業ブランチ。コミット済み、タグ・push はまだ）：30f353c コールスタックの流れ、f8d82bf「この流れだけ進む」の試作（選んだ流れのイベントだけに止まり、
     その流れが先にもう動かなければふつうに進む）。check-siblings --all がすべて同じ（印あり）
   - GoVisualizer：src/lang/go.js の flowLabel、tests/ui-flows.test.js（画面のテスト 3 件）、README の表。3 つの確認は通った（コミットした。push はまだ）
   - タグと push は済み（12-04、田中さん「全部進める」）：JSVisualizer の作業ブランチ f8d82bf・タグ multilang-2026.12.04。CI の VISUALIZER_REF・CLAUDE.md を更新。
     「この流れだけ進む」は残す（田中さん。ADR-009 の 4 に書いた）
   - 進捗ファイルに P7-001〜008 を足した（チャネルの型 → 送受信 → close・range → sync → select・仮の時計 → Delve と流れごとに → 競合の候補 → サンプル・マニュアル）。GoVisualizer は cf9f206 まで push 済み（HAR-014 の直しを含む。CI run 47217363909 は成功）。
5. **9 回目の起動**（12-04 07:31〜08:22、田中さん「8 項目・5 時間で起動」）：0063 P7-001・0064 P7-002 は済み。0065 P7-003 で人に返した（私の項目の誤り：ループの変えられない mutation-check.mjs の変更を求めた）。
   ループの案のとおり壊し方を足し（見つけるのは単体のテスト）、108 を _anyorder にして、ループの作業と合わせて 3 つの確認を流している。7323777 でコミットし push 済み。
   **起動し直し**（12-04、田中さん「push して、残りの 5 項目・4 時間で」）：`node scripts/loop.mjs --items 5 --hours 4`（P7-004〜008）。終わったら結果・inbox・費用を報告し、push の許可を取る。各回の中身（P7-001〜003）は [handoff-history.md](handoff-history.md) の 12-04 の節と各回のコミット
   - P7-004 は済み（cfc0488。sync.WaitGroup・Mutex）。残したこと：Mutex の飢餓モード・`f := wg.Done` のメソッドの値・Delve の比較で本物のフィールドの入れ子（noCopy・atomic.Uint64）にそろえる
   - P7-005 は済み（ループの回。3 つの確認は通り、コミットした。push はまだ）：`select`（parse.js の SelectCase：送信 send・受信 recvExpr と値を置く文 comm。interpreter.js の selectStmt：
     進める case が 2 つ以上なら決まった種の乱数 selectRand、どれもなければ全部の列に並ぶ。dequeue が select のほかの列の分を外す）、仮の時計（trampoline.js の addTimer・#advance。全員が止まったら進める）、
     packages.js の time。例は tests/cases/117〜124。残したこと：`time.Tick`・time.Time の表示・Go 1.23 からの time.After の cap が 0（今は 1）・Mutex の飢餓モード
   - P7-006 は済み（ループの回。npm test・coverage:check・わざと壊す確認は通り、コミットした。push はまだ）：Delve でゴルーチンを追えた。dlv-states.js・state-changes.js が流れごとに列を分け（joinFlows：main の後に g2| から）、本物は GOMAXPROCS=1・`-tags=faketime`（止めている間に時計が進まず sysmon が席を取り上げない）。
     go 文の例ではチャネルの数・sync の状態を伏せる（maskShared）。95〜124 の `_nostate` を外した（30 の map だけ残る）。progress.md 92 行の「_nostate を付ける（P7-006 まで）」と ADR-004 の 34 行は人が直す
   - P7-007 は済み（ループの回。3 つの確認は通り、コミットした。push はまだ）：src/engine/race.js（ベクトル時計。go 文・チャネル・close・Mutex・WaitGroup。変数・フィールド・要素・`*p` の場所ごとに最初の 1 組）をイベントの `races`（{ name, write, line, loc, flow, prev }）に記録。tests/tools/race-report.js が本物の -race を読み、tests/race.test.js が 125〜134 の `_race_`・`_norace_` を「行の組の集まり」で比べる。**-race は本物のスケジューラーが順をばらつかせる**（randomizeScheduler）ので、比べる例はどの順でも同じ報告のものだけ（105 は本物の -race でだけ送り手が動き食い違う）。残したこと：append の要素の写し・map・select の送信のチャネルの読み込み・バッファのあるチャネルは多めに同期（見落としはあり得る）・画面の印（人とのセッション）
   - P7-008 は済み（ループの回。npm test・coverage:check・test:dom は通り、コミットした。push はまだ）：サンプル 41_goroutines（go・WaitGroup・Mutex）・42_channels（生産者と消費者・バッファ・close と range）・43_select（quit・default・time.After の時間切れ）を足し（34 本。本物の GOMAXPROCS=1 と同じ出力・Delve の状態も一致）、マニュアル（使える範囲に「ゴルーチンとチャネル」の行・sync・time・runtime、本物と違うところに順と仮の時計、困ったときをデッドロックに）・README を直した。**Phase 7 の項目はすべて済み**。残したこと：マニュアルの撮影にゴルーチンの場面はまだない（人とのセッション）・Phase 7 の報告書

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
