# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-03。Phase 2〜3 は済み。Phase 4（アプリ → 公開）の道具を写し、P4-001〜016 を進捗ファイルに足した。次はループの起動）

### 今の状態

- **6 回目の起動は、最初の回（0032、P4-001）で人に返った**（12-03 12:35）：人のセッションが足したわざと壊す確認の壊し方が、マニュアルの `18種類のサンプルコード` を固定で持ち、
  サンプルを足すと Cpp-HAR-031 のテストが落ちた。ループは原因と直し方を inbox に書いて正しく止まった。壊し方を数・todo に依らない形に直した（HAR-011。inbox は済み。P4-001 の試した回数は 0 のまま）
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
- 前の引継ぎは [handoff-history.md](handoff-history.md)。段階 S・Phase 0・1・段階 L・Phase 2〜3 は済み（開発計画の表）。ADR-001〜006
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

1. **6 回目の起動のやり直し**（12-03、田中さん「push して、同じ条件で起動し直して」）：`node scripts/loop.mjs --items 16 --hours 5`（P4-001〜016）。HAR-011 の直しまで push 済み。様子は `.loop/NNNN.jsonl`。
   終わったら、結果・inbox・費用を報告し、push の許可を取る。アプリの項目（サンプル・マニュアルの文章）の出来を見てから、P2-032〜039 に進むかを確かめる
2. Phase 4 の項目が済んだら：全サンプル × 全タブでブラウザのエラー 0 件（`node scripts/capture-spike.mjs`）、マニュアルの画像を撮り直す、Phase 4 の報告書（phase4-report.md）を書く
3. 公開の前に、リポジトリの中身を見直す（`.loop/` は .gitignore 済み。非公開の agentic-coding-notes への参照は Java・Cpp と同じ扱いでよいか）。公開・Pages の設定・ワークフローの実行は、そのたびに許可を取る

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
