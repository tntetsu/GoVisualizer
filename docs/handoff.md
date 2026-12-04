# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-04。Phase 2〜6 は済み、Phase 5 まで公開。Phase 7 のエンジンは済み（ループ 9 回目）。次は Phase 7 の画面）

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
4. **Phase 7 のエンジンは済み**（12-04）：土台（スケジューラー・go 文・流れの記録・コールスタックの流れ・「この流れだけ進む」）は人とのセッション（b80df30〜8ef99a9。画面のタグ multilang-2026.12.04）。
   P7-001〜008 はループの 9 回目の起動（0063〜0070。0065 は私の項目の誤りで人に返った：ループの変えられない mutation-check.mjs を求めた）。CI は 8ef99a9 で HAR-014（同期のない順は本物でも変わる → `_anyorder`）。
   各回の中身と残したことは [handoff-history.md](handoff-history.md) の 12-04 の節。ループの残した「人が直す」2 つ（progress.md の説明・ADR-004 の 35 行）と CLAUDE.md を直した。開発計画書に Phase 7 の状態と「9. 共通化（XR-030）」の行。
   **コミット・push はまだ**（ループのコミット 11 個とこの片付け）。capture-spike は 34 本 × 全タブ（816 枚）でブラウザのエラー 0 件
5. **Phase 7 の画面を作っている**（12-04、田中さん「push して、Phase 7 の画面の作業を進めて」。abf310e まで push 済み・CI 成功）
   - コールスタックの競合の候補の印（⚠ と説明）・リークの印、メモリのビューのチャネルの箱（heapCells。バッファのマスと待っているゴルーチン）。
     チャネルの書き方に closed・recv・send を書き添えた（実行トレースの「変わった」に理由が読める）。check-siblings --all・3 つの確認は通った
   - push 済み（田中さん「push して、画面の作業の残りを進めて」）：画面 9feb4f0・タグ multilang-2026.12.04.2、GoVisualizer 70c37e1（CI の参照を更新）
   - 次の分（コミットはまだ）：ヒートマップの流れごとの線（同じ流れの中だけをつなぐ・色・動いていない流れは薄く）、実行トレースのレーン（見出しの行・同じ流れの前の行と比べる・競合の候補の列を左に ⚠）、
     go.js の traceRowTypes に GoStatement、ui-flows.test.js（8 件）。
   - 70c37e1 の CI が 116（ループの例。同期で決まらない順）で落ちた → [HAR-015](harness/HAR-015-anyorder-missed-by-loop.md)：go-oracle.js が本物を同時に 16 個動かして揺れを調べ、_anyorder がなければ落とす。116 を _anyorder に。
     前のセッションが途中で終わったので、check-siblings --all と 3 つの確認を流し直している（コミットはまだ。HAR-015 の文書も含む）。
     確認は通った（check-siblings --all 同じ・coverage・mutation 84 通り・test:dom はゴルーチンの 3 本だけ意図した違い）。画面 481067e と GoVisualizer をコミットした。
     タグ multilang-2026.12.04.3・push は田中さんの許可を待つ
   - 残り：タイムライン（ライフタイム）・マニュアルのゴルーチンの場面・Phase 7 の報告書
6. その後：Phase 8（イテレーター）→ 共通化（XR-030。田中さん 12-04「Go の完成の後、Rust の前」）→ RsVisualizer

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
