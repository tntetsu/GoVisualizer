# 引継ぎ

次のセッションが続きをするための文書。「0. 最新」の節だけを今の状態に保つ（80 行まで。`tests/docs.test.js`）。セッションの始まりに hook が見せる。

## 0. 最新（2026-12-03。Phase 2〜4 は済み。GitHub Pages に公開した。次は P2-032〜039 と Phase 5）

### 今の状態

- **6 回目の起動は、最初の回（0032、P4-001）で人に返った**（12-03 12:35）：人のセッションが足したわざと壊す確認の壊し方が、マニュアルの `18種類のサンプルコード` を固定で持ち、
  サンプルを足すと Cpp-HAR-031 のテストが落ちた。ループは原因と直し方を inbox に書いて正しく止まった。壊し方を数・todo に依らない形に直した（HAR-011。inbox は済み。P4-001 の試した回数は 0 のまま）
- 6 回目の起動のやり直し（0033〜0048）の各回の中身は [handoff-history.md](handoff-history.md) の 2026-12-03 の節（P4-015・016 の回は各回のコミット）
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
3. **7 回目の起動**（12-03、田中さん「P2 の 8 項目で」）：`node scripts/loop.mjs --items 8 --hours 4`（P2-032〜039）。様子は `.loop/NNNN.jsonl`。終わったら結果・inbox・費用を報告し、push の許可を取る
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
4. その後：Phase 5（ジェネリクス）の ADR（人とのセッション。ループの実行中は下書きを一時ファイルに書く）

### 利用者とのやり取りで決まっていること

- push・タグの push・公開は、その回ごとに利用者の許可を取る
- 説明では `mutation:check` を「わざと壊す確認（mutation）」と両方書く
- 報告は平易な日本語で、何ができるようになったか → 確認 → 途中で直したこと → 残った課題 → 確認したいこと、の順
- start-plan.md の 6 節の 7 件（2026-12-01、田中さん「案のとおりで進めてください」）
- Phase 4〜8 では、人が介入するたびに [loops/interventions.md](loops/interventions.md) に 1 行足す（12-03）
