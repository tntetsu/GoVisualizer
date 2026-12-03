# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-03。P2-001〜025 は済み。5 回目の起動の途中。4 回目の起動は 10 項目すべて済んで終わった。320488b まで push 済み）

### 今の状態

- 前の引継ぎは [handoff-history.md](handoff-history.md)。段階 S・Phase 0・Phase 1・段階 L は済み（開発計画の表）。ADR-001〜006。Phase 2 はループが進めている（[progress.md](progress.md)）
- 田中さんの許可（12-02「許可します」）：JSVisualizer の作業ブランチ（`../JSVisualizer-multilang`）の変更と、台帳への登録
- 深さの上限は 1,000 段（田中さんが選んだ）。3,000 段に戻すのは XR-021（作業ブランチの呼び出しツリー）が直ってから
- **ループの起動**（記録は `docs/loops/runs/`、各回の中身・残したことは各回のコミットと引継ぎの履歴）
  | 起動 | 回 | 項目 | 時間 | 費用 | 止まり方 |
  |---|---|---|---|---|---|
  | 1 回目（16:32〜17:23） | 0001〜0003 | P2-001〜003 | 16〜18 分 | 計 3.26 ドル | 回数の上限 |
  | 2 回目（17:59〜19:41） | 0004〜0007 | P2-004〜007 | 18〜38 分（0005・0007 は見張りの待ちを含む。HAR-009） | 計 7.47 ドル | 人に返した（hook が同じ理由で 2 回。指示を直した） |
  | 3 回目（20:07〜21:10） | 0008〜0011 | P2-008 `strings`・P2-009 `strconv`・P2-010 `bufio.Scanner`・P2-011 エラーを包む | 12〜18 分 | 計 7.28 ドル | 田中さん「0011 が終わったところで止めて」（帰宅前に次を始めるため）。0012 の始まりで人のセッションが止めた（記録・試した回数は残らない） |
  | 4 回目（21:13〜22:51） | 0012〜0021 | P2-012〜021 | 9〜11 分（claude の報告 2〜6 分） | 計 10.15 ドル | 回数の上限（10 回）。inbox なし |
  - 4 回目の hook の止めは 0015 の 1 回で、**hook の誤判定**（`node -e` の中の正規表現 `/^(maybe|…)/` を外へのパスと読んだ。セッションはスクリプトをファイルにして続けた）
  - 3 回目は hook が止めたのが 0 回、見張りも 0 回（HAR-009 が効いた）。記録の時間と claude の報告の差は、バックグラウンドの確認（画面の回帰・わざと壊す確認 約 5 分）の時間
  - 3 回目の回が残したこと（進捗ファイルにはまだない。田中さんが戻ったら、項目にするかを確かめる）：
    `strings.Title` のタイトル文字・`EqualFold` のまれな文字／`strconv` のエラーの値の型が `*errors.errorString`（本物は `*strconv.NumError`）・`ParseFloat(s, 32)` の二重の丸め／
    `bufio`：`Split`・`Bytes`・`NewReader` は未対応、`fmt.Scan` と混ぜたときの順序が違う／`errors.As`・`errors.Join` は未対応／
    Delve の状態の比較が食い違う形 2 つ（構造体のスライスを range する前のゼロ値の変数・1 行に同じ関数を 3 回呼ぶ。どちらも例の形を変えて避けた）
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
- P2-020（関数リテラルの型の英語の文面）・P2-021（`strings.Repeat` の負の回数）の回の中身は [handoff-history.md](handoff-history.md) の 2026-12-03 の節
- P2-012（`var` の誤りのあとの立ち直り方）・P2-013（パッケージを値として使ったとき）・P2-014（同じ文の中の import の別名）・P2-015（関数の値を受ける引数の状態の比較）・P2-016（インターフェースと型のない定数の演算）・P2-017（値の switch の誤りのあとの立ち直り方）・P2-018（初期化の文のある型 switch の状態の比較）・P2-019（インターフェースのメソッドの式）の回の中身は [handoff-history.md](handoff-history.md) の 2026-12-02 の節
- **ハーネスの直し**（すべて push 済み）：HAR-006（API の断り）・007（map の順序）・008（実行中の印・ログの書き足し）・009（見張りが自分に当たる・わざと壊す確認を 4 つ並べて流す）。
  HAR-009 は台帳 XR-022 で、正の CppVisualizer に戻して Java・Py に写す。**HAR-010**（12-03。0015 の hook の誤判定：引用符の中の `>`・`|`・`;` を数えない。台帳 XR-023）はまだ push していない
- 12-03（田中さん「1、2、3 全て進めて」）：3・4 回目が残した課題を P2-023〜031 として進捗ファイルに足した。人の判断が要る「誤りの文の中の**変数**を使ったと数えるか」は項目にしていない
- 07 章（agentic-coding-notes）の 2.5 節に、最初の起動〜4 回目の起動・HAR-009・010 を書いた（3・4 回目は 12-03。push していない）
- **3 つの確認を同時に流す**（12-02 に田中さんが決め、12-03 に測った。HAR-009 の追記）：順に 507 秒、同時に 382・370 秒（約 2 分縮む。2 回とも全部通り、`web/` の共有も問題なし。
  空きメモリの最小 約 2.5 GB）。prompt.md の 4 に、`&` と `wait` で同時に流して `run_in_background` で待つ形を書いた。次の起動から効く
- ループの実行中は、人のセッションはこのリポジトリのファイルに触らない（引継ぎも書かない。[loops/README.md](loops/README.md) の 6 節）

### 次にやること

1. **5 回目の起動**（12-03、田中さん「10 項目・4 時間」）：`node scripts/loop.mjs --items 10 --hours 4`（P2-022〜031）。様子は `.loop/NNNN.jsonl`。
   終わったら、同時に流す形をループの回が使ったか・hook に止められなかったか・1 回の時間がどれだけ縮んだかを記録で見て、結果・inbox・費用を報告し、push の許可を取る
2. push：GoVisualizer は 1e2c7f6 まで、agentic-coding-notes は b7d718c まで済み
3. 07 章・XR-022 に、同時に流すことの測った値を書き足す（田中さん「書き足してください」。ループの間に agentic-coding-notes で行う）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
