# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-07。Phase 2〜8 は済み、Phase 5 まで公開。XR-039 はコミット済み・push はまだ）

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

1. **Phase 4〜7 は済み**（Phase 5 まで公開）：経緯は [handoff-history.md](handoff-history.md) の 12-04 の節（Phase 8 のセッションで移した）
2. **Phase 8 の設計・サンプル 44〜46・iter.Pull の土台**（12-04）：中身は [phase8-report.md](phase8-report.md)、経緯は [handoff-history.md](handoff-history.md) の 12-04 の節
3. **ループの 10 回目の起動・片付け・Phase 8 の報告書**（12-04。b7b7b4c まで push 済み）：[handoff-history.md](handoff-history.md) の 12-04 の節（共通化のセッションで移した）
4. **共通化（XR-030）：共通コア・画面・Go は済み、push 済み**（12-04、田中さん「push して、共通化（XR-030）を進めてください」。論点 4 つはすべて推奨の案）
   - 共通コア（`../JSInterpreter-core`、eba4244・タグ multilang-core-2026.12.04）：ADR-019、コアの trampoline.js（`drive`・`Trampoline`・`CONTINUE`/`PAUSE`）・write-tracking.js（`TrackingRecorder`・`TrackedMap`・`noteHeapWrite`・`invalidate`・`createSeen`/`afterSnapshot`）、core.test.js に 10 件
   - 画面（`../JSVisualizer-multilang`、159af26・タグ multilang-2026.12.04.6）：画面の tree-walk.js（明示的なスタック）で trace-builder の `#computeCost`・絞り込み、呼び出しツリー・再帰ツリーの配置を直した（XR-021）。
     式評価のビューが見えている節ごとに `scrollIntoView` して 3,000 段で 10 秒 → 一番内側の節だけに（1 秒）。`check-siblings --all` はすべて同じ
   - Go：`write-tracking.js` を消して `flows.js`（`GoRecorder`）、`trampoline.js` は合図とスケジューラーだけ。トレースが 194 本で移す前と同一性の形まで同じ。深さの上限を 3,000 段に戻した（マニュアル・テスト）。
     わざと壊す確認（mutation）の 2 通りを共通コアのテストへ移し、「上限を 3000 段にする」を「上限をなくす」に替えた（83 通り）。CI の参照を新しいタグに
   - 確認：Go の npm test・coverage・test:dom（39 本・2769 件が同じ）・わざと壊す確認（mutation）83 通り、共通コア 309 件、画面 234 件。コミット：Go 67f891e、台帳 87aac8d（XR-019・XR-021 を閉じた）。
     push 済み（12-04、田中さん「push してください」。タグが先）：共通コア eba4244＋タグ、画面 159af26＋タグ、Go 67f891e（CI は新しいタグを参照するので、タグの push が先）、台帳 87aac8d
   - 残り：Python・Java・C/C++ はそれぞれのセッションで移す（手順は [write-tracking-core-plan.md](write-tracking-core-plan.md) の 7 節。台帳 XR-030 に書いた）。その後に RsVisualizer
5. **スライスの見せ方の残り（XR-020）：済み、push 済み**（12-04。[ADR-006](adr/ADR-006-slices-in-memory-view.md) の追記：長い配列を 10 個ずつ折り返す・一番内側でないフレームの帯を薄く。画面タグ multilang-2026.12.04.7）
6. **流れの見せ方の残り（XR-027）：済み、push 済み**（12-05。中身は [ADR-008](adr/ADR-008-execution-flows.md) の追記「4 の残り」。画面タグ multilang-2026.12.05、台帳 f76a0d7）
7. **流れの記録の共通化（XR-026）：共通コア・Go は済み、push 済み**（12-05、田中さん「XR-026 を進めてください」。[ADR-008](adr/ADR-008-execution-flows.md) の追記「流れの記録を共通コアへ」）。細目は [handoff-history.md](handoff-history.md) の 12-05 の節。残り：なし（PyVisualizer も移し、台帳 XR-026 は済み）
8. **JS の Lezer 化（XR-029）：段階 S は済み**（12-06、田中さん「XR-029 を進めてください」）。作業は JSInterpreter の `feature/js-lezer`（worktree `../JSInterpreter-lezer`、a7e29f9 まで push 済み・CI 成功。段階 S の決定は田中さんが了承）で、続きはそこの `docs/handoff.md`。台帳 70a74a4
9. **XR-034（わざと壊す確認を変わった通りだけに）・10. XR-036・XR-035 の写し：済み、push 済み**（12-07。細目は [handoff-history.md](handoff-history.md) の 12-07 の節）
11. **メモリのビューのゴルーチンごとのスタック（XR-039）：済み、すべて push 済み・CI 成功**（12-07。細目は [handoff-history.md](handoff-history.md) の 12-07 の節。中身は [ADR-008](adr/ADR-008-execution-flows.md) の追記）
12. **ループの指示の「落ちたものだけを流し直す」（XR-032）：済み**（12-08、田中さん「台帳 XR-032 を進めてください」）。[prompt.md](loops/prompt.md) の 4 を、直したら通っていた確認も流し直し、コミットの前に `harness-stamp.mjs check`・`mutation-check.mjs --status` が ok かを確かめる形に（JSInterpreter の LOOP-001 と同じ直し）。記録は [LOOP-002](loops/LOOP-002-stale-stamp-after-fix.md)。確かめは次のループの起動で
13. **CI のエンジンのタグを `multilang-lezer-2026.12.08` に上げた**（12-08、田中さん「新しいエンジンのタグができました」）。中身は JS のエンジンの直し（JSInterpreter の P5-001〜009）だけで、共通コア・画面のタグは変わらない。`ci.yml` の `INTERP_LEZER_REF` と CLAUDE.md。4 つのタグだけのきれいな作業ツリーで、エンジンの `npm ci` → 画面の `npm ci`・`build:interp` が通った。npm test は 806 件中 805 件が通り、落ちたのは CppVisualizer の HAR-039（別のセッションが作業中・未コミット）の印だけで、hook がコミットを止めた。テストが向こうのコミット済みの HAR だけを数えるように直した（[HAR-020](harness/HAR-020-uncommitted-sibling-har.md)。わざと壊す確認（mutation）19 通り）。push 済み・CI 成功（12-08、田中さん「push してください」。2cc0392・run 47954538149。台帳 e4084a7 は別のセッションが push した）。続けて CppVisualizer の HAR-039（check-siblings の作り直し：認めた違いの一覧・JS の相手のエンジン・6 言語）を写した（[HAR-021](harness/HAR-021-siblings-accepted-diffs.md)、田中さん「HAR-039 を写してください」）。一覧は Cpp と同じもの。`--only go`（39 本）・`--only c,cpp`（60 本）は違いなし。`--all` は次に画面にタグを付けるときに流す
14. **ループの hook が外のスクリプトを止める（XR-041）：済み**（12-08、田中さん「XR-041 をお願いします」）。JSInterpreter の LOOP-002（0056 が `node index.mjs --help` で台帳の一覧を書き換えた）と同じ穴を、あちらの 8cb7375 と同じ形で直した。記録は [LOOP-003](loops/LOOP-003-outside-script.md)。わざと壊す確認（mutation）32 通り。HAR-021 と一緒に push 済み・CI 成功（12-08、田中さん「push してください」。7c1a3fa・run 47961294215。台帳 ac02897 も push）
15. **エンジンのタグ `multilang-lezer-2026.12.08.2`・Cpp-HAR-040 の写し**（12-08。JSInterpreter のセッションからの依頼を、田中さん「両方進めてください」）。エンジンは P5-010〜014 の直しだけ（838922b）。`ci.yml`・CLAUDE.md を上げ、きれいな作業ツリーで `npm ci` → 画面の `build:interp` が通った。Cpp-HAR-040（共有のリポジトリのブランチの push はコミットを名指し）は [HAR-022](harness/HAR-022-pinned-push.md)。台帳の push は `git -C ../agentic-coding-notes push origin <コミット>:main` の形で。3c2db0d は push 済み・CI 成功（12-08、田中さんの許可。run 47969772762）。台帳の 8751103 は別のセッションが push した（origin で確かめた）。JSInterpreter のセッションには知らせた
16. **hook のタグの判定の誤り（HAR-023）：済み**（12-08）。`git tag --sort=…` など一覧を見るだけの形を、タグを作る形として止めていた。正の CppVisualizer にも同じ判定があるので、台帳 XR-042 に載せた（田中さん「台帳に載せて、push してください」）。push 済み。Cpp・Java・JSInterpreter・Python も直し、XR-042 は済み。Cpp-HAR-041（こちらの写し戻し）の印を上げた
17. **共通コア `multilang-core-2026.12.08`・エンジン `multilang-lezer-2026.12.08.3` に上げた**（12-08。JSInterpreter のセッションからの依頼を、田中さん「はい、進めてください」）。古い共通コアと新しい共通コアで、サンプル 41 本・tests/cases 153 本の停止点（33,718）・ステップ数・出力・エラーの文面がすべて同じ。きれいな作業ツリーで `npm ci` → 画面の `build:interp` が通った。台帳 XR-037 の 1 行はコミットだけ（push は JSInterpreter のセッションが 4 言語分をまとめて行う）。9646b74 は push 済み・CI 成功（12-08、田中さんの許可。run 47981391743）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
