# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-03。P2-001〜031 は済み。5 回目の起動の途中。4 回目の起動は 10 項目すべて済んで終わった。320488b まで push 済み）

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
    Delve の状態の比較が食い違う形 2 つ（構造体のスライスを range する前のゼロ値の変数・1 行に同じ関数を 3 回呼ぶ。どちらも例の形を変えて避けた。P2-029 で済み）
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
- P2-022〜P2-027（`sort.Stable`・インターフェースの埋め込み・`errors.As`・`bufio` の残り・`fmt.Scan` と `bufio` の順序・インターフェースの大小の比較）の回の中身は [handoff-history.md](handoff-history.md) の 2026-12-03 の節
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
