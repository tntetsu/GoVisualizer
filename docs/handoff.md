# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-03。Phase 2〜4 と P2-032〜039 は済み。GitHub Pages に公開した。ADR-007 を採用。次は Phase 5 のループ）

### 今の状態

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

1. **Phase 4 は済み**（12-03。報告書 [phase4-report.md](phase4-report.md)）。6 回目の起動の結果と人のセッションの確認（30 本 × 全タブでブラウザのエラー 0 件・マニュアルの撮り直しと通し読み）は報告書の 4 節。e4a71a7 まで push 済み
2. **公開は済み**（12-03、田中さん「全部進める」「push して、公開を進めて」）：https://tntetsu.github.io/GoVisualizer/ 。リポジトリは public、Pages は GitHub Actions、公開は手動の実行（run 47041230673）。
   最初の実行は HAR-012（文書のテストが tests/.cache/ の有無を数えた）で落ち、直して実行し直した。公開したサイトで 30 本をすべて実行し、ブラウザのエラー 0 件。
   README・報告書・開発計画書・CLAUDE.md に URL と公開を書いた（1a661f2 まで push 済み）
3. **7 回目の起動は済み**（12-03 14:23〜16:03、田中さん「P2 の 8 項目で」）：0049〜0056 で P2-032〜039 の 8 項目すべてが 1 回目で済み。inbox なし。計 10.24 ドル。
   各回の中身と残したことは [handoff-history.md](handoff-history.md) の 12-03 の節と各回のコミット。5061fa5 から f3b6ea2 まで、push はまだ（田中さんの許可を待つ）
4. **ADR-007（ジェネリクス）を採用した**（12-03、田中さんが 3 つの論点を案のとおりに）：[adr/ADR-007-generics.md](adr/ADR-007-generics.md)。見せ方は案 A（名前に型引数 `Max[int]`・変数は実際の型）。
   進捗ファイルに P5-001〜006 を足した。例の見出しは P5-001 で例のテストを足したら「利用者に見える例」に改める。106f981 まで push 済み（田中さんの許可）
5. **8 回目の起動**（12-03、田中さん「P5 の 6 項目・4 時間で」）：`node scripts/loop.mjs --items 6 --hours 4`（P5-001〜006）。終わったら結果・inbox・費用を報告し、push の許可を取る

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
