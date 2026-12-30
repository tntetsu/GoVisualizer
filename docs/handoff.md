# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-29。Phase 2〜8 は済み、Phase 5 まで公開。タグの上げの依頼は CLAUDE.md の決まりで進める）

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

1〜2. **Phase 4〜8 は済み**（Phase 5 まで公開。Phase 8 の設計・サンプル 44〜46・iter.Pull の土台は [phase8-report.md](phase8-report.md)）：経緯は [handoff-history.md](handoff-history.md) の 12-04 の節
3. **ループの 10 回目の起動・片付け・Phase 8 の報告書**（12-04。b7b7b4c まで push 済み）：[handoff-history.md](handoff-history.md) の 12-04 の節（共通化のセッションで移した）
4. **共通化（XR-030）：共通コア・画面・Go は済み、push 済み**（12-04）。細目は [handoff-history.md](handoff-history.md) の 12-08 の節（移した）。残り：Python・Java・C/C++ はそれぞれのセッションで（[write-tracking-core-plan.md](write-tracking-core-plan.md) の 7 節。台帳 XR-030）
5. **スライスの見せ方の残り（XR-020）：済み、push 済み**（12-04。[ADR-006](adr/ADR-006-slices-in-memory-view.md) の追記：長い配列を 10 個ずつ折り返す・一番内側でないフレームの帯を薄く。画面タグ multilang-2026.12.04.7）
6. **流れの見せ方の残り（XR-027）：済み、push 済み**（12-05。中身は [ADR-008](adr/ADR-008-execution-flows.md) の追記「4 の残り」。画面タグ multilang-2026.12.05、台帳 f76a0d7）
7. **流れの記録の共通化（XR-026）：共通コア・Go は済み、push 済み**（12-05、田中さん「XR-026 を進めてください」。[ADR-008](adr/ADR-008-execution-flows.md) の追記「流れの記録を共通コアへ」）。細目は [handoff-history.md](handoff-history.md) の 12-05 の節。残り：なし（PyVisualizer も移し、台帳 XR-026 は済み）
8. **JS の Lezer 化（XR-029）：段階 S は済み**（12-06、田中さん「XR-029 を進めてください」）。作業は JSInterpreter の `feature/js-lezer`（worktree `../JSInterpreter-lezer`、a7e29f9 まで push 済み・CI 成功。段階 S の決定は田中さんが了承）で、続きはそこの `docs/handoff.md`。台帳 70a74a4
9. **XR-034（わざと壊す確認を変わった通りだけに）・10. XR-036・XR-035 の写し：済み、push 済み**（12-07。細目は [handoff-history.md](handoff-history.md) の 12-07 の節）
11. **メモリのビューのゴルーチンごとのスタック（XR-039）：済み、すべて push 済み・CI 成功**（12-07。細目は [handoff-history.md](handoff-history.md) の 12-07 の節。中身は [ADR-008](adr/ADR-008-execution-flows.md) の追記）
12. **ループの指示の「落ちたものだけを流し直す」（XR-032）：済み**（12-08、田中さん「台帳 XR-032 を進めてください」）。[prompt.md](loops/prompt.md) の 4 を、直したら通っていた確認も流し直し、コミットの前に `harness-stamp.mjs check`・`mutation-check.mjs --status` が ok かを確かめる形に（JSInterpreter の LOOP-001 と同じ直し）。記録は [LOOP-002](loops/LOOP-002-stale-stamp-after-fix.md)。確かめは次のループの起動で
13. **12-08 の済み（すべて push 済み・CI 成功）**：エンジン・共通コアのタグの上げ（XR-037。その後の上げは 19）、[HAR-020](harness/HAR-020-uncommitted-sibling-har.md)〜[HAR-023](harness/HAR-023-tag-listing-misjudged.md)（Cpp-HAR-039〜041 の写し・写し戻し）、[LOOP-003](loops/LOOP-003-outside-script.md)（XR-041）。細目は [handoff-history.md](handoff-history.md) の 12-08 の節。残り：次に画面の作業ブランチにタグを付けるときに `check-siblings --all`（このリポジトリからはまだ流していない）
15. **RsVisualizer の段階 S0**（12-08）：済み。続きは `../RsVisualizer` の `docs/handoff.md`（細目は [handoff-history.md](handoff-history.md) の 12-27 に移した節）
16. **台帳の XR-044〜046（12-11）：3 件とも直した。push・公開済み**（XR-046 35faf1e・XR-045 8ca9fd0・XR-044 は [ADR-011](adr/ADR-011-stack-backing-store.md)。最後の公開 run 48722017098）。細目は [handoff-history.md](handoff-history.md) の 12-11 の節。17. **インタープリター単体（go-interpreter）**：0.1.0〜0.1.2 は Release・公開済み（12-12。細目は [handoff-history.md](handoff-history.md) の 12-12 の節・[library.md](library.md) の変更の記録）。container/list は台帳 XR-059 に登録済み（8c5a183、push 済み）
18. **XR-059（container/list）：済み、0.1.3 を Release・公開済み**（12-12。細目は [handoff-history.md](handoff-history.md) の 12-27 に移した節）。残り：後ろの文のない 3 つ組の for の最後の `e = nil` を、エンジンは記録し Delve は記録しない（ADR-015 の末尾）
19. **共通コア・JS のエンジンのタグを `multilang-core-2026.12.15`（81c7ef2）・`multilang-lezer-2026.12.15`（7621bec）に上げた**（12-15、JSInterpreter の feature/js-lezer のセッションの依頼。台帳 XR-060。CLAUDE.md の決まりで進めた）。古い共通コアと新しい共通コアで 511 本 × 日英の 1022 件の止まり方・出力・エラー・トレースがすべて同じ。`coverage:check` と `test:dom`（39 本・2769 件が同じ。新しいタグだけのきれいな作業ツリーで）は通った。先に CppVisualizer の HAR-042 を [HAR-024](harness/HAR-024-siblings-stale-worktrees.md) として写した（a10cc65。田中さん「写してから上げる」）。52156d2 まで push 済み・CI 成功（run 49484527681。依頼元が push した）。台帳 XR-037 の 1 行（145a119）も push 済み。画面の新しいタグ `multilang-2026.12.15`（JS の入力欄だけ）には上げていない（急がない。Go の画面は 39 本とも同じ）。負荷の重いときの `124_time_sleep_main_wait.go` の揺れは 12-27 に直した（[HAR-015](harness/HAR-015-anyorder-missed-by-loop.md) の追記）
20. **XR-064（`slices.Clone`）：済み。go-interpreter 0.1.4 を Release・公開済み**（12-27。細目は [handoff-history.md](handoff-history.md) の 12-27 の節）。21. **`tests/library.test.js` の遅さ・JS のエンジンのタグ `multilang-lezer-2026.12.27`：済み、push 済み・CI 成功**（12-27。1c66f01・bb81c9d、run 52122563037。細目は [handoff-history.md](handoff-history.md) の 12-27 の節）。CI のテストの手順は 8 分 5 秒・6 分 34 秒で、前（4 分半〜7 分半）より速くはなっていない（手元では速くなった）
22. **`slices` の 9 個・23. HAR-025（深い再帰の画面のテストを単独で流す）：済み、push 済み・CI 成功。go-interpreter 0.1.5 を Release・公開済み**（12-28。細目は [handoff-history.md](handoff-history.md) の 12-29 に移した節）。`slices` の残り 15 個（`Grow`・`Clip`・`Replace`・`Repeat`・`Chunk`・`IsSorted`・`SortStableFunc` など）はまだ。共有の画面の英語表示の残り（台帳 XR-067）は、田中さんが 2027-01-20 以降に直すと決めた（それまで触らない）
24. **台帳 XR-071 の 6 つと、XR-075 の Go の分（`log`）：実装した（73cf249）。push・Release・公開済み**（12-29、田中さんの依頼と「push して、Release を作って、公開してください」）。39200ab まで push・CI 成功（run 52517532335）、Release `go-interpreter-v0.1.6`（39200ab）、公開 run 52518772020（公開版で lib の 0.1.6・最新の写し・サイトのエンジン・マニュアルを確かめた）。0.1.5 との違いは 1138 件のうち 74 件（新しい題材 70 件と、題材 23 の `println` の小数・題材 120 の `time.Time` のフィールド）。
   XR-071：`fmt.Printf` の引数番号（`%[1]d`。fmt.js の `sprintf` を本物の doPrintf と同じ読み方に）・`time.Time{}` の表示（`String`・`IsZero`）・後で宣言する型の map のキー（検査を後回し）・`s[i](x)`（パーサーが添字の形 `asIndex` も付け、検査が選ぶ）・`m |= 1 << i`（型の決まっていないシフトは使われる所で型が決まる。check.js の `lazyOps`）・`"-0+"[d+1]`。
   XR-075：[ADR-016](adr/ADR-016-log-and-stderr.md)（このセッションが決めた。**田中さんに見てほしい決定**：扱う範囲・標準エラー出力はコンソールに赤い行で出した順・日付と時刻は仮の時計 2009-11-10 23:00:00 UTC から・組み込みの `println` もコンソールに出す）。`log`・`fmt.Fprint*`・`os.Stdout`・`os.Stderr`・`io.Writer`。共有の画面・共通コアは変えていない。
   一緒に直した前からの誤り：組み込みの `println`・`panic` の小数（Go 1.27 は `2.5`）・動詞が合わないときの値の書き方（`%!f(int=00004)`）・総称型への変換 `Box[int](x)` の内部の誤り・map のキーが別名のときの文面。突き合わせ（oracle.test.js）は標準エラー出力も比べる。題材 177〜193・compile-errors 302〜319・わざと壊す確認（mutation）15 個。
   確認：`coverage:check`・`test:dom`（39 本・2769 件が同じ）・`mutation:check`（85 通り）・`test:alone` は通った。残り：小数の `%x`（16 進の小数）・`log.Output`・自分で書いた `io.Writer`・`time.Now` はまだ。台帳は XR-071 を done、XR-075 は Go の行にチェック（agentic-coding-notes の c76743c と、Release・公開の追記 4557a07。どちらも push 済み。4557a07 の push では、田中さんの許可で RsVisualizer のセッションの 6242509（XR-072 を済みに）も一緒に出した。CppVisualizer の行がまだなので XR-075 は open のまま）
25. **JS のエンジンのタグを `multilang-lezer-2026.12.29`（d7512db）に上げた。bed2b94 は push 済み・CI 成功（run 52548192105。依頼元が田中さんの許可で push した）。台帳 XR-037 の 1 行（agentic-coding-notes 77ef04d）も push 済み**（12-29、JSInterpreter の feature/js-lezer のセッションの依頼。台帳 XR-073・XR-037。CLAUDE.md の決まりで進めた）。変えたのは ci.yml と CLAUDE.md の一覧だけ（共通コア・画面のタグは今のまま）。JS のエンジンは Go のサイトに入らない：新旧のタグのきれいな写しでビルドした 96 個のファイルがすべて同じ。`coverage:check`・`test:dom`（39 本・2769 件が同じ）・`mutation:check`（CI の 4 通り）は通った。依頼に書かれた JS の変化（本文が { } のアロー関数の後の改行・同じ行の `x => { }(1)` の構文エラー・`**` などの文面）は、新旧のエンジンと本物の node で確かめた。続けて CppVisualizer の HAR-044（`coverage:check` の「理由のない行」を「ぶれ」で済ませない）を [harness/README.md](harness/README.md) の表に写し、読んだ印を上げた（12-30、田中さん「HAR-044 を写してコミットしてください」。文書だけ。6967657）
26. **台帳 XR-077（画面のテストの一時的な JSON `web/samples/_ui-*.json` が残る）：直した（cdfcda3）。6967657（HAR-044 の写し）と一緒に push 済み・CI 成功（run 52650956524）**（12-30、PyVisualizer のセッションの依頼。田中さんの指示で送ったもの）。scripts/lib/go-page.mjs が `close()` とプロセスの終わりに消し、scripts/build.mjs が動いていないプロセスの分を消す。テストは tests/ui-deep-recursion.test.js の 2 つ目（直す前は失敗した）、わざと壊す確認（mutation）3 通り。`coverage:check`・`test:dom`（39 本・2769 件が同じ）・`mutation:check`・`test:alone` は通った。手元の 3604 個は 11 個を残して消えた（11 個は、ファイル名の番号と同じ番号のスレッドが VSCode の中で動いているため。それが終われば次のビルドで消える）。台帳 XR-077 の GoVisualizer の行（agentic-coding-notes 3d36d1f）も push 済み。ほかの言語の行がまだなので status は open のまま。サイトの公開はしていない（画面は変わらない）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
