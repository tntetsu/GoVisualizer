# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-02。段階 L は済み。2 回目の起動（`--items 5`、P2-004〜008）を実行中）

### 今の状態

- 前の引継ぎは [handoff-history.md](handoff-history.md)。段階 S・Phase 0・Phase 1（ADR-006 のスライスの見せ方。報告書 [phase1-report.md](phase1-report.md)）は済み。ADR-001〜006
- 田中さんの許可（12-02「許可します」）：JSVisualizer の作業ブランチ（`../JSVisualizer-multilang`）の変更と、台帳への登録
- 深さの上限は 1,000 段（田中さんが選んだ）。3,000 段に戻すのは XR-021（作業ブランチの呼び出しツリー）が直ってから
- **段階 L**：仕様書 [loops/README.md](loops/README.md)・起動スクリプト `scripts/loop.mjs`・ループの hook `.claude/hooks/loop-guard.py`・テスト `tests/loop.test.js`・進捗ファイル [progress.md](progress.md)
- **最初の起動**（12-02 16:32〜17:23。田中さんが `--items 3` を選んだ。claude を 2.1.334 に更新してもらってから）：hook の確かめの回は通り、3 回とも「済み」、hook が止めたのは 0 回、inbox は空のまま。回数の上限で止まった
  | 回 | 項目 | 時間 | 費用 | コミット |
  |---|---|---|---|---|
  | 0001 | P2-001 `[...]int{…}`（リテラルはもとから動いた。型の位置の `[...]` を本物と同じエラーに） | 16 分 | 0.77 ドル | 9f1777a |
  | 0002 | P2-002 メソッドの値（値のレシーバは写す・ポインタは覚える。nil のインターフェースはパニック） | 17 分 | 1.42 ドル | ea85e1f |
  | 0003 | P2-003 import の別名（`_` は登録しない。`.` は未対応のまま） | 18 分 | 1.07 ドル | 9ef6283 |
  - 各回の記録は `docs/loops/runs/0001〜0003.md`（記録のコミット c63e306・3d24428・114dfe1）。各回のセッションが、確認の印（coverage・test-dom・mutation）をそろえた
  - ループが見つけた（直していない）：(1) パッケージを値として使う（`fmt.Println(fmt)`）の英語の文面が本物（`use of package fmt not in selector`）と違う（`check.js` の single）。
    (2) 同じ文に別のエラーがあると、別名を「使っていない」と数える（エラーのあとの立ち直り方。P2-012 と同じ課題）。(3) Delve は関数の値の引数を関数の最初の行で `nil` と読み、
    状態の比較が食い違う（例では関数を引数に渡さずに書いた）。→ 田中さんの判断で、3 つとも進捗ファイルの P2-013〜015 にしてループに任せた
- **2 回目の起動の回（ループが書く）**：P2-004 型 switch は済み。AST は新しい型を足さず `SwitchStatement` に `typeSwitch`（binding・expression）を付け、case は `types`（`case nil` は null）。
  例 `tests/cases/35_type_switch.go`、エラー `tests/compile-errors/109〜117`（使わない v は本物どおり `v declared and not used`。インターフェースでない値・default が 2 つでも case の中を続けて調べる）。
  見つけた（直していない）：(1) `any` の値と型のない定数の演算（`v + 1`）の英語の文面が本物（`mismatched types any and untyped int`）と違う（`int` と出す）。
  (2) 値の switch で default が 2 つ・条件が nil のとき、throw するので後の case を調べず、`fmt` を「使っていない」と先に出す（P2-012 と同じ立ち直り方の課題）。
  (3) 状態の比較で、同じ時点に 2 つの変数が現れると並び順が Delve と違うことがある（`switch y := a; t := y.(type)`。例では init を代入にした）
  P2-005 メソッドの式は済み。`T.M`・`(*T).M` の検査は `check.js` の `methodExpr`（レシーバを最初の引数に足した関数の型。埋め込みのメソッドも）、
  実行は `interpreter.js` の `methodExprValue`・`methodExprRecv`（値のレシーバは写す。`(*T).M` に nil を渡すと本物と同じ `value method main.T.M called using nil *T pointer`）。
  `(*T)` を括弧の中の型として読めるように、`unary` で `*` の型の判定を `single` の前にした。例 `tests/cases/36・37`、エラー `tests/compile-errors/118〜122`。
  残した（直していない）：インターフェースのメソッドの式（`Stringer.String`）は「まだ対応していません」のまま
  P2-006 `init` 関数は済み。検査（`check.js` の `declareFunc`）は init を名前に登録しない（呼ぶ・値として使うと本物と同じ `undefined: init`。日本語は「main の前に自動で呼ばれます」）。
  引数・戻り値があると `func init must have no arguments and no return values`、パッケージの変数・定数・型の名前にすると `cannot declare init - must be func`（`initNotFunc`）。
  実行（`interpreter.js` の `runProgram`）はパッケージの変数の後、main の前に書いた順に呼ぶ。表示の名前は本物と同じ `init.0`・`init.1`（パニックの `main.init.1()`・Delve の名前とそろう）。
  例 `tests/cases/38_init.go`（クロージャ・メソッドの init・main の中の変数 init も）・`39_panic_init.go`、エラー `tests/compile-errors/123〜129`
  P2-007 `sort.Slice`・`sort.SliceStable`・`sort.Sort` は済み。並べ方は本物の Go の sort パッケージの zsortfunc.go（pdqsort・stable）を 1 行ずつ写した `src/engine/gosort.js`。
  less・Less・Swap を呼ぶ順序と回数が本物と同じ（安定でない並べ方の同じ値の並び・less の中で数えた回数・Delve の状態の比較も一致）。
  利用者の関数は、`pkgCtx` の `callFunc`・`callIfaceMethod` で入れ子に駆動して呼ぶ（ADR-005 の決定の 4。`prepareCall` から `funcCall`・`ifaceCall` を切り出した）。
  `sort.Interface` はパッケージの型として `packages.js` に置き（`isType`）、型の位置の `sort.Interface` も読める。スライスでない値は本物と同じ `reflect: call of Swapper on array Value`（runtime error: の付かないパニック。`errorPanic`）。
  例 `tests/cases/40_sort.go`・`41_panic_sort_swapper.go`・`42_sort_paths.go`（ヒープソート・breakPatterns・逆順などの道を通す）、エラー `tests/compile-errors/130・132〜134`。
  見つけた（直していない）：(1) 関数リテラルを違う関数の型に渡したときの英語の文面が本物と違う（本物は `func(a, b int) int {…}`・`func(a int, b int) int` と引数の名前つきで書く。こちらは `(func literal)`・`func(int, int) int`）。
  (2) `strings.Repeat` の負の回数のパニックに `runtime error:` が付く（本物は付かない。`errorPanic` を使えば直る）。(3) `sort.Stable`・`sort.Reverse`・埋め込んだインターフェースのメソッドを `sort.Sort` から呼ぶのは未対応
- **ハーネスの直し**（起動の前後に起きた失敗）
  - HAR-006（push 済み）：古い claude を API が断ったのを「hook が効いていない」と報告した → 読み分ける・試した回数を上げない・知らない引数で起動しない・doctor が claude の版を調べる
  - HAR-007（push 済み）：状態の比較が map を回す順序に頼って CI でたまに落ちた → AST から見つけて `_nostate` を求める。`04_maps.go` を分けた
  - HAR-008（push 済み）：ループの実行中に、引継ぎの hook が人のセッションに引継ぎを書かせようとした（書くとループの回を「人に返す」にする）・回の途中のログが見えない・
    Stop の hook で続けた回の時間を最後の区切りだけ記録した（0003 の記録の「claude の報告 14504 ms」は誤り。本当は約 1,061 秒）→ 実行中の印 `.loop/running`・ログを受け取るたびに書き足す・時間を足す。
    田中さんに「ループが終わったら、ログの書き出しも直して」と頼まれた
- ループの実行中は、人のセッションはこのリポジトリのファイルに触らない（[loops/README.md](loops/README.md) の 6 節）

### 次にやること

1. 済み：ループのコミット 6 件と HAR-008 は 6ee119e まで push（田中さんの許可。CI run 46844567132 は成功）。12-02 田中さんの判断で段階 L を「済み」にした（開発計画の表・CLAUDE.md のステータス）。
   P2-013〜015 を進捗ファイルに足した。このコミットと f8b3533 は push していない
2. **2 回目の起動**（田中さん「次は 5 項目で起動して」）：`node scripts/loop.mjs --items 5`（P2-004〜008）。実行中はこのリポジトリのファイルに触らない。様子は `tail -f .loop/NNNN.jsonl`。
   終わったら、各回の記録（`docs/loops/runs/0004〜`）・inbox・費用を田中さんに報告し、push の許可を取る
3. 07 章（agentic-coding-notes）への書き方（start-plan.md 6 節の 7）：段階 L と最初の起動が済んだので書く時期。別のリポジトリなので、田中さんの許可を取ってから

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
