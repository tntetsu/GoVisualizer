# ADR-010: イテレーター — `range` で回す関数は入れ子の呼び出しとして、`iter.Pull` はジェネレーターの流れとして動かす

- ステータス: **採用**（2026-12-04、田中さんが 3 つの論点（本体のフレームの名前・`iter.Pull` をどこまで作るか・標準ライブラリの範囲）を案のとおりに決めた）
- 日付: 2026-12-04
- 関係：ADR-008（実行の流れ：`range` で回す関数は流れなし、`iter.Pull` はジェネレーターの流れで呼んだ側のスタックにつなげる）、ADR-009（スケジューラー・流れの記録）、ADR-007（ジェネリクス。`maps` を Phase 8 に回した）、ADR-004（本物との比べ方）
- 台帳：XR-027（画面のジェネレーターの描き方）・XR-028（Python のジェネレーター）・XR-029（JS のジェネレーター）

## 背景

開発計画書の Phase 8。記録の形と語彙は ADR-008 で決めた（`range` で回す関数は流れを足さない、`iter.Pull` はジェネレーターと同じ流れ）。
この ADR は、**どこまで対応するか**・**ループの本体をどう見せるか**・**本物とどう比べるか**を決める。

今のエンジン：`for x := range Count` は「Count は range で回せません」（本物は通る）。`iter.Seq[int]` は「パッケージの総称型はまだ対応していません」。
`slices` は Phase 5 の 9 個（Sort・Contains など）だけ、`maps`・`iter` はない。画面は流れの種類 `goroutine` だけを描く（`generator` はまだ）。

本物の Go で確かめたこと（2026-12-04、Go 1.27）：

- `range` で回す関数：ループの本体は、コンパイラーが作る関数 **`main.main-range1`** になり、イテレーターが `yield(v)` と呼ぶたびに呼ばれる。
  Delve のコールスタックは `main.main-range1`（本体）→ `main.Count.func1`（イテレーター）→ `main.main`。本体のフレームの変数は `main` の変数（`sum`・`x`）。ゴルーチンは 1 つのまま
- `break`：`yield` が `false` を返し、イテレーターが後始末をして戻る（`stopped` を出してから次の文へ）
- 本体の中の `return x * 10`：`yield` が `false` を返し、イテレーターが戻ってから、囲む関数が戻る。本体の中の `defer` は**囲む関数**の終わりに走る（`body defer 2, 1, 0` → `find defer` の順）
- 誤った使い方は実行時の panic（終了コード 2。スタックの先頭は `main.main-range1(...)`）：
  - `false` を返された後にまた `yield`：`range function continued iteration after function for loop body returned false`
  - 本体の panic をイテレーターが `recover` して続けない：`range function recovered a loop body panic and did not resume panicking`
  - ループの後に、取っておいた `yield` を呼ぶ：`range function continued iteration after whole loop exit`
- 型の誤り：`func must be func(yield func(...) bool): wrong argument count`・`yield func does not return bool`・`range over One (…) permits only one iteration variable`
- `iter.Pull`：`next()` を呼ぶと、**別のゴルーチン**（Delve の番号 7。スタックは `main.Count.func1` → `iter.Pull[…].func1` → `runtime.corostart`）が動き、
  `main` のゴルーチンは状態 `[coroutine]`（スタックは `main.main` → `iter.Pull[…].func2`（next）→ `runtime.coroswitch`）。手渡しなので同時に動くのは 1 つ
- `stop()` は、止まっているイテレーターの `yield` に `false` を返して最後まで走らせる（`stopped` が出る）。その後の `next()` はゼロ値と `false`
- `slices.Sorted(maps.Keys(m))`・`slices.Collect(seq)`・`for i, s := range slices.All(xs)` は期待どおり

## 決定（★ は田中さんが決めた所）

### 1. `range` で回す関数：流れを足さず、ループの本体を「`yield` から呼ばれる関数」として記録する

- 型の検査：`func(yield func() bool)`・`func(yield func(K) bool)`・`func(yield func(K, V) bool)`（`iter.Seq`・`iter.Seq2` を含む）を range で回せるようにし、誤りは本物と同じ文面（英語）と日本語の説明
- 実行：イテレーターを、`yield` に当たる関数の値を引数にして呼ぶ。`yield(v)` が呼ばれるたびに、ループの本体を**新しいフレーム**で評価する（変数は囲む関数のスコープを見る＝本物の `main-range1` と同じ）。
  各回の最初に今までどおり LoopBinding を記録する（「人」のステップが各回の `x :=` で止まる）
- 本体の終わり方：ふつうの終わり・`continue` → `true`。`break`・`return`・外のループへの `break`／`continue`・`goto`・panic → `false` を返し、イテレーターが戻った後に、囲む関数でその続きをする。
  本体の中の `defer` は囲む関数に積む
- 誤った使い方の 3 つの panic（本物と同じ文面。日本語の説明つき）
- ★ ループの本体のフレームの名前は、本物と同じ **`main-range1`**（囲む関数の名前＋`-range` と番号。入れ子は本物の付け方に合わせる）。関数リテラルを `main.func1` と見せている今の方針と同じで、panic の表示・Delve とも合う。
  初学者には意味が分かりにくいので、マニュアルで「for の本体が `yield` から呼ばれている」と説明する

### 2. ★ `iter.Pull`（Phase 8 で全部作る。「range の関数を先に、Pull は Python のジェネレーターと一緒に後で」の案もあった）：ジェネレーターの流れとして動かし、動いている間は呼んだ側のスタックの上につなげて見せる（ADR-008 の 2）

- `iter.Pull(seq)`・`iter.Pull2(seq)` が返す `next`・`stop`。`next()` は種類 `generator` の流れに手渡しし（切り替わりの理由 `next`）、イテレーターが `yield` で止まると戻る（理由 `yield`）
- 流れの名前は `iter.Pull: Count(3)` のように、渡したイテレーターを作った呼び出し。状態は「一時停止（`yield` の行）」「終わり」
- `stop()`：止まっていれば `yield` に `false` を返して最後まで走らせる。その後の `next()` はゼロ値と `false`
- イテレーターの中の panic は `next()` を呼んだ側に伝わる（本物と同じ）
- `stop()` を呼ばずに `main` が終わったら、止まったままの流れとして終わりに並べる（ゴルーチンのリークと同じ見せ方。本物は何も出さない）
- 画面：コールスタックのビューで、`generator` の流れが動いている間、そのフレームを `next()` を呼んだ側のスタックの上につなげて描く（つなぎ目に `next()`）。
  メモリのビューで、一時停止中のジェネレーターを箱に（止まっている行・変数）。作業ブランチ（XR-027）に足し、ほかの言語の画面が変わらないことを `check-siblings --all`

- **追記（2026-12-04、土台を作って）**：人とのセッションで次の形にした。
  - スケジューラー（trampoline.js）：`Scheduler.coro()` が種類 `generator` の流れを作る（列には入れない）。`Handoff(to, how)` を yield すると、列を通さずに相手へ切り替える（本物の `coroswitch`）。
    コルーチンが終わったら、最後に `next()` を呼んだ流れへ戻る。止まっている側の状態は、本物の Delve と同じ `waiting: coroutine`
  - 記録（write-tracking.js の `switchFlow`）：`next` のときは、ジェネレーターのフレームを呼んだ側のスタックに継ぎ足し（一番下の呼び出し地点は毎回 `next()` を呼んだ地点）、`yield` のときに切り離す。
    動いているジェネレーターの流れの欄に `joinedTo`（呼んだ流れ）と `base`（イベントの `callStack` のどこから上が自分のフレームか）。ほかのビューは、つながったスタックをそのまま描く
  - 評価器：関数の値に組み込みのジェネレーター関数（`native`）を持てるようにし、`iter.Pull`・`iter.Pull2` の `next`・`stop`・コルーチンに渡す `yield` をこれで作った（本物の iter.go と同じ動き）。
    `range` で回す関数の `yield`（P8-002）にも使える
  - 画面（作業ブランチ）：コールスタックのビューで、呼んだ側の一番上のフレームの前につなぎ目の線（`▲ next() — 上はジェネレーター、下は next() を呼んだ流れ`）を引き、呼んだ側の流れのカードは描かない
  - まだのもの：メモリのビューの一時停止中のジェネレーターの箱、組み込みの関数の中から呼んだ関数（`sort.Slice` の less など）での `next()`（今は「まだ使えません」）

### 3. ★ 標準ライブラリの範囲：入門で使うもの（`strings.SplitSeq` など Go 1.24 の Seq を足す案・最小にする案もあった）

- `iter.Seq`・`iter.Seq2`・`iter.Pull`・`iter.Pull2`、`slices` の `All`・`Values`・`Backward`・`Collect`・`Sorted`・`AppendSeq`、
  `maps` の `Keys`・`Values`・`All`・`Collect`・`Insert` と、Phase 5 から回した `Clone`・`Copy`・`DeleteFunc`・`Equal`
- `map` の順に頼る出力（`maps.Keys` をそのまま出す）は、今までどおり本物と比べない

### 4. 本物との比べ方

- 出力と終了コード：今までどおり（`tests/oracle.test.js`）。誤った使い方の panic は最初の行と終了コード
- 変数の状態：Delve の比べ方（ADR-004）で、本体のフレーム `main.main-range1` をエンジンの本体のフレームに対応させる（`frameName` の変換を足す）。
  `iter.Pull` は、Delve では別のゴルーチン（`[coroutine]`）なので、ADR-009 の流れごとの比べ方を使う（`iter.Pull[…].func1`・`runtime.corostart` のフレームは除く）

### 5. 進め方

- 人とのセッション：`iter.Pull` の土台（スケジューラーに手渡しの流れ `generator`、記録の切り替わりの理由 `next`・`yield`）と、画面のつなげる描き方（XR-027。タグ `multilang-*`）
- ループ（P8 の項目）：`range` で回す関数（型の検査・実行・本体の終わり方・`defer`・3 つの panic）、`iter.Seq`／`Seq2`（パッケージの総称型）、`iter.Pull` の残り（`stop`・panic・リーク）、
  標準ライブラリ（3）、Delve の比べ方の変換、サンプル（`47_iterators`・`48_iter_pull` など。44〜46 は Phase 7 の競合・デッドロック・リークのサンプル）、マニュアルの「イテレーターの見方」
- Python・JS のジェネレーター（XR-028・XR-029）は、Go の画面ができてから。この ADR の語彙（`generator` の流れ・`next`／`yield` の切り替わり・つなげて描く）を写す

## 影響

- このリポジトリで直す：check.js（range の関数の型・`iter`・パッケージの総称型）、interpreter.js（rangeStmt の `func`・本体のフレーム・終わり方）、trampoline.js（手渡しの流れ）、packages.js（`iter`・`slices`・`maps`）、
  `tests/tools/dlv-states.js`（`-range` のフレームの名前）
- 画面：XR-027 に、ジェネレーターの流れのつなげる描き方を追記
- マニュアル・README の「まだ使えないもの」から、イテレーターを外す

## 追記（2026-12-07）：メモリのビューのコルーチンは、HEAP の箱でなく自分のスタックの段（台帳 XR-039）

決定 2 の「一時停止中のジェネレーターを箱に」（台帳 XR-027 で作った HEAP の破線の箱）を、ゴルーチンと同じ**自分のスタックの段**に替えた（田中さんの決定。本物の Go でも、`iter.Pull` のコルーチンは別のゴルーチンのスタックで動く）。
中身は [ADR-008](ADR-008-execution-flows.md) の追記「メモリのビューのゴルーチンごとのスタック」。コールスタックのビューのつなげ方（決定 2）は変えない。
