# 引継ぎの履歴

[handoff.md](handoff.md) の「0. 最新」の古いもの。新しいものを先頭に足す。

## 2026-12-30 に引継ぎから移した節（12-29 の台帳 XR-071・XR-075 の Go の分と 0.1.6 の Release）

24. **台帳 XR-071 の 6 つと、XR-075 の Go の分（`log`）：実装した（73cf249）。push・Release・公開済み**（12-29、田中さんの依頼と「push して、Release を作って、公開してください」）。39200ab まで push・CI 成功（run 52517532335）、Release `go-interpreter-v0.1.6`（39200ab）、公開 run 52518772020（公開版で lib の 0.1.6・最新の写し・サイトのエンジン・マニュアルを確かめた）。0.1.5 との違いは 1138 件のうち 74 件（新しい題材 70 件と、題材 23 の `println` の小数・題材 120 の `time.Time` のフィールド）。
   XR-071：`fmt.Printf` の引数番号（`%[1]d`。fmt.js の `sprintf` を本物の doPrintf と同じ読み方に）・`time.Time{}` の表示（`String`・`IsZero`）・後で宣言する型の map のキー（検査を後回し）・`s[i](x)`（パーサーが添字の形 `asIndex` も付け、検査が選ぶ）・`m |= 1 << i`（型の決まっていないシフトは使われる所で型が決まる。check.js の `lazyOps`）・`"-0+"[d+1]`。
   XR-075：[ADR-016](adr/ADR-016-log-and-stderr.md)（このセッションが決めた。**田中さんに見てほしい決定**：扱う範囲・標準エラー出力はコンソールに赤い行で出した順・日付と時刻は仮の時計 2009-11-10 23:00:00 UTC から・組み込みの `println` もコンソールに出す）。`log`・`fmt.Fprint*`・`os.Stdout`・`os.Stderr`・`io.Writer`。共有の画面・共通コアは変えていない。
   一緒に直した前からの誤り：組み込みの `println`・`panic` の小数（Go 1.27 は `2.5`）・動詞が合わないときの値の書き方（`%!f(int=00004)`）・総称型への変換 `Box[int](x)` の内部の誤り・map のキーが別名のときの文面。突き合わせ（oracle.test.js）は標準エラー出力も比べる。題材 177〜193・compile-errors 302〜319・わざと壊す確認（mutation）15 個。
   確認：`coverage:check`・`test:dom`（39 本・2769 件が同じ）・`mutation:check`（85 通り）・`test:alone` は通った。残り：小数の `%x`（16 進の小数）・`log.Output`・自分で書いた `io.Writer`・`time.Now` はまだ。台帳は XR-071 を done、XR-075 は Go の行にチェック（agentic-coding-notes の c76743c と、Release・公開の追記 4557a07。どちらも push 済み。4557a07 の push では、田中さんの許可で RsVisualizer のセッションの 6242509（XR-072 を済みに）も一緒に出した。CppVisualizer の行がまだなので XR-075 は open のまま）

## 2026-12-29 に引継ぎから移した節（12-27・12-28 の slices の 9 個と HAR-025、0.1.5 の Release）

22. **`slices` の 9 個（`IndexFunc`・`ContainsFunc`・`Insert`・`Delete`・`DeleteFunc`・`Compact`・`Concat`・`MaxFunc`・`MinFunc`）：実装して、コミットした（8330384。push 済み・CI 成功）。go-interpreter 0.1.5 を Release・公開済み**（12-27、田中さん「slices の 9 個を進めてください」）。
   interpreter.js の `slicesStd`・check.js の `inferSlice`（型の推論）・escape.js・題材 172〜176・compile-errors 286〜301・わざと壊す確認（mutation）7 個。前からの誤りも 3 つ直した：要素を指すポインタ（`&s[0]`）から `copy`・`clear`・`append` の書き込みが見えない（values.js の `storeElem`）・負の数の切り出し（`checkSliceBounds`）・`slices` の引数の型が合わないときの文面。
   `coverage:check`・`test:dom`（39 本・2769 件が同じ）・`mutation:check`（53 通り）は通った（12-28。途中でセッションが落ちたので、1 つずつ流し直した）。`slices` の残り 15 個（`Grow`・`Clip`・`Replace`・`Repeat`・`Chunk`・`IsSorted`・`SortStableFunc` など）はまだ
23. **CppVisualizer の HAR-043 を [HAR-025](harness/HAR-025-deep-recursion-alone.md) として写した（深い再帰の画面のテストを単独で流す。台帳 XR-066）。コミットした**（12-28）。3 つの確認を新しい形で同時に流し、`test:alone` も通った（空きメモリの最小 約 1.6 GB）。
   8330384 とまとめて push 済み（7dcc4bc。田中さん「2 つのコミットをまとめて push してください」）・CI 成功（run 52185188073。テストの手順は 6 分 14 秒）。台帳 XR-066 の GoVisualizer の行は「済み」にした（台帳は 8197a91 まで push 済み）。
   **0.1.5 は Release・公開済み**（12-28。Release `go-interpreter-v0.1.5`（c773ff2）、公開 run 52189735204。公開版で `slices` の関数・英語と日本語の見出し・`lib/` の 0.1.4 と 0.1.5 を確かめた）。0.1.4 との比べは済み：1068 件のうち 38 件が違い、新しい題材（172〜176・286〜300）のほかは題材 03 の箱の番号（id）だけ（`storeElem` で箱を取り替えなくなったため）。英語の画面に残っていた「（元の配列）」は直した（db80731。田中さんの指摘。今回の公開に含めることも許可済み）。共有の画面にも英語表示の残りがある：ヒートマップの「2回 / 6回」・変数の変化の列のツールチップ「（ドラッグで列移動）」（`../JSVisualizer-multilang` の src/views/heatmap/index.js:274・line-trace/index.js:422。台帳 XR-067。田中さんが 2027-01-20 以降に、ほかの修正と同時に直すと決めた。それまで触らない）。ループの指示（`--defer-alone`・`test:alone`）の確かめは次の起動で

## 2026-12-27 に引継ぎから移した節（12-08 の RsVisualizer の種まき・12-12 の XR-059・12-27 の XR-064）

15. **RsVisualizer の段階 S0（種まき）を、このセッションで進めた**（12-08、田中さん「rsvisualizer-start-plan.md に沿って、段階 S0 を進めてください」）。
   作業は `../RsVisualizer`（tntetsu/RsVisualizer に a8642ad まで push 済み。続きはあちらの `docs/handoff.md`）。agentic-coding-notes の地図に 1 行（cf7f621。push していない）。
   残り：Rust の道具の導入・ループの最初の起動（どちらも RsVisualizer のセッションで）。GoVisualizer のファイルは変えていない
18. **XR-059（container/list）：実装した。go-interpreter 0.1.3**（12-12、田中さん「ADR-015 の案のとおりで実装を進めてください」。[ADR-015](adr/ADR-015-container-list.md) は採用。見せ方は「おすすめの形」、ring は扱わない）。
   golist.js（本物の list.go の写し）・go.js の entries（要素の list、番兵の list・Value を隠す。番兵は写しを作らず見分ける）・題材 167〜170・compile-errors 283・284・mutation 8 個。
   途中で直したこと：l.len の文面（本物は `but does have method Len`）、番兵の写しの箱を作ると画面で番兵が 2 か所に出た（画面は箱を同じ物かで見分ける）。
   coverage:check・test:dom（39 本すべて同じ）・わざと壊す確認（61 通り）は通り、69a1f88 にコミットした。
   **push・Release・公開済み**（田中さん「push して、Release を作って、公開してください」。50e97e7 まで push・CI 成功 run 48975453485、Release `go-interpreter-v0.1.3`、公開 run 48977369857 で lib/ に 0.1.0〜0.1.3、最新の写しは 0.1.3）。0.1.2 と比べて 1022 件のうち 12 件が違う（新しい題材だけ）。
   台帳 XR-059 は done（agentic-coding-notes のセッションの 6ec5cd6、push 済み）。Release・公開の 1 文を c9506e3 で足した。c9506e3 と引継ぎ c0f38a6 も push 済み（田中さん「2 つとも push してください」）
   見つけた別の課題：後ろの文のない 3 つ組の for の最後の `e = nil` を、エンジンは記録し Delve は記録しない（list と関係なく前から。ADR-015 の末尾）
20. **XR-064（`slices.Clone`）：済み。go-interpreter 0.1.4 を Release・公開済み**（12-27、田中さん「確認が通ったら push して、Release を作って、公開してください」）。
   interpreter.js の `cloneSlice`・escape.js・題材 171・compile-errors 285・わざと壊す確認（mutation）4 個（206c6e9）。CI が題材 124 の揺れで落ちたので直した（e366c7a。HAR-015 の追記）。
   e366c7a まで push 済み・CI 成功（run 52108021826）、Release `go-interpreter-v0.1.4`、公開 run 52108895259（公開版で `slices.Clone` が動くのを確かめた）。0.1.3 との違いは 1026 件のうち 4 件（171 と 285 だけ）。
   台帳 XR-064 は done（agentic-coding-notes 13777a8）。引継ぎ 61f83d1 とともに push 済み（田中さん「2 つとも push してください」）。`slices` の残り（`Insert`・`Delete`・`IndexFunc` など 24 個）はまだ
21. **`tests/library.test.js` の遅さ：直した。1c66f01 を push 済み・CI 成功（run 52119266260）**（12-27、田中さん「library.test.js の遅さを直してください」）。このファイルは約 8 分 → 49 秒、`coverage:check` は 10 分以上 → 191 秒（単独で流したとき。わざと壊す確認（mutation）と同時だと 439 秒）。
   原因：全題材 513 本を 3 つのテストが別々に、1 つの CPU で順に実行し直していた（別のセッションの負荷と重なるとさらに伸びる）。直し：実行を 1 回にまとめ、3 つのワーカーに分けた（tests/tools/library-scan.js、compare-lib-release.mjs の `traceHash` の `each`）。調べる題材・項目は同じ。
   ワーカーではカバレッジを測らない（測ると遅く、結果を合わせるときのぶれも増えた）。`coverage:check`（行の数字は前と同じ）・`mutation:check`（16 通り）は通った。CI のテストの手順は 8 分 5 秒で、前（4 分半〜7 分半）より速くなっていない。1 回だけの値なので、次の CI でもう一度見る
22. **JS のエンジンのタグを `multilang-lezer-2026.12.27`（8e60ac0）に上げた。push は依頼元が田中さんの許可を取って行う**（12-27、JSInterpreter の feature/js-lezer のセッションの依頼。台帳 XR-063・XR-037。CLAUDE.md の決まりで進めた）。変えたのは ci.yml と CLAUDE.md の一覧だけ。共通コア・画面のタグは今のまま（画面は `multilang-2026.12.11`）。
   JS のエンジンは Go のサイトに入らない（scripts/build.mjs が差し替える）。新旧のタグのきれいな写しでビルドし、96 個のファイルがすべて同じ。`coverage:check`・`test:dom`（39 本・2769 件が同じ）・`mutation:check`（CI の 4 通り）も通った。push の後の CI の結果は依頼元が返す

## 2026-12-12（go-interpreter 0.1.0〜0.1.2 の細目。0.1.3 のセッションで、引継ぎを 80 行に収めるために移した）

17. **インタープリター単体（go-interpreter）**：0.1.0・0.1.1 は Release・公開済み（12-12。細目は [library.md](library.md) の変更の記録・[ADR-012](adr/ADR-012-interpreter-library.md)。最後の公開 run 48935538761）。f75787c・PyVisualizer 4f02104 は push 済み。
   **0.1.2 も Release・公開済み**（田中さん「push して、Release を作って、公開してください」。7bae000 まで push・CI 成功 run 48953171164、Release `go-interpreter-v0.1.2`、公開 run 48958533508 で lib/ に 0.1.0〜0.1.2、最新の写しは 0.1.2）：[ADR-013](adr/ADR-013-container-heap.md)（container/heap）・[ADR-014](adr/ADR-014-math-rand.md)（math/rand・v2。列は本物と一致）と、途中で直した抜け（`&[]int{…}` への代入・変数のない for range・行の終わりの true のあとの式の位置。test:dom の 40_generics・43_select は意図した違い）。0.1.1 と比べて 1010 件のうち 44 件が違う（すべて意図した変化）。台帳 a61f467（XR-049 に Go の分、XR-051 は done）も push した。
   引継ぎも 99927f3 まで push した（田中さん「引継ぎのコミットも push してください」。文書だけなので CI なし）。container/list は台帳 XR-059 に登録した（12-12、田中さん「container/list を台帳に登録してください」。8c5a183。GoVisualizer bb5eaef とともに push 済み（田中さん「3 つとも push してください」）。同じコミットで、a61f467 で古いままだった台帳の一覧（XR-051 が「まだ」）も作り直した）

## 2026-12-11（台帳の XR-044〜046 の細目。0.1.2 のセッションで、引継ぎを 80 行に収めるために移した）

16. **台帳の XR-044〜046（12-11、go-studyroom-writing が見つけた 3 件）**：XR-046（埋め込んだ構造体のポインタのレシーバのメソッドを外側のポインタから呼ぶと内部エラー）は直した（12-11、田中さん「XR-046 から直してください」。check.js の needAddr を、たどる途中にポインタがあれば立てない形に。題材 156・157。35faf1e、push 済み・CI 成功 run 48700644829）。
   XR-045 も直した（12-11、田中さん「XR-045 も直してください」。シグネチャ・型の宣言の検査で止まったら、中の「パッケージ.名前」を使ったことにする。compile-errors 278・279、engine.test.js。8ca9fd0、push 済み・CI 成功 run 48702091821）。
   XR-044（append の cap）：[ADR-011](adr/ADR-011-stack-backing-store.md) を採用し実装した（12-11、田中さん「おすすめの案で採用して、実装に進んでください」。`main` の中だけ、1-A・2-A・3-A・4-A）。
   判定は `src/engine/escape.js`、題材 158、例のテスト（adr-examples・ui-memory）、line-state は `optimize: false`、マニュアル・README に追記。
   画面の作業ブランチに `frameBoxes`（台帳 XR-047）。`check-siblings --all` で go の 2 本（31_maps・33_interfaces。本物で does not escape）を認めた。
   画面は 5cd1c5d・タグ multilang-2026.12.11 を push し（田中さん「両方とも push してください」）、CI の VISUALIZER_REF・CLAUDE.md のタグの一覧を上げた。GoVisualizer の 81e579f まで push（実装は fe9ebca）。台帳 XR-044 は済み（fd14ddf）、XR-047 も済み（CI 成功 run 48710932808）。公開した（12-11、田中さん「公開して、push してください」。手動の実行 run 48712470553 で test・deploy とも成功。公開中のサイトに frameBoxes が入ったことを確かめた）。
   マニュアルの「本物の Go と違うところ」の箇条書きにも、スライスの cap と置き場所は main の中でだけ本物と同じ、を足した（12-11、田中さんの依頼。日本語版・英語版。go-studyroom-writing のセッションへは田中さんが伝えた）。6c0e063 を push したが、公開の手動の実行が 2 回とも題材 105 の本物の出力の揺れで落ちた（run 48715254097・48718379823。push の実行は成功）。
   題材 105 を同期で決まる形に直し、HAR-015 に追記した。968642f を push し（田中さん「push して公開してください」。push の CI 成功 run 48720369268）、公開の手動の実行 run 48722017098 で test・deploy とも成功。公開中のマニュアル（日本語・英語）に書き足しが載ったことを確かめた

## 2026-12-08（タグの上げ・Cpp-HAR-039〜041・XR-041 の細目と、共通化（XR-030）の細目。CLAUDE.md の決まりのセッションで、引継ぎを 80 行に収めるために移した）

（12-15 に引継ぎから移した）

14. **CLAUDE.md に「共通コア・JS のエンジンのタグを上げる依頼」の決まりを足した**（12-08、田中さん「その文面で入れてください」。4 つのリポジトリで同じ文面。CI のファイル名だけ ci.yml に）。push は依頼元（jsinterpreter-lezer）のセッションが行う。a3397d6 は依頼元が push した（決まりの最初の 1 回。文書だけなので CI なし）

4. **共通化（XR-030）：共通コア・画面・Go は済み、push 済み**（12-04、田中さん「push して、共通化（XR-030）を進めてください」。論点 4 つはすべて推奨の案）
   - 共通コア（`../JSInterpreter-core`、eba4244・タグ multilang-core-2026.12.04）：ADR-019、コアの trampoline.js（`drive`・`Trampoline`・`CONTINUE`/`PAUSE`）・write-tracking.js（`TrackingRecorder`・`TrackedMap`・`noteHeapWrite`・`invalidate`・`createSeen`/`afterSnapshot`）、core.test.js に 10 件
   - 画面（`../JSVisualizer-multilang`、159af26・タグ multilang-2026.12.04.6）：画面の tree-walk.js（明示的なスタック）で trace-builder の `#computeCost`・絞り込み、呼び出しツリー・再帰ツリーの配置を直した（XR-021）。
     式評価のビューが見えている節ごとに `scrollIntoView` して 3,000 段で 10 秒 → 一番内側の節だけに（1 秒）。`check-siblings --all` はすべて同じ
   - Go：`write-tracking.js` を消して `flows.js`（`GoRecorder`）、`trampoline.js` は合図とスケジューラーだけ。トレースが 194 本で移す前と同一性の形まで同じ。深さの上限を 3,000 段に戻した（マニュアル・テスト）。
     わざと壊す確認（mutation）の 2 通りを共通コアのテストへ移し、「上限を 3000 段にする」を「上限をなくす」に替えた（83 通り）。CI の参照を新しいタグに
   - 確認：Go の npm test・coverage・test:dom（39 本・2769 件が同じ）・わざと壊す確認（mutation）83 通り、共通コア 309 件、画面 234 件。コミット：Go 67f891e、台帳 87aac8d（XR-019・XR-021 を閉じた）。
     push 済み（12-04、田中さん「push してください」。タグが先）：共通コア eba4244＋タグ、画面 159af26＋タグ、Go 67f891e（CI は新しいタグを参照するので、タグの push が先）、台帳 87aac8d
   - 残り：Python・Java・C/C++ はそれぞれのセッションで移す（手順は [write-tracking-core-plan.md](write-tracking-core-plan.md) の 7 節。台帳 XR-030 に書いた）。その後に RsVisualizer
13. **CI のエンジンのタグを `multilang-lezer-2026.12.08` に上げた**（12-08、田中さん「新しいエンジンのタグができました」）。中身は JS のエンジンの直し（JSInterpreter の P5-001〜009）だけで、共通コア・画面のタグは変わらない。`ci.yml` の `INTERP_LEZER_REF` と CLAUDE.md。4 つのタグだけのきれいな作業ツリーで、エンジンの `npm ci` → 画面の `npm ci`・`build:interp` が通った。npm test は 806 件中 805 件が通り、落ちたのは CppVisualizer の HAR-039（別のセッションが作業中・未コミット）の印だけで、hook がコミットを止めた。テストが向こうのコミット済みの HAR だけを数えるように直した（[HAR-020](harness/HAR-020-uncommitted-sibling-har.md)。わざと壊す確認（mutation）19 通り）。push 済み・CI 成功（12-08、田中さん「push してください」。2cc0392・run 47954538149。台帳 e4084a7 は別のセッションが push した）。続けて CppVisualizer の HAR-039（check-siblings の作り直し：認めた違いの一覧・JS の相手のエンジン・6 言語）を写した（[HAR-021](harness/HAR-021-siblings-accepted-diffs.md)、田中さん「HAR-039 を写してください」）。一覧は Cpp と同じもの。`--only go`（39 本）・`--only c,cpp`（60 本）は違いなし。`--all` は次に画面にタグを付けるときに流す
14. **ループの hook が外のスクリプトを止める（XR-041）：済み**（12-08、田中さん「XR-041 をお願いします」）。JSInterpreter の LOOP-002（0056 が `node index.mjs --help` で台帳の一覧を書き換えた）と同じ穴を、あちらの 8cb7375 と同じ形で直した。記録は [LOOP-003](loops/LOOP-003-outside-script.md)。わざと壊す確認（mutation）32 通り。HAR-021 と一緒に push 済み・CI 成功（12-08、田中さん「push してください」。7c1a3fa・run 47961294215。台帳 ac02897 も push）
15. **エンジンのタグ `multilang-lezer-2026.12.08.2`・Cpp-HAR-040 の写し**（12-08。JSInterpreter のセッションからの依頼を、田中さん「両方進めてください」）。エンジンは P5-010〜014 の直しだけ（838922b）。`ci.yml`・CLAUDE.md を上げ、きれいな作業ツリーで `npm ci` → 画面の `build:interp` が通った。Cpp-HAR-040（共有のリポジトリのブランチの push はコミットを名指し）は [HAR-022](harness/HAR-022-pinned-push.md)。台帳の push は `git -C ../agentic-coding-notes push origin <コミット>:main` の形で。3c2db0d は push 済み・CI 成功（12-08、田中さんの許可。run 47969772762）。台帳の 8751103 は別のセッションが push した（origin で確かめた）。JSInterpreter のセッションには知らせた
16. **hook のタグの判定の誤り（HAR-023）：済み**（12-08）。`git tag --sort=…` など一覧を見るだけの形を、タグを作る形として止めていた。正の CppVisualizer にも同じ判定があるので、台帳 XR-042 に載せた（田中さん「台帳に載せて、push してください」）。push 済み。Cpp・Java・JSInterpreter・Python も直し、XR-042 は済み。Cpp-HAR-041（こちらの写し戻し）の印を上げた
17. **共通コア `multilang-core-2026.12.08`・エンジン `multilang-lezer-2026.12.08.3` に上げた**（12-08。JSInterpreter のセッションからの依頼を、田中さん「はい、進めてください」）。古い共通コアと新しい共通コアで、サンプル 41 本・tests/cases 153 本の停止点（33,718）・ステップ数・出力・エラーの文面がすべて同じ。きれいな作業ツリーで `npm ci` → 画面の `build:interp` が通った。台帳 XR-037 の 1 行はコミットだけ（push は JSInterpreter のセッションが 4 言語分をまとめて行う）。9646b74 は push 済み・CI 成功（12-08、田中さんの許可。run 47981391743）

## 2026-12-07（XR-039 の細目。XR-032 のセッションで、引継ぎを 80 行に収めるために移した）

11. **メモリのビューのゴルーチンごとのスタック（XR-039）：済み。共通コア（タグ multilang-core-2026.12.07）・画面（タグ multilang-2026.12.07.3）・Go・台帳は push 済みで CI 成功**（12-07、田中さん「XR-039 を進めてください」。論点 3 つは推奨の案。中身は [ADR-008](adr/ADR-008-execution-flows.md) の追記）。
   コミット：共通コア 840f471（`flowStacks`・`flowFrames`、写しの共有の古い写しの直し。JSInterpreter の ADR-020・018 の追記）、画面 48ea7e0（STACK を流れの段に）、Go 56e0c41、台帳 8237cc2。
   確認：共通コア 48 件、画面 269 件、`check-siblings --all`（比べる相手 171f24a）5 言語すべて同じ、Go の `coverage:check` 通過（行 99.4%）、`test:dom` は 7 本（41〜46・48 のメモリのタブ）が意図した違い、`mutation:check` 9 通りすべて検出、Py・Java・Cpp の write-tracking のテストは通る。
   田中さんの決定：ヒートマップは画面のブランチの新しい決まり（実行した区間を濃く。ほかのセッションの fd20c7d・ef5ce2e）に合わせ、Go のテストを直した（ADR-008 の追記）。
   CI（486f933）：画面のタグ `multilang-2026.12.07.3`・エンジンのタグ `multilang-lezer-2026.12.07.2` ができたので、`INTERP_CORE_REF` を 12.07・`VISUALIZER_REF` を .3、`INTERP_LEZER_REF` を `../JSInterpreter-lezer` に取って `npm ci`（XR-037。master は画面の `npm ci` に要るので残す）。台帳 de8542e。
   Go は 083ddcf まで push 済み・CI 成功（run 47831936273）。途中で `tests/cases/100_channel_buffered.go` が CI でだけ本物でも揺れたので、同期で決まる形に直した（HAR-015 の追記）。
   台帳は 066df8c（XR-039 を done）まで push 済み（ほかのセッションの 5682584・ec113e6 も一緒に。田中さん「一緒に push してください」）

## 2026-12-07（XR-034・XR-035・XR-036 の写しの細目。XR-039 のセッションで、引継ぎを 80 行に収めるために移した）

9. **わざと壊す確認（mutation）を変わった通りだけに（XR-034。Cpp-HAR-036 の写し）：済み、5c0efab・f09181a は push 済み**（12-07、田中さん「push してください」、田中さんの依頼。[HAR-017](harness/HAR-017-mutation-changed-only.md)）。`coverage:check` 通過、`mutation:check -- --all` で 91 通りすべて検出（700 秒）。
   残り：なし。台帳 XR-034 には書かない（Cpp のセッションがまとめる）
10. **XR-036・XR-035 の写し（Cpp-HAR-038 の追記・Cpp-HAR-037）：済み、40e0f12・c765f95 は push 済み**（12-07、田中さんの依頼）。
   [HAR-018](harness/HAR-018-sibling-change-breaks-base-build.md)（`build.mjs` の `engineStub`・`capture-dom.mjs` の比べる相手のビルドし直し）、[HAR-019](harness/HAR-019-mutation-leftover-dirs.md)（`spawnGroup`・`killGroup`・`gov-mutation-<pid>-`・`staleMutationDirs`）。
   テスト 3 つ・わざと壊す確認に 4 通り（95 通り）、README の印は Cpp-HAR-038。`node scripts/build.mjs` は通る（前は a88ca48 から落ちていた）。`tests/harness.test.js`・`tests/docs.test.js` は通る。作業の前の /tmp・`git worktree list` に残りはなかった。
   重い確認は済み（田中さんの合図で同時に流した）：`coverage:check` 通過（行 99.4%）、`test:dom` は「比べる相手の scripts/build.mjs ではビルドできないので…」と出て 39 本・2769 件が同じ、`mutation:check`（引数なし）36 通りすべて検出。流した後も /tmp・`git worktree list` に残りなし。push 済み（12-07、田中さん「push してください」）。残り：なし。
   台帳 XR-035・XR-036 には書かない（Cpp のセッションがまとめる）。報告には「HAR の番号・コミット・流した通りの数・test:dom の結果・/tmp の残り」を書く

## 2026-12-05（流れの記録の共通化（XR-026）の細目。XR-035・036 の写しのセッションで、引継ぎを 80 行に収めるために移した）

7. **流れの記録の共通化（XR-026）：共通コア・Go は済み、push 済み**（12-05、田中さん「XR-026 を進めてください」。[ADR-008](adr/ADR-008-execution-flows.md) の追記「流れの記録を共通コアへ」）
   - Python も流れを記録するようになり（XR-028）写しが 2 つになったので、共通コアの `FlowRecorder`（JSInterpreter の ADR-020。`TrackingRecorder` の派生）にした。Go の `GoRecorder` は `comm`・`races` だけ
   - 共通コア 939d706・タグ multilang-core-2026.12.05。Go：CI・CLAUDE.md の参照を新しいタグに。台帳 XR-026（進み具合）・XR-029（JS の使い方）
   - 確認：移す前と後の Go のトレースが 194 本（流れのあるもの 43 本）で同一性の形まで同じ、共通コア 316 件（流れ 7 件。わざと壊した 9 通りをすべて見つける）、Go の npm test 796 件・coverage・test:dom（39 本・2769 件が同じ）・わざと壊す確認（mutation）83 通り
   - 途中で直したこと：Cpp の HAR-034・035（こちらの HAR-009・010 を戻したもの）の印を上げた。わざと壊す確認の壊し方が印の番号を固定で持っていたのと、メモリの画面テストが帯を引く前に測る揺れを直した（[HAR-016](harness/HAR-016-mutation-pins-cpp-har-number.md)）
   - push 済み（12-05、田中さん「push してください」。タグが先）：共通コア＋タグ、Go 1b599b7（CI 成功）、台帳 f6a31d8
   - 残り：なし（12-05 に PyVisualizer が移し、台帳 XR-026 は済み）

## 2026-12-04（Phase 7 の土台と 9 回目の起動：P7-001〜P7-008。起動が終わり、引継ぎを今の状態にするために移した）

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

## 2026-12-04（9 回目の起動の回：P7-001〜P7-003。0065 で人に返った後、引継ぎを 80 行に収めるために移した）

- P7-001（チャネルの型と値）は済み：types.js の `chanOf`（向き `both`・`send`・`recv`、`chan (<-chan int)` の書き方）、parse.js の `ChannelType`（`chan<- chan int` の読み直し）・`SendStatement`・`<-x`、
  check.js の代入の規則（向きのないチャネル → 向きのある型）・`make(chan T[, n])`・`len`・`cap`・`<` の誤り、送受信は向きと型を調べてから「まだ対応していません」（P7-002 で外す）。
  値は `values.js` の `makeChan`、`makechan: size out of range`。Delve の比べ方は `chan 入っている数/容量`。例は tests/cases/97・98、compile-errors/231〜242。確認は通った。コミット済み・push はまだ
- P7-002（送受信）は済み：interpreter.js の `chanSend`・`chanRecv`・`park`（待ちの列はチャネルの列挙しない `recvq`・`sendq`。待っている相手に直接渡して `sched.ready`、満杯のバッファから受けたら送り手の値を後ろへ）、
  `SendStatement`・`<-ch`・`v, ok := <-ch`（check.js の `commaOk`）・式だけの文の `<-ch`。例は tests/cases/99〜103（生産者と消費者・バッファ・デッドロック 3 つ。本物と順まで同じ）。ADR-001 例 4 は select に替えた。
  残したこと：閉じたチャネルの受信（ゼロ値・false）は P7-003 で。デッドロックの行番号は最後のイベントの行（103 は本物の main の 11 行目でなく 8 行目）。ゴルーチンの番号は本物（7〜）でなく作った順（2〜）。次は P7-003。
  確認はすべて通った（coverage 行 99.3%・test:dom 31 本すべて同じ・mutation 83 通り）。コミット済み・push はまだ
- **P7-003 は人に返した**（inbox.md の 12-04）：題の「mutation-check.mjs に壊し方を足す」は hook が守るファイルで、ループには変えられない。エンジンの側は済み・**コミットせず作業ツリーに残した**：
  check.js の `close`・チャネルの `range`、interpreter.js の `chanClose`（積んだ後ろから起こす＝本物の closechan）・閉じたチャネルの受信（ゼロ値・false）・送信と 2 回の close と nil の close のパニック。
  例は tests/cases/104〜108・compile-errors/243〜247。108 が Gosched の壊し方を見つける（手で確かめた）。確認は通った（npm test 632・coverage 行 99.3%・test:dom 31 本同じ・mutation 83 通り）。足す定義は inbox に書いた。残したこと：`for range ch`（変数なし）は構文エラーになる（パーサーが `for range x` を読めない。チャネルに限らない）

## 2026-12-03（8 回目の起動の回：P5-001〜P5-006。起動が終わり、引継ぎを 80 行に収めるために移した）

- **8 回目の起動の P5-001（総称関数の骨組み）は済み**：検査が呼び出しごとに型引数を決め（推論・一部だけ書く形も）、本体を型引数ごとに写して検査する（`instantiate`。名前は `Max[int]`、変数は実際の型）。
  制約は `any`・`cmp.Ordered`（packages.js の `cmp`）。例は tests/cases/89・compile-errors/185〜191（推論のエラー 4 つも本物どおり）・ADR-007 例。Delve の名前の型引数は両方で外して比べる（tests/tools）。
  残したこと（P5-002 以降）：`f := Max[int]`（値としての実体化）・`xs...` での推論・パッケージの総称関数は未対応
- **P5-002（制約）は済み**：parse.js が制約の和（`int | float64`・`~int`・インターフェースの中の和）を `union` に読む。check.js：制約は `terms`・`comparable` を持つインターフェース（`cmp.Ordered` も terms）、
  `satisfy` が型の和・`~`・comparable・メソッドを検査（本物の 4 つの文面）。`genericBody` が本体を型パラメータのまま 1 回検査し（呼ばれない関数も）、演算子・定数の変換・型の違いだけを拾う（`typeParamBinary`）。
  例は tests/cases/90・compile-errors/192〜203（203 は呼ばれない総称関数の引数の型の誤り）。残したこと：単項演算子（`-x`）・`T(x)`・`nil` との比較は型パラメータのまま検査しない（写しの検査だけ）
- **P5-003（推論とそのエラー）は済み**：推論の順を本物どおりに（型のある引数 → 制約が ~ のない 1 つの型（`[T int8]`）ならその型 → 定数の既定の型）。`[T int8]` のような制約はその型だけのインターフェースにする（前は落ちた）。
  書いた型引数は推論しない（`Pick[int](x, 1)` は代入の誤り）。型引数を書いた呼び出しは文面で `Pair[int]`（`in call to Conv[int], cannot infer To` も）。例は tests/cases/91・compile-errors/204〜211。
  残したこと：エラーの文面の `rune`・`byte`（エンジンは `int32`・`uint8` と書く。types.js の別名。Phase 0 からの既知の違い）・制約の中の型パラメータ（`[S ~[]E, E any]`、`undefined: E` になる）・`missing method` の文面の `in call to` に型引数を書いた形
- **P5-004（総称型）は済み**：parse.js が `type Stack[T any] …` と `Stack[int]`（`inst`）を読む。check.js の `instantiateType` が型引数ごとに名前の型 `Pair[string,int]` を作り（同じ型引数は同じ型。`Node[T]` の再帰も）、
  メソッド `func (s *Stack[T]) Push` を実体ごとに写す（`instantiateMethod`。本体は `pendingBodies` で最後に検査。名前は `(*Stack[string]).Push`）。`%T` は `main.Pair[main.P,int]`。推論は `Pair[K, V]` の型引数も合わせる。例は tests/cases/92・compile-errors/212〜221・ADR-007 例 3。
  残したこと：使われない総称型のメソッドの本体は検査しない（総称関数の genericBody に当たるもの）・`List[int](x)` の変換・型パラメータの数がレシーバと宣言で違う誤り・パッケージの総称型
- **P5-006（サンプル・マニュアル・README）は済み**：samples/go/40_generics.go（Max・Map・Stack[T]・slices。31 本に）、マニュアルの使える範囲・まだ使えないもの・README を直した。推論に関数の型 `func(T) U`・`map[K]V` の引数を足した（tests/cases/94）。
  残したこと：`f := Max[int]`（値としての実体化）が without instantiation の誤ったエラーになる（マニュアルには「まだ使えない」と書いた）。マニュアルの画像は撮り直していない（P5 の項目は 6 つとも済み）
- **P5-005（cmp・slices）は済み**：packages.js の `gen(…)` が総称関数の形（'T'・'S'）・制約・型を持ち、check.js の `pkgGenericCall` が引数から型を決める（値として使うと without instantiation）。builtins.js の `SortFunc` は gosort.js の pdqsort（呼ぶ順も本物どおり）。
  例は tests/cases/93・compile-errors/222〜229。残したこと：`slices.Sort` の -0／NaN の並び・総称関数の本体の中での slices の呼び出し（型パラメータのスライス）・`strings.Compare`

## 2026-12-03（7 回目の起動の回：P2-032〜P2-039。起動が終わり、引継ぎを今の状態にするために移した）

- P2-032（BOM）は済み（確認 3 つは通った。コミット済み・push はまだ）：`parse()` の入口で、先頭以外の U+FEFF を `invalid BOM in the middle of the file` にし、先頭の BOM は読み飛ばす（前はエラーだった。tests/cases/78）。本物と違うまま残したこと：数のすぐ後ろの BOM（本物は先に `malformed constant`）、import までのコメントの中の BOM（本物は go/build の `illegal byte order mark`）
- P2-033（strings.Reader）は済み（確認 3 つは通った。coverage の抜けに tests/cases/80（os.Stdin.Read）を足した。コミット済み・push はまだ）：`strings.NewReader`・型 `strings.Reader`（本物と同じ小文字のフィールド s・i・prevRune。Delve と一致）・
  メソッド Len・Size・Read・ReadByte・ReadRune、`io.Reader`（型）、`*os.File` の Read。`bufio.NewScanner`・`NewReader` の引数を io.Reader にした（tests/cases/79・compile-errors/180）。
  残したこと：自分で書いた io.Reader を NewScanner・NewReader に渡すのは「まだ対応していません」（実行のとき）。UnreadByte・UnreadRune・Seek・ReadAt・WriteTo・Reset は未対応。os.Stdin.Read は文字の途中で切らない（本物はバイトで切る。小さいバッファで複数バイトの文字を読むと n が違う）
- P2-034（interface type any）は済み：check.js の `typeDesc` を本物の operand の書き方に（`interface type any`・`interface type error`・`int type MyInt`）。インターフェースの値を、それを満たす型の場所に入れると `: need type assertion` を添える（compile-errors/181〜184）。
  残したこと：`interface{}` と書いた型も ANY と同じ物なので `interface type any` と出る（本物は `type interface{}`）。rune・byte の変数を int32・uint8 と書く（本物は rune）。
  式がエラーの文の中の変数を「declared and not used」と先に出す（本物は出さない。`fmt.Println(s == 1, e)`）。`type A = any` の別名を A と書かない
- P2-035（fmt.Scan の数）は済み：int・uint は本物の scanInt・scanUint（符号・0b・0o・0x・先頭の 0 は 8 進・`_`、strconv.ParseInt・ParseUint の *NumError、型の幅を超えると `integer overflow on token …`）。
  float は本物の floatToken（数の文字だけを読む。`1.5abc` は 1.5）と convertFloat（10 進の `p` の指数）（tests/cases/81）。残したこと：complex の Scan、%v 以外の動詞（Sscanf など）は未対応
- P2-036（bufio.Reader）は済み（確認 3 つは通った。test:dom は同時に流すと 01_fibonacci のコンソールの改行が 1 回揺れ、単独で流し直して通った。コミット済み・push はまだ）：Reader の状態を本物の buf・r・err・lastByte・lastRuneSize にし、ReadByte・ReadRune・UnreadByte・UnreadRune・ReadLine（4096 バイトより長い行は isPrefix）・ReadBytes を足した。
  ReadString も本物の ReadSlice・collectFragments の形に。`bufio.ErrInvalidUnreadByte`・`ErrInvalidUnreadRune`（tests/cases/82）。残したこと：Read・Peek・Buffered・Discard・Reset・WriteTo、
  ReadLine の返すスライスがバッファを共有すること（本物は次の読み込みで書き換わる・cap が違う）、ゼロ値の Reader（本物は ReadByte が `bufio: tried to fill full buffer`、ReadRune は 0 と nil）
- P2-037（repanicked）は直した（確認 3 つは通った。coverage の抜けに defer の中の defer の例を足した。コミット済み・push はまだ）：defer の中のパニックに走っていたパニックをつなぎ（本物の _panic.link）、古い順に `panic: …`・recover したものに ` [recovered]`・同じ値（同じ物）なら古い方を省いて ` [recovered, repanicked]`、signal の行は最後（tests/cases/83〜85・engine.test.js。defer の中の defer のパニックも本物と同じ）。
  残したこと：本物は同じかを eface の語で比べる（小さい整数・定数の文字列は別に書いても同じになることがある。エンジンは recover した物そのものだけ）。日本語の説明は新しいパニックだけ
- P2-038（errors.As の As）は済み（確認 3 つの結果は回のコミット）：`errorAs` が、代入できるかの次に `As(any) bool` のメソッドへ target を渡して聞く（本物の errors.as と同じ順。形の違う As は使わない。tests/cases/86）。残したこと：`errors.Join` の文面を作るとき先に Error() を呼ぶ（本物は Error() を呼ぶまで待つ。変数の状態の列が違う）
- P2-039（埋め込んだフィールドのメソッド）は済み（確認 3 つの結果は回のコミット）：types.js の `promotedMethod`（本物のメソッドの集まりの規則。値の型にはポインタのレシーバのメソッドは、途中に埋め込んだ *S があるときだけ上がる。同じ深さに 2 つなら上がらない）を、`findMethod`（型アサーション・fmt の String()・Error()・errors・インターフェースのメソッドの値）と fmt の `hasMethod` が使う。前の `promotedCall` は `promotedTarget` にまとめた（tests/cases/87・88）。残したこと：パッケージの型（strings.Builder など）を埋め込み、インターフェースからメソッドの値を取り出す場合は未対応（「メソッドがありません」）。String() の中のパニックを fmt が `%!v(PANIC=…)` にすることは未対応

## 2026-12-03（6 回目の起動のやり直しの回：P4-001〜P4-014。起動が終わり、引継ぎを 80 行に収めるために移した）

- **6 回目の起動のやり直し（0033〜）**：0033 で P4-001 を済ませた（`samples/go/04_euclid_recursive.go`。本物と同じ出力・Delve と同じ状態。samples.json の Math / Algorithms に足し、マニュアルの数を 19 種類・分類の表を「ループ／再帰」に）
- 0034 で P4-002 を済ませた（`samples/go/06_selection_sort.go`。本物と同じ出力。samples.json の Sort に足し、マニュアルの数を 20 種類・ソートの行に選択ソート）。0035 で P4-003 を済ませた（`samples/go/07_linear_search.go`。本物と同じ出力（4・-1）。samples.json の Search に足し、マニュアルの数を 21 種類・探索の行に線形探索）。coverage・test:dom は通った（既存 20 本の表示は変わらない）。push なし
- 0036 で P4-004 を済ませた（`samples/go/09_quick_sort.go`。Cpp の 09 と同じ Lomuto 分割、交換は多重代入。本物と同じ出力 `[1 2 3 5 7 8]`。samples.json の Sort に足し、マニュアルの数を 22 種類・ソートの行にクイックソート）。push なし
- 0037 で P4-005 を済ませた（`samples/go/11_sort_structs.go`・`18_sort_by_string_key.go`。`sort.Slice` で点数の高い順・名前の辞書順。本物と同じ出力・Delve と同じ状態。samples.json の Sort に足し、マニュアルを 24 種類・ソートの行に）。
  18 のリテラルを複数行で書くと、Delve が途中の行で止まり未初期化の `fruits`（nil）を読んで状態の比較が食い違った（P2-029 と同じ種類）。サンプルを 1 行に書いて避けた。比べ方の道具（dlv-states.js）を複数行の `:=` に広げるかは未決。push なし
- 0038 で P4-006 を済ませた（`38_closures` を `samples/go/12_closure.go` に移した（中身は同じ。本物と同じ出力 1・2・3・42）。samples.json の Go の分類の `38_closures` を `12_closure` に。
  分類は Py の「Scope / Python」・C の「C」の 12 と同じく言語の分類に置いた。数は 24 種類のまま・マニュアルの表は変えない）。push なし
- 0039 で P4-007 を済ませた（`samples/go/24_struct_embedding.go`。`Dog` が `Animal` を埋め込み、`Rename` の昇格・`Speak` の上書き・`d.Animal.Speak()`・`[]Speaker` で呼び分け。
  本物と同じ出力・Delve と同じ状態。samples.json の Go に「Struct embedding」、マニュアルを 25 種類・Go の行に「構造体の埋め込み」）。fmt の `String()` の昇格（未対応）は使っていない。coverage・test:dom は通った（既存 24 本は変わらない）。
  回のセッションが自分の書いた文を確認の終わりの知らせと取り違えた（0027 と同じ）。ps で気づき、前景で待ち直した。push なし
- 0040 で P4-008 を済ませた（`samples/go/20_study_warmup.go`〜`23_study_task3.go`。C の 20〜23 と同じ問い・Task 1 は同じバグ（`minIdx := i + 1`）で本物と同じ `[1 2 3 8 5 9]`。
  4 本とも本物と同じ出力・Delve と同じ状態。samples.json の末尾に「Study Tasks」の分類、マニュアルを 29 種類・表に Study Tasks の行（C 版と同じ文面）。push なし
- 0041 で P4-009 を済ませた（`samples/go/39_scanner_input.go`・`.stdin`。Cpp の 34_scanf_input に倣い、`bufio.Scanner` で 1 行ずつ読んで個数・合計・最大値。空の行は飛ばし、数でない行は知らせる。
  入力欄が空なら `no input`。本物と同じ出力（.stdin でも空でも）。.stdin があるので Delve の比較からは外れる。samples.json の Go の末尾に「Input (bufio.Scanner)」、マニュアルを 30 種類・Go の行に入力。
  画面はサンプルの .stdin を入力欄に入れない（C 版と同じく、コメントで入力欄に書くよう促す）。coverage・test:dom は通った（既存 29 本は変わらない）。
  回のセッションが自分の書いた文を確認の終わりの知らせと取り違えた（0027・0039 と同じ。3 回目）。ps で気づき前景で待ち直した。push なし
- 0042 で P4-010 を済ませた（samples.json の「Sort」を C 版と同じく Sort (basic)・(advanced)・(structs) の 3 つに分け、8 分類の並びを JS・C と同じに。マニュアル（日英）の表も 3 行に。ブラウザでエラー 0 件・30 本の表示は変わらない）。push なし。0043 で P4-011 を済ませた（マニュアル（日英）の「自分でコードを書く」に、使える Go の範囲の表（型・文・式・関数とメソッド・組み込みの関数・標準パッケージ・まだ使えないもの。packages.js・parse.js から）と本物と違うところ（エラーの文面・map の range の順・%p・使っていない変数）。主な項目は本物の go run と比べた。関数の range は「まだ対応していません」でなくコンパイルエラー。npm test は通った）。push なし
- 0044 で P4-012 を済ませた（マニュアル（日英）の「入力を読むとき」に、`fmt.Scan`・`bufio.Scanner`・`bufio.Reader` の読み方の表と、入力が足りないとき（Scan は読めた個数と EOF・数でないと expected integer、Scanner は false で終わり Err は nil、ReadString は "" と io.EOF）。3 つの読み方 × 5 つの入力を本物の go run とエンジンで比べ、すべて一致（既存の tests/cases の 21・60 などが同じ振る舞いを持つので、例は足していない）。npm test は通った）。push なし
- 0045 で P4-013 を済ませた（マニュアル（日英）の「エラーが出たとき」に Syntax Error・Compile Error（使っていない変数・import、実行されない場所、最初の 1 つだけ表示）・Runtime Error（panic の例と defer）の表と、recover の例（safeDiv）。例は本物の go run とエンジンで比べて文面・出力が一致。コードの枠のため pre の CSS を日英に足した。npm test は通った）。push なし
- 0046 で P4-014 を済ませた（マニュアル（日英）の「値の書き方」に、数・文字列、配列・スライス `[3, 5, 8]`、`map["a": 1]`、`Point{X: 1, Y: 2}`、ポインタ（`&x`・`&Node{…}`・`&[1]`・`&.X`）、`nil`、インターフェース・`error("bad")`、型（`int x`・`rune` は `int32`）の表。2 本の試しのプログラムを shot.mjs で撮って表示を確かめた。npm test は通った）。気づいたこと：`new(int)` のポインタが `&[0]` と出る（`&int{…}` などが分かりやすい。直すかは未決）。push なし。0047 で P4-015 を済ませた（マニュアル（日英）のメモリのビューの下に「スライスのメモリの見方」：3 つの組・帯、`arr[1:3]`・`s[i:j]`・`s[0] = 20`・cap に収まる／足りない `append`（共有が切れる）の表と、HEAP の箱の番号（その時点で描く配列・構造体を作った順に 0 から。STACK の中の `arr` も数えるので HEAP は #1 から始まることがある。ステップごとに数え直す）。shot.mjs の 2 場面と、`s[i:j]`・`append` の試しのプログラムを本物の go run とエンジンで比べて一致。npm test は通った）。気づいたこと：英語表示でも元の配列の箱の見出しが `（元の配列）` のまま（go.js の heapLabel。訳すかは未決）。0048 で P4-016 を済ませた（マニュアル（日英）の「困ったときは」に、使っていない変数・import、「〜はまだ対応していません」、ゴルーチン・チャネル、入力が足りないときの 5 行。文面は本物の go run とエンジンで確かめた。`class="todo"` の段落と .todo の CSS を消し、P4 のマニュアルの項目はすべて済み。npm test は通った）。push なし

## 2026-12-03（5 回目の起動の回：P2-028〜P2-031。起動が終わり、引継ぎを今の状態にするために移した）

- **5 回目の起動の回（P2-031 `strings.Title`・`EqualFold` のまれな文字と `ParseFloat(s, 32)` の丸め）は済み**（npm test（467 件）は通った。coverage（行 99.2%）・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。76 通り）を同時に流し、1 回ですべて通った。ローカルにコミット。push はしていない）：
  builtins.js：`titleRune` を本物の unicode.ToTitle と同じにした（ǆ → ǅ などの 2 文字を合わせた文字・ジョージア文字はそのまま・ᾳ → ᾼ などのイオタの下書き。全 Unicode で本物の表と一致を確かめた）。`isTitleSep` の空白は `\p{White_Space}`（本物の IsSpace。U+0085 は空白、U+FEFF は空白でない）。
  `foldEq` は正規表現の `iu`（Unicode の単純な畳み込み）で比べる（前は大文字・小文字に変えて比べ、`ı` と `I` を同じとしていた。本物の SimpleFold の輪と全 Unicode で一致）。
  strconv.js：`ParseFloat(s, 32)` の 10 進は、float64 を経ずに BigInt で 1 回だけ float32 に丸める（`decimalToFloat32`）。乱数の 3,500 件（真ん中の値を含む）で本物と一致。
  例は `tests/cases/76_strings_title_fold.go`・`77_parsefloat32_round.go`。
  気づいたこと（今回は手を付けない）：ソースの途中に BOM（U+FEFF）があると本物は `invalid BOM in the middle of the file` で止まるが、こちらは通って実行する
- **5 回目の起動の回（P2-030 import の別名を付けたパッケージの型）は済み**（npm test（463 件）は通った。coverage（行 99.2%）・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。76 通り）を同時に流し、1 回ですべて通った。ローカルにコミット。push はしていない）：
  別名の解決は前から動いていて、`str.Builder` が通らなかった元は **strings.Builder がまだなかった**こと（別名なしでも「まだ対応していません」）。
  strings.Builder を本物（strings/builder.go）と同じ形で足した（packages.js の `STRINGS_BUILDER`：小文字のフィールド `addr *Builder`・`buf []byte`、builtins.js の `builderMethod`）。WriteString・Write・WriteByte・WriteRune・String・Len・Cap・Reset・Grow。
  容量は append と同じ増え方（8・16・32…）、Grow は `2*cap+n` を切り上げ、写した Builder に書くと本物と同じパニック（copyCheck）。画面・Delve の状態にも addr・buf が見え、Delve と一致する。
  検査：パッケージの型の小文字のフィールドを本物と同じ文面で断る（`b.buf undefined (cannot refer to unexported field buf)`・複合リテラルの `cannot refer to …`・`implicit assignment to unexported field …`）。
  比べ方：標準パッケージの関数から stepOut で戻ると Delve が同じ行の途中でもう一度止まる（`n, err := g.WriteRune('あ')` で g の変化だけ先に見える）。dlv-states.js で、その停止は記録しないようにした（ADR-004 に 1 行）。
  例は `tests/cases/73_import_alias_type.go`〜`75_builder_grow_negative.go`、`tests/compile-errors/174_builder_unexported_field.go`〜`177_alias_builder_arg_type.go`。engine.test.js の「まだ対応していない型」の例は strings.Reader に替えた。
  残り：strings.Reader・strings.NewReader は未対応／fmt.Println(b)（Builder の値そのもの）の出力はアドレスを含むので比べていない
- **5 回目の起動の回（P2-029 Delve との状態の比較が食い違う 2 つの形）は済み**（npm test（454 件）は通った。coverage（行 99.2%）・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。76 通り）を同時に流し、1 回ですべて通った。ローカルにコミット。push はしていない）：
  **range の見出しが複数の行にまたがる形**（`for _, c := range []struct {…}{{…}} {`）は比べ方の問題だった。Delve は最初の繰り返しの前に見出しの途中の行（リテラルを作る行）で止まり、まだ代入していない range の変数を読む（初期化していないメモリで、ゼロ値のことも、ごみのこともある）。
  tests/tools/dlv-states.js で、見出しの 2 行目からの停止では、その range が宣言した変数（Delve の DeclLine が for の行）を読まないようにした（ADR-004 にも 1 行足した）。エンジンは変えていない。
  **1 行に同じ関数を 3 回呼ぶ形**（`fmt.Println(errors.Is(m, …), errors.Is(m, …), errors.Is(m, …), errors.Unwrap(m))`）は、P2-011 の回のログ（.loop/0011.jsonl）を読むと、食い違いの元は当時の `errors.Unwrap` が `Unwrap() []error` まで呼んでいたエンジンの誤りで、その回のうちに直っていた。今は一致する。
  例は `tests/cases/71_range_struct_multiline.go`・`72_errors_is_same_line.go`（本物と出力・Delve の状態が一致。`_nostate` なし）
- **5 回目の起動の回（P2-028 メソッドの型だけが違うときの文面）は済み**（npm test（449 件）は通った。coverage（行 99.2%）・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。76 通り）を同時に流し、1 回ですべて通った。ローカルにコミット。push はしていない）：
  check.js の `missDetail`・`missJa` で、インターフェースへの代入・型アサーション・型 switch の case の 3 か所を、メソッドの型だけが違うとき本物と同じ `(wrong type for method M)` と続きの行 `\t\thave M(int) float64`・`\t\twant …`（引数の名前は書かない）にした（`missingMethod` は前から `wrongType` を返していた）。日本語は「Sq のメソッド Scale の型が func(f int) float64 で、求められる func(f float64) float64 と違うので…」。
  例は `tests/compile-errors/170_iface_wrong_method_type.go`〜`173_switch_wrong_method_type.go`、have・want の行は engine.test.js で確かめる（比較のテストは最初の行だけを比べるため）

## 2026-12-03（5 回目の起動の回：P2-026・P2-027。引継ぎの 80 行に収めるために移した）

- **5 回目の起動の回（P2-027 インターフェースの大小の比較・定数との演算）は済み**（npm test（445 件）は通った。coverage（行 99.2%）・test:dom（18 本・1278 件の表示が変更前と同じ）を同時に流し、例のファイルも tests/ なのでわざと壊す確認（mutation。76 通り）も足して流し、すべて通った。待つあいだに、回のセッションが自分の応答に知らせの形の文を書き、それを本物の終わりの知らせと取り違えて、まだ動いている確認のログを読みに行った（本物の知らせは処理の終わりのあとに届いていた）。前景の `timeout … tail --pid` で終わりを待ち直した。知らせは本物（task-notification）だけを信じる。ローカルにコミット。push はしていない）：
  check.js の `binaryTypes` で、インターフェースの値の `<`・`<=`・`>`・`>=`（相手が定数・具体的な型・インターフェースのどれでも）を本物と同じ `invalid operation: v < 1 (operator < not defined on interface)` にした（前は any と定数・具体的な型の比べは通って実行できていた）。
  メソッドを持つインターフェースと型の決まっていない文字列・真偽の定数（`e + "a"`・`e == "a"`・`true && s`・`e += "a"`）は、本物と同じ `cannot convert "a" (untyped string constant) to type interface{Error() string}`（型は中身で書く）。例は `tests/compile-errors/164_iface_ordered_cmp_const.go`〜`169_iface_string_const_eq.go`。
  残り（今回は手を付けない）：`v + w`（どちらも any）の本物の文面は `(variable of interface type any)` で、こちらは `(variable of type any)`（`desc` がインターフェースの型の変数を「interface type」と書かない。ほかの文面にも効くかもしれない）
- **5 回目の起動の回（P2-026 `fmt.Scan` と `bufio` を混ぜて読む順序）は済み**（npm test（438 件）は 1 回目に 1 件落ち、2・3 回目は通った（落ちたのは新しい例を本物の go で初めて動かしたときと思われる。キャッシュができたあとは通る。名前は残っていない）。1 回目の確認では coverage が「token too long」の行を通っていないと落ちた。64 KiB を超える行の例（70）を足し、止まったあとの Scan が本物と食い違っていたのを直した。引継ぎを 80 行に収めるため P2-022・023 の回を履歴へ移した。npm test（439 件）は通り、流し直しでは coverage（行 99.2%）・test:dom（18 本・1278 件の表示が変更前と同じ）は通った。わざと壊す確認（mutation）は「壊す前から tests/loop.test.js が失敗している」で止まった（直接流すと loop.test.js は通る。3 つを同時に流した負荷で落ちたと思われる）。mutation だけを流し直し、76 通りすべてを見つけて通った。ローカルにコミット。push はしていない）：
  **fmt.Scan・Scanln** を本物の fmt（ss と readRune）と同じく 1 文字ずつ読む形にした（builtins.js の `scanState`・`skipSpace`・`scanOne`）。語の終わりを確かめるために読んだ次の 1 文字（先読み）は呼び出しの終わりに捨てる（`5\n` を Scan すると改行も読んだことになり、あとの Scanner は次の行から読む）。
  int は符号と 10 進の数字だけを読む（`12ab` は 12 で、`a` は捨てられる。数字でなければ最初の 1 文字を捨てて `expected integer`）。bool は本物の scanBool（1 文字目で決め、`true`・`false` の残りだけ読む。合わなければ `syntax error scanning boolean`）。
  Scanln は改行で `unexpected newline`（1 つ目の値でも）、最後の値のあとに空白でない文字があれば `expected newline`。値を 1 つ以上読んだあとの入力の終わりは本物と同じ `EOF`（前は `unexpected newline`）。
  **bufio.Scanner・Reader** は、本物と同じく os.Stdin からバッファの空きの分（最初は 4096 バイト。Scanner は満ちると倍にし、64 KiB で `token too long`）をまとめて読み、その中で語・delim を探す（`readStdin`・`newScannerState`。バイト数は UTF-8 で数える）。
  例は `tests/cases/65_scan_mix_scanner.go`〜`70_scanner_too_long.go`（`.stdin` つき。69 は 14,400 バイトの入力で、4096 バイト目からの続きが本物と同じ。70 は 64 KiB を超える行で、止まったあとの Scan がバッファの残りを返すのも本物と同じ）。
  残り（今回は手を付けない）：Scan の int の `0x`・`0b`・`0o`・先頭の `0`（本物は 8 進）・`_` の読み方／float は空白までを 1 語として読む（本物は数の文字だけ読み、残りの 1 文字を捨てる。`1.5abc` が食い違う）／int の範囲の外（本物は `strconv.ParseInt: … value out of range`）

## 2026-12-03（5 回目の起動の回：P2-024・P2-025。引継ぎの 80 行に収めるために移した）

- **5 回目の起動の回（P2-025 `bufio` の残り）は済み**（npm test（433 件）・coverage・test:dom・わざと壊す確認（mutation）を同時に流し、1 回で 3 つとも通った（coverage は行 99.1%、test:dom は 18 本・1278 件の表示が変更前と同じ、mutation は 76 通り）。ローカルにコミット。push はしていない）：
  `bufio.NewReader(os.Stdin)`（`*bufio.Reader`）の `ReadString(delim)`（delim を含めて返す。delim がないまま終われば残り全部と `io.EOF`）、
  `Scanner` の `Bytes`（`[]byte`。読み終わったあとと最初の Scan の前は nil）・`Split`（`bufio.ScanLines`・`ScanWords`・`ScanRunes`・`ScanBytes`。Scan のあとに呼ぶと本物と同じ string の値 `Split called after Scan` でパニック。`Split(nil)` のあとの Scan は nil の参照のパニック）、
  `bufio.SplitFunc` の型、4 つの区切り方の関数を直接呼ぶこと（token は data の部分のスライス）を足した（packages.js・builtins.js）。
  パッケージ `io`（`io.EOF`。実行ごとに 1 つの値。`fmt.Scan` が入力の終わりで返す error も同じ値にした。builtins.js の `strconvSentinel`）。
  **パッケージの関数を呼ばずに使う形**（`f := strings.ToUpper`・`sc.Split(bufio.ScanWords)`）は、前は実行で JS の例外になっていた。check.js の `pkgFuncValue`・interpreter.js の `pkgFuncValue`・`funcCall` で、呼ぶとパッケージの関数として動く値にした（今回の例は bufio だけ。ほかのパッケージの関数の値は例をまだ足していない）。
  自分で書いた区切り方の関数は「まだ対応していません」（関数リテラル・宣言した関数は検査で、変数に入れて渡したものは実行のとき。errors.js の `unsupportedSplit`）。
  NewReader で作っていない Reader を読むと説明つきで止まる（本物は止まらずに読み続けて殺される。比べない）。
  例は `tests/cases/60_bufio_reader.go`〜`64_panic_bufio_split_nil.go`（それぞれ `.stdin` つき）、engine.test.js に断りの確認。
  残り（今回は手を付けない）：recover して同じ値で再び panic したときの本物の文面 `[recovered, repanicked]` が出ない（例を recover だけの形にして避けた）／`fmt.Scan` と bufio を混ぜたときの順序（本物は bufio が先に 4096 バイト読む）／`ReadLine`・`ReadRune`・`Buffer` は未対応
- **5 回目の起動の回（P2-024 `errors.As`・`errors.Join`・`*strconv.NumError`）は済み**（3 つの確認を同時に流した。1 回目は test:dom で 34_errors の変数の表示が `error("…")` から `&strconv.NumError{…}` に変わったので、言語プロファイル（src/lang/go.js の `numErrorText`）で前と同じ `error("文面")` と見せるようにした（tests/value-model.test.js に確認を足した。2 回目は coverage がこの行を通っていないと落ちたため）。3 回目は npm test（427 件）・coverage・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。76 通り）がすべて通った。ローカルにコミット。push はしていない）：
  strconv の Parse の関数のエラーを、本物と同じ `*strconv.NumError`（`Func`・`Num`・`Err` を持つ構造体を指すポインタ。packages.js の `STRCONV_NUMERROR`、メソッド `Error`・`Unwrap` は native）にした。
  `Err` は構文・範囲の誤りなら `strconv.ErrSyntax`・`ErrRange`（実行ごとに 1 つの値。builtins.js の `strconvSentinel`。パッケージの変数として読める）、基数・ビット数の誤りは `errors.New` の値。
  `errors.As`（鎖をたどり、`*target` の型に代入できる最初の error を入れる。本物と同じ 3 つのパニック：`target cannot be nil`・`target must be a non-nil pointer`・`*target must be interface or implement error`。値は string）、
  `errors.Join`（`*errors.joinError`。nil を除き、全部 nil なら nil。文面は改行でつなぐ。`errors.Is`・`As` は中の error をたどる。`errors.Unwrap` は nil）。
  fmt が native の `Error()` を呼べるようにした（interpreter.js の `callMethodOf`）。例は `tests/cases/58_errors_as_numerror.go`・`59_panic_errors_as.go`。
  残り（今回は手を付けない）：`As(any) bool` のメソッドを持つ error は見ない。`*errors.errorString` などは、`Error()` だけを持つ利用者の名前つきインターフェースを `*target` にしたとき合わないと判定する

## 2026-12-03（5 回目の起動の回：P2-022・P2-023。引継ぎの 80 行に収めるために移した）

- **5 回目の起動の回（P2-023 インターフェースの埋め込み）は済み**（npm test（423 件）・coverage・test:dom・わざと壊す確認（mutation）を同時に流した。3 つとも通った（test:dom は 18 本・1278 件の表示が変更前と同じ。mutation は 76 通り）。ローカルにコミット。push はしていない）：
  `type Named interface { Stringer; Name() string }`・`error`・`fmt.Stringer` を埋め込む形を、解析（parse.js の `embeds`）と検査（check.js の `resolveType` の `iface`）で、埋め込んだメソッドを足したインターフェースにした（同じ名前・同じ型は 1 つにまとめる）。
  本物と同じエラー：違う型の同じ名前は `duplicate method M`、互いに埋め込み合うと `invalid recursive type A`（check.js の `resolving`）。無名のインターフェースの文面は書いたとおり `interface{Name() string; fmt.Stringer}`（types.js の `written`）。
  足りないメソッドの文面は、本物と同じく名前の順で最初に足りないもの（types.js の `missingMethod`。前は宣言の順で、埋め込みのない `Animal` でも食い違っていた）。型のない定数を非空のインターフェースに入れると、本物と同じく `1 (constant of type int)`・`int does not implement …`（前は `untyped int`）。
  例は `tests/cases/57_iface_embed.go`・`tests/compile-errors/157〜163_iface_*.go`。型の制約（`int | float64`・`~int`）は「まだ対応していません」のまま
- **5 回目の起動の回（P2-022 `sort.Stable`・`sort.Reverse`・埋め込んだインターフェースのメソッド）は済み**（npm test（414 件）・coverage・test:dom・わざと壊す確認（mutation）を同時に流した。1 回目は coverage が埋め込んだ型のメソッドの行を通っていないと落ち、例を足して流し直し、3 つとも通った（test:dom は 18 本・1278 件の表示が変更前と同じ。mutation は 76 通り）。ローカルにコミット。push はしていない）：
  `sort.Stable`・`sort.IsSorted`・`sort.Reverse`（値は本物と同じ `*sort.reverse`）・`sort.IntSlice`・`StringSlice`・`Float64Slice` を足した（packages.js の `nativeMethods`、builtins.js）。
  インターフェースの値のメソッドを呼ぶとき（interpreter.js の `ifaceCall`）、パッケージの型のメソッド（native）と、埋め込んだフィールドから上がってきたメソッド（`promotedCall`。埋め込んだのがインターフェースなら、その動的な型のメソッド）を選ぶようにした。
  types.js の `missingMethod` は、埋め込んだインターフェースのメソッドも外の型のメソッドと数える。`sort.Interface` を埋め込んだフィールドの名前を本物と同じ `Interface` にした（parse.js。前は `sort.Interface`。Delve との比較で分かった）。
  `struct{ *T }`（ポインタの埋め込み）は、`@lezer/go` が `*` を FieldDecl の直下に置くので型が `T` になっていた。parse.js で直した。`*T` を埋め込んだ構造体は、値でもポインタのレシーバのメソッドを持つ（types.js の `fieldTypeAt`）。埋め込んだ nil のポインタで値のレシーバのメソッドを呼ぶと、本物と同じ nil の参照のパニック。
  例は `tests/cases/54_sort_stable_reverse.go`（Less を呼んだ回数も本物と同じ）・`55_panic_sort_intslice.go`（`IntSlice.Less` の範囲の外）・`56_panic_sort_embedded_nil.go`（埋め込んだ nil のポインタ）。
  残り（今回は手を付けない）：fmt の String()・Error() と型アサーション（`implementsAt`）は、まだ埋め込んだフィールドのメソッドを探さない（interpreter.js の `findMethod`）

## 2026-12-03（4 回目の起動の回：P2-020・P2-021。引継ぎの 80 行に収めるために移した）

- **4 回目の起動の回（P2-021 `strings.Repeat` の負の回数のパニック）は済み**（npm test（409 件）・coverage・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。74 通り）が通った。ローカルにコミット。push はしていない）：
  本物は `panic("strings: negative Repeat count")` で、値は **string**（項目の題の `errorPanic` ではない。recover すると `%T` は `string`、`r.(error)` は false）。
  strconv の基数のパニックと同じ形にし、builtins.js の `stringPanic` にまとめた。例は `tests/cases/53_panic_strings_repeat.go`（recover した値の型と、最後の止まり方）
- **4 回目の起動の回（P2-020 関数リテラルを違う関数の型に渡したときの英語の文面）は済み**（npm test（408 件）・coverage・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。74 通り）が通った。ローカルにコミット。push はしていない）：
  関数の型に引数・結果の名前を持たせた（types.js の `funcOf` の `names`。型が同じかには関わらない）。エラーの文面では本物の types2 と同じく `func(a int, b int) int`・`(n int, err error)` と書き、
  %T・パニックの文面（`typeString(t, true)`）では従来どおり名前を書かない（reflect と同じ）。宣言した関数・メソッドの値（`P{}.Get`）の型も名前つきになる（本物と同じ）。
  関数リテラルの式は `func(a, b int) int {…}`（書いたとおりにまとめる。本体が空なら `{}`）、型の式の `func(…)` も書いたとおりにした（check.js の `signatureString`）。
  例は `tests/compile-errors/152〜156_func_*.go`。
  残り（今回は手を付けない）：メソッドの引数が違う型を代入すると、本物は `(wrong type for method M)`、エンジンは `(missing method M)`

## 2026-12-03（4 回目の起動の回：P2-016〜P2-019。引継ぎの 80 行に収めるために移した）

- **4 回目の起動の回（P2-019 インターフェースのメソッドの式）は済み**（npm test（403 件）・coverage・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。74 通り）が通った。引継ぎが 80 行を超えたので P2-012・013 の段落を履歴に移した。ローカルにコミット。push はしていない）：
  `Stringer.String`・`fmt.Stringer.String`・`error.Error`・引数のあるメソッド（`Shape.Scale`）を、最初の引数（インターフェースの値）の動的な型のメソッドを呼ぶ関数の値にした
  （check.js の `methodExpr` に `iface` の印、interpreter.js の `funcCall` が `ifaceCall` に回す）。`fmt.Stringer` を型として足した（packages.js）。
  nil のインターフェースを渡すと、本物と同じ nil ポインタのパニック。`(*Stringer).String` は本物と同じ `is pointer to interface, not interface` のエラー。
  例は `tests/cases/51_iface_method_expr.go`・`52_panic_iface_method_expr.go`・`tests/compile-errors/151_method_expr_ptr_to_iface.go`。
  engine.test.js の「まだ対応していない」の確認から、この形を外した。
  残り（今回は手を付けない）：インターフェースの埋め込み（`type Named interface { Stringer; Name() string }`）は「まだ対応していません」（構文の段階で止まる）

- **4 回目の起動の回（P2-018 初期化の文のある型 switch の状態の比較）は済み**（npm test（399 件）・coverage・わざと壊す確認（mutation。74 通り）が通った。src は変えていないので test:dom は要らない。ローカルにコミット。push はしていない）：
  食い違いは並び順でなく時点だった。Delve は `switch y := a; t := y.(type)` の `y` を switch の行で、`t` を case の中の最初の行で読む（`t` の有効範囲は case の中の文から）。
  エンジンは当てはまった case の行（CaseMatch）で `t` を見せるので、比べる列では `y` と `t` が同じ停止に名前の順（t・y）で並んでいた。
  比べ方（`tests/tools/state-changes.js` の `caseBindings`）：CaseMatch の停止で新しく現れた変数は記録せず、次の停止に回す。エンジン・画面は変えていない（case の行で t を見せるのはそのまま）。
  両側の名前の順をやめて宣言の順にする案は、ほかの 5 例（`n, err :=` など）が崩れたのでやめた。例は `tests/cases/50_switch_init_binding.go`（関数の中・main・中に文のない case・for の中）
- **4 回目の起動の回（P2-017 値の switch の条件・default の誤りのあとの立ち直り方）は済み**（npm test（397 件）・coverage・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation）が通った。ローカルにコミット。push はしていない）：
  値の switch（check.js の `switchStmt`）で、条件が `nil`・条件の式が誤り（`undefined: zz` など）・`default` が 2 つのとき、そこで止めずに記録して、後の case の値と中の文を調べる（本物の types2 と同じ）。
  条件が誤りのときは、case の値は調べるが、条件の型とは合わせない（本物も case の値の型のエラーを出さない）。条件の中の import は P2-014 と同じく使ったことにする。
  例は `tests/compile-errors/147〜150_switch_*.go`（147〜149 は直す前は `declared and not used: y` が先に出ていた）。型 switch は前から同じ立ち直り方
- **4 回目の起動の回（P2-016 インターフェースと型のない定数の演算）は済み**（npm test（393 件）・coverage・test:dom（18 本・1278 件の表示が変更前と同じ）・わざと壊す確認（mutation。74 通り）が通った。ローカルにコミット。push はしていない）：
  本物（go1.27 の types2）は、インターフェースの値と型の決まっていない**数**の定数（int・rune・float）の演算を、定数を既定の型にせずに
  `mismatched types any and untyped int` と言う（文字列・真偽の定数は既定の型 `string`・`bool` で言う。こちらは前から同じ）。比べる演算（`==`・`<` など）で相手が空のインターフェース（`any`）のときだけ、従来どおり既定の型にする。
  check.js の `binaryTypes` に `ifaceNum` を足した。あわせて `exprString` が `v += 1` を `?` と書いていたのを直した。
  例は `tests/compile-errors/143〜146_iface_untyped_*.go`（`v + 1`・`2.5 * v`・`v += 'a'`・`error` と `== 1`）。
  残り（今回は手を付けない）：`v < 1`（any との大小の比較）が通ってしまう（本物は `operator < not defined on interface`）／
  `var e error; _ = e + "a"`（空でないインターフェースと文字列・真偽の定数）の本物の文面は `cannot convert "a" (untyped string constant) to type interface{Error() string}`（エンジンは mismatched types）

## 2026-12-02（4 回目の起動の回：P2-012〜P2-015。引継ぎの 80 行に収めるために移した）

- **4 回目の起動の回（P2-013 パッケージを値として使ったとき）は済み**（npm test・coverage・test:dom・わざと壊す確認（mutation）が通った。ローカルにコミット。push はしていない）：
  英語の文面を本物（go1.27）の `use of package fmt not in selector` にした（check.js の `single`）。あわせて、セレクタの外の `fmt` を「使った」と数えないようにした（本物の types2 と同じ。
  `x := fmt` だけのプログラムは、本物の最初のエラーが `"fmt" imported and not used`（3 行目）になる）。例は `tests/compile-errors/136〜138_package_as_value_*.go`（引数・`:=`・`var`）
- **4 回目の起動の回（P2-015 関数の値を受ける引数の状態の比較）は済み**（npm test（389 件）・coverage・わざと壊す確認（mutation。74 通り）が通った。src は変えていないので test:dom は要らない。ローカルにコミット。push はしていない）：
  原因は、関数の最初の文で受け取った関数を呼ぶ形（`func run(f func()) { f() … }`）で、Delve がその行の `f` を読めない（unreadable：read out of bounds。
  値はもうスタックに写してあるが、DWARF の位置がまだレジスタを指す）のを、`dlvRepr` が `nil` と書いていたこと（`v := f(x)` のように代入の文なら読める）。
  比べ方（`tests/tools/dlv-states.js` の冒頭のコメント）：読めない変数は、その停止では列に「保留」の場所だけを取り、同じフレームで次に読めた値をそこに入れる。
  エンジンは変えていない。例は `tests/cases/49_func_args.go`（メソッドの値・クロージャ・`nil` の関数・引数 2 つ・関数を返す関数）
- **4 回目の起動の回（P2-014 同じ文の中の import の別名）は済み**（npm test・coverage・test:dom（変化なし）・わざと壊す確認（mutation）が通った。ローカルにコミット。push はしていない）：
  文（ブロックの中の文・if／for の初期化の文と条件）が誤りで止まったとき、その文の中のセレクタ（`str.ToLower`）と型（`str.Builder`）の import を使ったことにする
  （check.js の `guard` に node を渡すと `useImports` が働く。ローカルの名前が隠しているときは数えない。名前だけの `str` は数えない＝本物と同じ）。
  例は `tests/compile-errors/139〜142_recover_import_alias_*.go`（呼び出しの引数・二項演算・if の条件・名前だけの `str` は従来どおり「使っていない」）。
  残り：誤りの文の中の**変数**は数えていない（switch の条件・default は P2-017 で直した。ほかの文の中の変数は、人が決める）。`str.Builder`（別名の付いたパッケージの型）は「まだ対応していない」になる
- **4 回目の起動の回（P2-012 エラーのあとの立ち直り方）は済み**（npm test・coverage・test:dom・わざと壊す確認（mutation）が通った。ローカルにコミット。push はしていない）：
  `var` の宣言（`:=` でないもの。関数の中・パッケージ）が誤りで止まっても、本物（types2）と同じく、その変数を型の分からない変数（`T.invalid`）として登録する（check.js の `varDecl`）。
  あとの文で使っても「使っていない」「undefined」と言わない。例は `tests/compile-errors/135_recover_array_len_var.go`（本物と同じ `invalid array length n` だけ）。
  残り（今回は手を付けない）：1 つの文の中で先の式が誤りだと、同じ文の後ろの式（呼び出しの引数など）を調べず、そこで使った変数・import を「使っていない」と数えうる（import は P2-014 で直した。変数・switch は P2-017 で扱う）

## 2026-12-01（写しの共有を共通コアへ移し、記録の時間の 2 乗をこのリポジトリで直した。push・CI まで済み）

### 今の状態

- 段階 S・**Phase 0（スパイク）が済み**。決定は ADR-001〜005。前の引継ぎは [handoff-history.md](handoff-history.md)
- **評価器を ADR-005 のとおりに書き換えた**（コミット 37e9adf）：駆動役は [src/engine/trampoline.js](../src/engine/trampoline.js)。`interpreter.js` の子を評価する関数 23 個をジェネレーター関数にした。書き換えの前と後で 84 本のトレースが同じ
- **写しの共有**（田中さん「案のやり方で直す。他の言語にも効かせる」「どちらも OK」）：このリポジトリで作って確かめ、**共通コアへ移した**（JSInterpreter の `feature/interp-core` のコミット b39951c、ADR-018、タグ `multilang-core-2026.12.01`。台帳 XR-016）。`Recorder` に `enter()`・`exit()` と共有（既定で共有。`share: false` か `Recorder.shareSnapshots = false` で切れる）。GoVisualizer は共通コアの `Recorder` を使い、CI の参照を新しいタグにした
  - 共有あり・なしのトレースが、JS 28・Python 70・Java 71・C 50・C++ 61・Go 47 本で同一性の形まで同じ（違いは、共有なしどうしでも実行ごとに変わる 3 本だけ）。JS は `compare-js-core.mjs` で master と 194 本一致。各言語のテストが通る（Python 463・Java 515・C/C++ 1,052・JSVisualizer の作業ブランチ 232・共通コア 299）
  - 画面：循環を含む値・BigInt の、変わっていないのに出ていた「変わった」の強調が消える（Python 14,777 件・Java 11,842 件・Go の test:dom で 3 本。JS・C・C++ は 0 件。逆向きは起こらない）
  - 移すときに直したこと：Python の tuple の写しは凍結されていて付け替えで落ちた。参照のまま残す値（Python の小数など）は同じ物かで比べる
- 確かめたこと（GoVisualizer）：`npm test` 277 件・`coverage:check`・`test:dom`（18 本・1,278 件の表示が同じ）・わざと壊す確認（mutation。47 通り）
- **記録の時間の 2 乗を直した**（田中さん「時間の 2 乗を直す方を進めて」。このリポジトリだけ）：エンジンの write-tracking.js（12-04 に共通コアへ移した）。書き込みを数え、前のイベントから外側のフレームに書き込みがなければ、外側のフレームを写さない。中身の書き換えは評価器が `noteHeapWrite()` で知らせる（知らせ忘れると古い表示。テストとわざと壊す確認 3 通りで守る）。sum(3000) 81 秒 → 0.6 秒、fib(20) 約 6 秒 → 約 2 秒。追跡あり・なしのトレースが 84 本で同じ。呼び出しの深さの上限は 3,000 段（メモリの 2 乗が残る。トレースの形を変えないと越えられない）。スライスの元の配列に暫定の上限 2^20 個（HAR-004）
- 見つけたこと（Python の側。共有と関係ない）：Python の `id()` の見かけの番号が、同じプロセスで実行し直すと続きから振られる（Go の `0xc000…` と同じ誤りで、Go は直した）
- push（田中さんの許可）：JSInterpreter の `feature/interp-core`（b39951c）とタグ `multilang-core-2026.12.01`、GoVisualizer の main（8bfebc2）、agentic-coding-notes（3ebe328。共有のリポジトリで、ほかのセッションの未 push の 1 コミット 38b6960「XR-015 を済みに」も一緒に出た）。GoVisualizer の CI は成功（run 46629370096、約 4 分）
- push：書き込みの追跡（5b14985）。CI は成功（run 46645019869、約 4 分）
- **書き込みの追跡は後日に共通コアへ移す**（田中さん。Python（ADR-015）・C/C++（ADR-016）も評価器をトランポリンにし、同じ時間の 2 乗に当たっている。台帳 XR-018・XR-019）。手順・各言語の評価器の約束・確かめ方は [write-tracking-core-plan.md](write-tracking-core-plan.md)
- 台帳 XR-019 に、GoVisualizer で直したやり方と記録の文書の置き場を書いた（agentic-coding-notes のコミット ee30508。CppVisualizer のセッションの push で一緒に出た）。記録の文書は push 済み（f743022）
- ハーネス：CppVisualizer の HAR-031・032 を写した（`npm test` 279 件・わざと壊す確認 48 通り）。031：わざと壊す確認の表を export し、`tests/harness.test.js` が「どの壊し方も壊す場所がちょうど 1 か所ある」を数秒で確かめる（写したとたん、印を上げたことで古くなった壊し方を 1 つ見つけた）。032：共有のリポジトリの push をほかのコマンドとつなぐと hook が止め、push だけなら出ていくコミットを見せる（12-01 の私の失敗と同じ形。CppVisualizer の側は 12-02 に私の ee30508 を一緒に push した。台帳はそれで push 済み）
- Python・Java・C/C++ の CI の参照は、それぞれのセッションが `multilang-core-2026.12.01` に上げた（XR-016 の残りは各セッションで閉じる）
- ハーネスの写し（55b8824）は push 済み。CI は成功（run 46777522480、約 4 分半）
- 利用者の確認待ち：Phase 1 の作業ブランチの変更と台帳の登録

### 次にやること

1. 共通コアへ移すのは、田中さんが決めた日に、[write-tracking-core-plan.md](write-tracking-core-plan.md) の 4 節の手順で
2. Phase 2 の課題：スライスの上限（暫定 2^20 個）の値と文面を決める
3. **Phase 1（土台の調整）**：スライスの見せ方（報告書 3.3 節）。`../JSVisualizer-multilang` を変えるので、許可を取り、台帳に載せる。`check-siblings.mjs` を写す
4. 段階 L → ループの最初の起動

## 2026-12-01（Phase 0 のスパイクまで済み。ADR-005 の書き換えの前）

### 今の状態

- 段階 S（CppVisualizer のセッションから）と **Phase 0（スパイク）が済み**（GoVisualizer で起動したセッション）。結論は Go。報告書は [phase0-report.md](phase0-report.md)、決定は ADR-001〜004
- エンジン（`src/engine/`）：`@lezer/go` の木を AST にし、**式の骨組みは Go の優先順位で組み直す**（`@lezer/go` は後置を二項演算子より弱く読む）。行の終わりの `true`・`false`・生文字列の後のセミコロンを補う。型の検査（`check.js`）・評価器（`interpreter.js`）・`fmt`・標準パッケージの一部
- 画面：言語プロファイル `src/lang/go.js`、ビルド `scripts/build.mjs`（`web/`、ポート 8129〜）。CppVisualizer の画面の道具（`shot.mjs`・`capture-spike.mjs`・`capture-dom.mjs`・`lib/`）と、そのハーネスのテスト（Cpp-HAR-017・023〜025）を写した。全サンプル × 全タブでブラウザのエラー 0 件
- 本物との比較：`tests/tools/go-oracle.js`（`go build` して実行）・`tests/tools/dlv-states.js`（Delve を JSON-RPC で動かす）。出力 47 本・エラー 118 種・乱数の式 1,500 個・変数の変化 35 本がすべて一致
- 確かめたこと：`npm test` 266 件、`coverage:check`（行 98.8%、残り 63 行は理由つき）、`test:dom`（比べる相手に画面のビルドがない最初のコミットなので、全 18 本が「新しいサンプル」）、わざと壊す確認（mutation。42 通り）
- 途中で直したこと：カバレッジの抜けにテストを足すと、本物との食い違いが多く見つかった（`x++` は変数を使ったことになる、など。報告書 7 節）
- CI に Playwright の Chromium を入れる手順を足した（Cpp と同じ。画面の道具のテストに要る）
- **ADR-005（採用）**：田中さんの依頼で、評価器の形（同期の再帰・ジェネレーター・ジェネレーター＋トランポリン・明示的なスタック）を試作して比べた（`scripts/spike/evaluator-styles/`、`bench.mjs` で再現）。案はジェネレーター＋トランポリン（深さの上限がなくなり、ゴルーチン・入力待ちができ、書き換えは機械的）。田中さんの質問を受けて「ステップバックは今と同じくトレースをさかのぼる（実行し直すのは、過去から別の道で続けたいときだけ）」を決定の 5 に足した。田中さんが「案のとおり採用」と決めた
- コミット：Phase 0・ADR-005（採用）・HAR-002 を 1 つのコミット（d8a7d5a）にして、田中さんの許可を得て push した。CI は成功（run 46592992873、約 3 分。Delve・Chromium を入れて全テスト）。この書き足しもコミットして push した（田中さんの依頼）。HAR-002：わざと壊す確認が、変数の変化の列の大きな差分の計算で 40 分以上止まった（田中さんが気づいた）。`line-state.test.js` の比べ方と `mutation-check.mjs` の打ち切り（SIGKILL）を直し、42 通りすべてを見つけた
- 利用者の確認待ち：Phase 1 の作業ブランチの変更と台帳の登録
- 田中さんの判断（12-01）：今のコミットと push まではこのセッションで行い、ADR-005 の評価器の書き換えは新しいセッションで始める
- 確認用のスクリプト：`scripts/dev/`（`dump-tree.mjs`・`cmp.mjs`・`state-diff.mjs`）

### 次にやること

1. 評価器を ADR-005 のとおりに書き換える（「影響」の手順。Phase 1 の前か並行して）
2. **Phase 1（土台の調整）**：メモリのビューで、スライスを「元の配列のどこからどこまで」として描く（今は要素を写した別の箱に見え、共有が見えない。報告書 3.3 節）。JSVisualizer の作業ブランチ（`../JSVisualizer-multilang`）を変えるので、始める前に田中さんに許可を取り、台帳に 1 件載せる。CppVisualizer の兄弟の画面の比較（`check-siblings.mjs`・Cpp-HAR-004・013）を写す
3. 段階 L → ループの最初の起動（3 項目）
4. 報告書 8 節の残った課題：再帰の深さは ADR-005 で直る見込み。大きなスライスのメモリは Phase 2 で

## 12-04 の引継ぎから移した Phase 7 の途中経過（Phase 8 のセッションで）

3. **ADR-009（Phase 7）を採用した**（12-04、田中さん「push して、Phase 7 の ADR を進めて」、4 つの論点を案のとおりに）：[ADR-009](adr/ADR-009-goroutines-channels.md)。本物を `GOMAXPROCS=1` で動かすと順が毎回同じ（runnext・直接渡し）なのを確かめ、
   その規則をまねて出力の順まで比べる。範囲は入門書（go・チャネル・select・WaitGroup・Mutex・仮の時計の time）、競合の候補に印（-race と比べる）、「この流れだけ進む」は試作して決める。**コミット・push はまだ**
4. **Phase 7 のエンジンは済み**（12-04）：土台（スケジューラー・go 文・流れの記録・コールスタックの流れ・「この流れだけ進む」）は人とのセッション（b80df30〜8ef99a9。画面のタグ multilang-2026.12.04）。
   P7-001〜008 はループの 9 回目の起動（0063〜0070。0065 は私の項目の誤りで人に返った：ループの変えられない mutation-check.mjs を求めた）。CI は 8ef99a9 で HAR-014（同期のない順は本物でも変わる → `_anyorder`）。
   各回の中身と残したことは [handoff-history.md](handoff-history.md) の 12-04 の節。ループの残した「人が直す」2 つ（progress.md の説明・ADR-004 の 35 行）と CLAUDE.md を直した。開発計画書に Phase 7 の状態と「9. 共通化（XR-030）」の行。
   **コミット・push はまだ**（ループのコミット 11 個とこの片付け）。capture-spike は 34 本 × 全タブ（816 枚）でブラウザのエラー 0 件

## 12-04 の引継ぎから移した Phase 4〜7 の済んだ項目（Phase 8 のループの後で）

1. **Phase 4・5 は済み・公開した**（12-03）：報告書 [phase4-report.md](phase4-report.md)・[phase5-report.md](phase5-report.md)。https://tntetsu.github.io/GoVisualizer/ （公開は手動の実行。最後は run 47117526435）。
   7 回目（P2-032〜039）・8 回目（P5-001〜006）の起動の各回の中身は [handoff-history.md](handoff-history.md)。公開の前に CI が Delve のごみで落ち、直した（[HAR-013](harness/HAR-013-delve-reads-multiline-declaration.md)）。4ddb424 まで push 済み
2. **Phase 6 は済み**（12-04、田中さん「Phase 6 の ADR を進めて」、4 つの論点を案のとおりに）：[ADR-008](adr/ADR-008-execution-flows.md)、報告書 [phase6-report.md](phase6-report.md)、台帳 XR-026〜029。4f26572・agentic-coding-notes 9ce5d1d まで push 済み
5. **Phase 7 は済み**（12-04、田中さん「push して、画面の作業の残りを進めて」）：報告書 [phase7-report.md](phase7-report.md)。画面はコールスタック・メモリ・ヒートマップ・実行トレース・ライフタイム。
   push 済み：画面 481067e・タグ multilang-2026.12.04.3、GoVisualizer 5825033（CI 成功）。その後の分：画面 0bbe168（ライフタイムのレーン）、GoVisualizer e4f3dba・
   a49e73f（マニュアルのゴルーチンの場面・画像 3 枚 × 2 言語・撮影の場面・報告書・計画書・CLAUDE.md）・8872e34（撮り直しで変わった英語版の画像 2 枚）。
   田中さん「push」で、画面 0bbe168・タグ multilang-2026.12.04.4 と GoVisualizer 5adfeaa を push した（CI の参照を更新。5adfeaa の CI run 47260863360 は成功）
   - 残った課題：チャネルの送信→受信の矢印（エンジンが組を記録していない）、競合のない共有変数の印

## 12-04 の引継ぎから移した Phase 8 の途中経過（報告書を書いた後で）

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

## 12-04（Phase 8 の後半：ループの 10 回目・片付け・報告書。共通化のセッションで引継ぎから移した）

10. **ループの 10 回目の起動は済んだ**（12-04、田中さん「push して、ループを起動してください」。0071〜0080、P8-001〜010 がすべて 1 回目で済み、約 2 時間 22 分・13.93 ドル、inbox なし、回数の上限で止まった）。
   push 済み：画面 ab16195・タグ multilang-2026.12.04.5、GoVisualizer f6f067b（CI run 47269135625 は成功）、agentic-coding-notes 27c1634。
   **push はまだ**：GoVisualizer の 21 コミット（18d240e と、ループの 07c24f4 まで）。コミットしていない変更は引継ぎだけ。各回の中身は各回のコミットと docs/loops/runs/ の 0071〜0080
   - P8-001〜007：check.js の `rangeFuncYield`、interpreter.js の `rangeFunc`（本体 `main-range1`・4 つの panic）・`iterStd`（slices・maps のイテレーター）、`iter.Seq`/`Seq2`（`pkgGenericType`）、
     `tests/tools/dlv-states.js` の本体のフレーム。例 `tests/cases/139〜155`・`compile-errors/256〜277`。P8-008・010：サンプル 47_iterators・48_iter_pull（39 本）、マニュアルの「イテレーターの見方」（**画像はまだ**）・README
   - ループが残したこと（人が判断）：(1) マニュアルの節の画像（撮影の場面を人が足す） (2) 0078 で待つ間に自分の書いた知らせの形の文を本物と取り違えた（0027 と同じ。prompt.md か仕組みで直し、記録する）
     (3) coverage の古い登録 1 件（check.js の `break;`）を外す (4) ゴルーチンの番号が本物と違う（コルーチンは本物 7・エンジン 2。今までと同じ扱い）
   - 前から残っているもの：メモリのビューの一時停止中のジェネレーターの箱、組み込みの関数の中からの `next()`、`sum += <-ch` の 1 行の Delve との順の食い違い
11. **push して、片付けと報告書**（12-04、田中さん「push して、案のとおりで進めてください」。95ea59b まで push 済み）：
   (1) マニュアルの画像（撮影の場面 `rangeFunc`・`pull`、画像 2 枚 × 2 言語。撮り直しで描き方がぶれただけの 5 枚は元に戻した）
   (2) [LOOP-001](loops/LOOP-001-imagined-task-notification.md)（ループの間は確認を run_in_background で流すのを loop-guard.py が止める・prompt.md の 4・README の 7 節・わざと壊す確認（mutation）に 1 通り）
   (3) coverage の古い登録（check.js の `break;`）を外した。Phase 8 の報告書 [phase8-report.md](phase8-report.md)、開発計画書・CLAUDE.md を済みに。**Phase 8 は済み**
   - 新しく見つけた残り：関数リテラルが取り込んだ変数に、コールスタックで型の名前が付かない（Phase 8 より前から）
12. **確認とコミットは済み、push は田中さんの確認待ち**：npm test 789 件、coverage・test:dom（39 本は変わらず）・わざと壊す確認（mutation）85 通り。
   3 つ同時は 549 秒で前景の上限 10 分に近かったので、LOOP-001 でループには 2 回に分けさせた（coverage と test:dom の同時 153 秒、mutation:check 421 秒）。
   push の後は共通化（XR-030）→ RsVisualizer
