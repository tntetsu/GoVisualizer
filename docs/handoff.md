# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-02。P2-001〜011 は済み。3 回目の起動（`--items 5`、P2-008〜012）を実行中。HAR-009・台帳 XR-022 は push 済み）

### 今の状態

- 前の引継ぎは [handoff-history.md](handoff-history.md)。段階 S・Phase 0・Phase 1・段階 L は済み（開発計画の表）。ADR-001〜006。Phase 2 はループが進めている（[progress.md](progress.md)）
- 田中さんの許可（12-02「許可します」）：JSVisualizer の作業ブランチ（`../JSVisualizer-multilang`）の変更と、台帳への登録
- 3 回目の起動の回 P2-008（`strings` の残り）は済み。残り：`Title` は本物のタイトル文字（`ǆ` → `ǅ`）と違う・`EqualFold` はまれな文字で違いうる
- 3 回目の起動の回 P2-009（`strconv` の残り。新しい `src/engine/strconv.js`）は済み。残り：エラーの値の型は `*errors.errorString` のまま（本物は `*strconv.NumError`）。
  10 進の `ParseFloat(s, 32)` はまれに二重の丸めで違いうる。構造体のスライスを range する例で、Delve の状態の比較が「ループの前にゼロ値の変数が見える」で食い違う（例の形を変えて避けた）
- 3 回目の起動の回 P2-010（`bufio.Scanner`。パッケージの変数 `pkgVar`・パッケージの型のメソッド `native` の仕組み）は済み。残り：`NewScanner` は `*os.File` だけ・
  `Split`・`Bytes`・`bufio.NewReader` は未対応・1 行の上限（64KiB）は見ない・`*sc` の写しは状態を持たない・`fmt.Scan` と混ぜたときの読み込みの順序が本物と違う
- **3 回目の起動の回（P2-011 エラーを包む）は済み**（npm test・coverage・test:dom（変化なし）・わざと壊す確認（mutation）が通った。ローカルにコミット。push はしていない）：
  `fmt.Errorf` の `%w` は本物と同じく、%w が 0 個なら `*errors.errorString`・1 個なら `*fmt.wrapError`・2 個以上なら `*fmt.wrapErrors`（types.js の `WRAP_ERROR`・`WRAP_ERRORS`。
  値は `GoError` に `wrapped`／`wrappedList`）。error でない引数・nil は `%!w(int=42)`・`%!w(<nil>)`、Errorf の外の `%w` は `%!w(*fmt.wrapError=&{… 0x…})`。
  `errors.Unwrap`（`Unwrap() error` だけを見る）・`errors.Is`（比べられる target は ==・利用者の `Is(error) bool`・`Unwrap() error`・`Unwrap() []error` をたどる。本物の errors.is と同じ順）を足した。
  利用者のメソッドの形は pkgCtx の新しい `findMethod` で調べる。例は `tests/cases/48_errors_wrap.go`（本物と出力・Delve の状態が一致）。
  Delve の状態の比較は、1 行の中で `errors.Is(m, …)` を 3 回呼ぶ形で、本物の止まり方と食い違った（1 行に 1 回の呼び出しに分けて避けた）。
  残り（今回は手を付けない）：`errors.As`・`errors.Join` は未対応。`*fmt.wrapError` を `interface{ Unwrap() error }` へ型アサーションする・型 switch で調べる形は、本物と違いうる（試していない）
- 深さの上限は 1,000 段（田中さんが選んだ）。3,000 段に戻すのは XR-021（作業ブランチの呼び出しツリー）が直ってから
- **ループの起動**（記録は `docs/loops/runs/`、各回の詳しい中身は各回のコミットと記録）
  | 起動 | 回 | 項目 | 時間 | 費用 | hook が止めた |
  |---|---|---|---|---|---|
  | 1 回目（16:32〜17:23） | 0001〜0003 | P2-001 `[...]`・P2-002 メソッドの値・P2-003 import の別名 | 16〜18 分 | 計 3.26 ドル | 0 回 |
  | 2 回目（17:59〜19:45） | 0004 | P2-004 型 switch（e7ee8af） | 21 分 | 2.02 ドル | 1 回 |
  | | 0005 | P2-005 メソッドの式（9e5cbab） | 27 分（うち約 9 分は見張りの待ち。HAR-009） | 1.48 ドル | 0 回 |
  | | 0006 | P2-006 `init`（8f48f13） | 18 分 | 1.11 ドル | 0 回 |
  | | 0007 | P2-007 `sort`（a06f37f。本物の pdqsort を写し、less を呼ぶ順序も同じ） | 38 分（うち約 6 分は見張りの待ち。人が見張りを止めた） | 2.86 ドル | 1 回 |
  - 2 回目は「書き換えと `git commit` を 1 つのコマンドにしない」で 0004・0007 に 1 回ずつ止められ、同じ理由の 2 回で人に返った（決まりどおり）。
    田中さん「0007 が終わったところで止めて」と同じ所で止まった。inbox の項目は、指示を直して「済み」にした
  - **ループが見つけた**（田中さんの判断で P2-016〜022 にした）：
    (1) `any` の値と型のない定数の演算（`v + 1`）の英語の文面が本物（`mismatched types any and untyped int`）と違う。
    (2) 値の switch で default が 2 つ・条件が nil のとき、後の case を調べず `fmt` を「使っていない」と先に出す（P2-012 と同じ立ち直り方）。
    (3) 状態の比較で、同じ時点に 2 つの変数が現れると並び順が Delve と違うことがある（`switch y := a; t := y.(type)`）。
    (4) インターフェースのメソッドの式（`Stringer.String`）は未対応。(5) 関数リテラルを違う関数の型に渡したときの英語の文面が本物と違う（引数の名前つきで書く）。
    (6) `strings.Repeat` の負の回数のパニックに `runtime error:` が付く（本物は付かない。`errorPanic`）。(7) `sort.Stable`・`sort.Reverse`・埋め込んだインターフェースを `sort.Sort` から呼ぶのは未対応
  - 1 回目のループが見つけた 3 つは、田中さんの判断で P2-013〜015 にした
- **ハーネスの直し**
  - HAR-006・007・008（push 済み）：API の断りの読み分け・map の順序の例・実行中の印 `.loop/running` とログの書き足し
    （HAR-008 の 0003 の説明は誤りだった：Stop の hook ではなく、バックグラウンドの確認の知らせで続きが始まった。12-02 に直した）
  - **HAR-009**（0c84211。push 済み）：確認の終わりを待つ見張り（`while pgrep -f …`）が自分に当たって抜けず、0005 で約 9 分・0007 で約 6 分むだに待った（田中さんが「減らす方法があれば適用して」）。
    hook `command-guard.py` が待ちの条件の `pgrep -f` を止める（Monitor にも。設定の matcher を `Bash|Monitor`）。prompt.md に待ち方（`run_in_background` で知らせを待つ）と
    「書き換えと commit は別の呼び出し」を書いた。わざと壊す確認を 4 つ並べて流す（74 通りで 326 秒。前は 72 通りで約 11.5 分）。止められても作業ツリーを片付ける。
    ループのテストは本物の inbox の書き方の部分だけを使う（「まだ」があると全部落ちた）。coverage・わざと壊す確認 74 通りが通った
- 07 章（agentic-coding-notes）に 2.5 節を書いた（bd27144、push 済み）。2 回目の起動と HAR-009 はまだ書いていない
- 台帳 **XR-022**（田中さん「他の言語のプロジェクトでも有用なので台帳に」）：HAR-009 の hook の判定・わざと壊す確認を並べて流す・止められたときの片付けと、
  HAR-003（`pgrep -f` を `kill` に渡す形）を、正の CppVisualizer に戻して Java・Py に写す。agentic-coding-notes のコミット f5dfc8a（push 済み）
- ループの実行中は、人のセッションはこのリポジトリのファイルに触らない（[loops/README.md](loops/README.md) の 6 節）

### 次にやること

1. 済み：GoVisualizer は cdbb3a3 まで・台帳 XR-022（f5dfc8a）を push した（CI run 46866268720 は成功）。12-02 田中さんの判断で、2 回目のループが見つけた 7 つを P2-016〜022 にした
2. **3 回目の起動**（田中さん「次は 5 項目で起動して」）：`node scripts/loop.mjs --items 5`（P2-008〜012）。実行中はこのリポジトリのファイルに触らない（引継ぎも書かない）。
   様子は `.loop/NNNN.jsonl`。終わったら、各回の記録・inbox・費用と、HAR-009 で 1 回分の待ちが減ったか（記録の時間と claude の報告の差）を田中さんに報告し、push の許可を取る
3. 07 章に 2 回目の起動と HAR-009 を書き足す（田中さんの依頼。agentic-coding-notes の側なので、ループの実行中に書いてよい）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
