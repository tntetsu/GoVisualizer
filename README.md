# GoVisualizer

<!-- 反映済み: ADR-016 -->

> 🚀 **[Live Demo](https://tntetsu.github.io/GoVisualizer/)** — GitHub Pages でホスト中

> [English README](README.en.md)

> 📖 **使い方（利用者向けマニュアル）：[manual/manual.html](manual/manual.html)** — 画面右上の「?」ボタンからも開けます

Go のプログラムの実行過程をステップごとに可視化する、プログラミング教育用の Web アプリケーションです。JavaScript 版の [JSVisualizer](https://github.com/tntetsu/JSVisualizer)・Python 版の [PyVisualizer](https://github.com/tntetsu/PyVisualizer)・Java 版の [JavaVisualizer](https://github.com/tntetsu/JavaVisualizer)・C/C++ 版の [CppVisualizer](https://github.com/tntetsu/CppVisualizer) と同じ画面・同じ **12 種類の可視化ビュー**で、Go のプログラムを式・文・関数の呼び出しの各粒度でステップ実行できます。

![GoVisualizer の実行画面](manual/ja/screen-run.png)

ブラウザで開くだけで使えます（Go のインストールは要りません）。コードはすべてブラウザの中で実行され、サーバーには送られません。

サンプルは 34 本（JS 版の 21 本に対応するものと、Go 向けのもの）。開発の状況は[開発計画書](docs/development-plan.md)を見てください。

---

## 特徴

### スライスとポインタをメモリの図で見せる

Go の入門でいちばんつまずきやすいのは、スライスです。メモリのビューでは、スライスを **`len`・`cap`・`ptr` の 3 つのマス**で描き、`ptr` から元の配列の要素へ矢印を引き、スライスが使っている範囲を帯で示します。`s := arr[1:3]` のあと `s[0] = 20` で `arr` が変わること、`append` しても容量が足りるあいだは同じ配列を共有し、足りなくなると新しい配列に移って共有が切れることが、図で分かります（ADR-006）。`main` の中で関数の外へ出ないスライスの元の配列は、本物の Go（1.25 以降）と同じくスタック（`main` の枠の中）に描き、最初の `append` の容量も本物と同じになります（ADR-011）。

| ポインタ（`swap`） | スライス（`arr[1:3]` と `append`） | 連結リスト（`&Node{…}`） |
|---|---|---|
| ![swap の中の a・b が main の x・y を指す](manual/ja/view-memory.png) | ![スライス s の ptr が arr の 1 番の要素を指す](manual/ja/view-memory-slice.png) | ![head から Node の箱が Next でつながる](manual/ja/view-memory-heap.png) |

### Go 用に書いたインタプリタと、本物の go・Delve との比較

プログラムは、組み込みの Go のインタプリタ（JavaScript で書いたもの）で動かします。`int` は 64 ビット、型ごとの幅の整数とあふれ、ゼロ値、`float64` の表示、文字列はバイトの列（`len("あ")` は 3、`for range` はルーン）、`map`・構造体・メソッド・インターフェース・`defer`／`panic`／`recover`・`error` まで、本物の Go と同じに動きます。

正しさは、同じプログラムを本物の `go run` でも実行して比べるテストで確かめています。出力と終了のしかただけでなく、**Delve で 1 行ずつ取り出した変数の状態の変化**も比べます（[テスト](#テスト)）。

### エラー

構文エラー・コンパイルエラー（Go では使っていない変数・`import` もエラー）は、日本語では初学者向けの説明を、英語では本物の `go build`・`go run` と同じ文面を表示します。実行時の panic も本物と同じ文面です。

### ステップ実行と可視化ビュー

ステップ実行（式・人・文・関数の 4 粒度 × 前後）と 12 種類のビュー（変数・実行トレース・コールスタック・ライフタイム・メモリ・式評価・置換・制御フロー・ヒートマップ・呼び出しツリー・配列・オブジェクト）は JSVisualizer と共通です。詳しくは[マニュアル](manual/manual.html)を見てください。

## 使える Go の範囲

基本の型（整数の各型・`float64`・`string`・`rune`・`byte`・`bool`）、`:=`・`var`・`const`（`iota`）、`if`・`for`（範囲 `for` を含む）・`switch`（型 `switch` を含む）、配列とスライス（`append`・`copy`・`s[i:j]`）、`map`、構造体とメソッド（値・ポインタのレシーバ、埋め込み）、ポインタ、インターフェース（埋め込みを含む）、関数の値とクロージャ、複数の戻り値と `error`、`defer`／`panic`／`recover`、`init`、ジェネリクス（型パラメータのある関数と型、制約 `any`・`comparable`・`cmp.Ordered`・型の和。コールスタックの名前は `Max[int]`。ADR-007）、ゴルーチンとチャネル（`go`・`chan`（バッファのあり・なし）・送受信・`close`・`range`・`select`。本物を `GOMAXPROCS=1` で動かしたときと同じ順に 1 つずつ動かし、全員が待つとデッドロック。データ競合の候補も記録する。ADR-009）、イテレーター（関数を `range` で回す。本体のフレームは本物と同じ `main-range1`。ADR-010）。

標準ライブラリ：`fmt`（`Println`・`Printf`・`Sprintf`・`Errorf`・`Fprintln`・`Scan` など）、`strings`（`Builder` を含む）、`strconv`、`sort`、`errors`（`Is`・`As`・`Unwrap`・`Join`）、`bufio`（`Scanner`・`Reader`）、`os`・`io`（標準入力・`os.Stdout`・`os.Stderr`・`io.EOF`・`io.Writer`）、`log`（`Println`・`Printf`・`Fatal`・`Panic`・`SetFlags`・`SetPrefix`・`log.New` など。標準エラー出力はコンソールに赤い行で出る。日付と時刻は仮の時計）、`math`、`unicode`、`cmp`、`slices`（`Sort`・`SortFunc`・`Contains`・`Index`・`Max`・`Min`・`Reverse`・`Equal`・`Clone`・`BinarySearch`・`IndexFunc`・`ContainsFunc`・`Insert`・`Delete`・`DeleteFunc`・`Compact`・`Concat`・`MaxFunc`・`MinFunc`・`All`・`Values`・`Backward`・`Collect`・`Sorted`・`AppendSeq`）、`maps`（`Keys`・`Values`・`All`・`Collect`・`Insert`・`Clone`・`Copy`・`DeleteFunc`・`Equal`）、`iter`（`Seq`・`Seq2`・`Pull`・`Pull2`）、`sync`（`WaitGroup`・`Mutex`）、`time`（`Sleep`・`After`。仮の時計）、`runtime`（`Gosched`・`NumGoroutine`）、`container/heap`（`Init`・`Push`・`Pop`・`Remove`・`Fix`）、`container/list`（両方向の連結リスト。メモリのビューで要素が `next`・`prev` の矢印の輪になる）、`math/rand`・`math/rand/v2`（`rand.New(rand.NewSource(42))`・`rand.New(rand.NewPCG(1, 2))` のように種を決めれば、本物と同じ乱数の列。`Intn`・`IntN`・`N`・`Float64`・`Perm`・`Shuffle` など）。

まだ使えないもの：`time.Now` などの時刻・`sync.RWMutex`・`sync.Once`・`context`、型引数を 2 つ以上書いた総称関数を値として使うこと（`f := Pair[string, int]`。1 つなら `f := Max[int]` と書ける）。

## ライブラリとして使う（go-interpreter）

画面と同じエンジンを、Go のインタープリター単体としても配っている（0.x。トレースの形式は変わりうる）。ブラウザだけで Go を実行し、実行の過程（トレース）を式の評価の単位で受け取れるので、自分の可視化・自動採点・学習ログの分析に組み込める。panic・デッドロックは種類つきのエラーで返し、ゴルーチンはイベントごとにどの流れのものかを持つ。

```js
import { run, createDebugger, toJSON } from 'https://tntetsu.github.io/GoVisualizer/lib/go-interpreter-0.1.1.js';

const result = run(`package main

import "fmt"

func main() {
	a := []int{1, 2, 3}
	s := a[1:]
	fmt.Println(s[2])
}`);
result.status;   // 'runtime-error'（プログラムの誤りでは投げず、状態と error を返す）
result.error;    // { type: 'RuntimeError:index', message: 'runtime error: index out of range [2] with length 2', line: 8, column: 14 }
result.trace;    // イベントの配列（式・文の評価の始めと終わり。その時点の変数の写しを持つ）

const dbg = createDebugger(result);   // 画面と同じ「人」の単位のステップ実行
```

Node の CLI（`node go-interpreter-cli-0.1.1.mjs main.go --trace out.json`）もある。API・トレースの形式・ゴルーチン・値の JSON の形（スライスは元の配列の箱と位置）・扱えないもの（Known Limitations）・版の付け方は [docs/library.md](docs/library.md)、最小の利用例は [lib/example.html](lib/example.html)。

## 動かし方

兄弟ディレクトリに、共通コア（JSInterpreter の作業ブランチ `feature/interp-core`）と画面（JSVisualizer の作業ブランチ `feature/multilang`）が必要です。

```bash
git -C ../JSInterpreter worktree add ../JSInterpreter-core feature/interp-core
git -C ../JSVisualizer worktree add ../JSVisualizer-multilang feature/multilang
npm install
node scripts/build.mjs --serve   # http://127.0.0.1:8129/
npm run doctor                   # 開発環境の点検（go・dlv・兄弟の worktree・Chromium・hooks）
```

## テスト

```bash
npm test                 # Node 22 以降と go（1.27 以上）・dlv が必要
npm run coverage:check   # 同じテストを、src/ のどの行が通ったかの計測つきで流し、理由（tests/coverage-allowlist.json）のない抜けを一覧にする
npm run test:dom         # 画面の回帰テスト：最後のコミットと今の作業中のソースで、全サンプル × 全タブの表示を比べる
npm run mutation:check   # わざと壊す確認（mutation）：わざとエンジンやハーネスを壊して、テストが見つけるかを確かめる（手で選んだ壊し方）
```

| テスト | 内容 |
|---|---|
| `tests/oracle.test.js` | 本物の `go run` と、出力・終了コードを比べる（`map` の順序に頼る出力は比べない） |
| `tests/line-state.test.js` | 本物を Delve でステップ実行し（`tests/tools/dlv-states.js`）、変数の状態の変化の列を比べる |
| `tests/compile-errors.test.js` | 構文エラー・コンパイルエラーの最初の行と、本物の文面を比べる |
| `tests/precedence.test.js` | 乱数で作った大量の式を本物と比べる（演算子の優先順位） |
| `tests/engine.test.js`・`tests/parse.test.js` | エンジンとパーサーの単体のテスト（まだ対応していない書き方を「まだ対応していません」で止めることを含む） |
| `tests/messages-en.test.js` | エラーメッセージの英語表示に日本語が残らないこと |
| `tests/adr-examples.test.js`・`tests/value-model.test.js` | 設計の決定（ADR）の利用者に見える例、画面への値の見せ方 |
| `tests/library.test.js` | インタープリター単体の配布物を Node とブラウザで import して、約束した API・値の JSON の形・CLI・扱えないものの例を確かめる |
| `tests/ui-memory.test.js`・`tests/ui-flows.test.js`・`tests/ui-deep-recursion.test.js`・`tests/manual.test.js` | 画面のスライス・矢印、ゴルーチンの流れ（ブラウザで開く）、深い再帰、マニュアルの画像・リンク |
| `tests/harness.test.js`・`tests/docs.test.js`・`tests/loop.test.js` | ハーネス（hooks・CI）、文書、ループの起動スクリプト |

## 作り方

設計の判断と共有の土台の変更は人とのセッションで、決まった範囲を埋める作業は **ループ**（`claude -p` を進捗ファイル [docs/progress.md](docs/progress.md) の 1 項目ずつ呼ぶ起動スクリプト `scripts/loop.mjs`）で進めています。各回の記録は [docs/loops/runs/](docs/loops/runs/)、ループの仕様は [docs/loops/README.md](docs/loops/README.md)。

## ドキュメント

- [開発計画書](docs/development-plan.md)（フェーズの状況）、各フェーズの報告書（`docs/phase0-report.md`〜）
- 設計の決定：[docs/adr/](docs/adr/)
- インタープリター単体（ライブラリ・CLI）：[docs/library.md](docs/library.md)（[ADR-012](docs/adr/ADR-012-interpreter-library.md)）
- ハーネス（ルールを強制する仕組み）：[docs/harness/](docs/harness/README.md)

## ライセンス

[MIT](LICENSE)
