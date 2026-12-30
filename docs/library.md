# go-interpreter：Go のインタープリター単体（ライブラリ・CLI）

> [English](library.en.md)

GoVisualizer のエンジンを、画面とは別に「Go のインタープリター単体」として配るもの（[ADR-012](adr/ADR-012-interpreter-library.md)）。Go のプログラムを**ブラウザだけで**実行し、実行の過程（トレース）を**式の評価の単位で**返す。自分の可視化・自動採点・学習ログの分析に組み込める。

- **ゴルーチンとチャネルを、決まった順で受け取れる**：本物の `GOMAXPROCS=1` のスケジューラーの規則をまねるので、同じプログラムはいつも同じトレースになる。どのイベントがどのゴルーチンのものか（`flow`）、各ゴルーチンが何を待っているか（`flows`）、チャネルの値をどの送信から受け取ったか（`comm`）、データ競合の候補（`races`）、デッドロック（`Deadlock`）が分かる
- **スライスの共有を箱と矢印の形で受け取れる**：スライスは元の配列の箱を指す形（`len`・`cap`・`offset`）で書き、箱の番号は実行を通して同じ。`append` が元の配列を共有したか、新しく作ったかが分かる
- 中身は GoVisualizer の画面と同じエンジン（本物の `go run` と出力・終了のしかた、Delve で変数の状態の変化を比べるテストで確かめている）。英語のエラーは `go build`・`go run` と同じ文面
- **0.x の版では、トレースの形式は変わりうる**。研究で結果を再現したいときは、版を固定した URL を使う

## 使い方

### ブラウザ

1 つの ES モジュールで、ほかに何も要らない（共通コアと `@lezer/go` を中に含めている）。

```html
<script type="module">
  import { run, createDebugger, toJSON } from 'https://tntetsu.github.io/GoVisualizer/lib/go-interpreter-0.1.7.js';

  const result = run(`package main

import "fmt"

func main() {
	x := 1 + 2*3
	fmt.Println(x)
}`);
  console.log(result.status);        // 'ok'
  console.log(result.output);        // ['7']
  console.log(result.exitCode);      // 0
  console.log(result.trace.length);  // 式の評価の単位のイベントの数
</script>
```

| URL | 中身 |
|---|---|
| `https://tntetsu.github.io/GoVisualizer/lib/go-interpreter-X.Y.Z.js` | その版（変わらない。研究にはこちら） |
| `https://tntetsu.github.io/GoVisualizer/lib/go-interpreter.js` | 出した最新の版（版を上げると中身が変わる） |
| `https://tntetsu.github.io/GoVisualizer/lib/example.html` | 最小の利用例（実行して、トレースをゴルーチンの列つきの表にする。HTML 1 枚） |

### Node

[GitHub の Release](https://github.com/tntetsu/GoVisualizer/releases)（タグ `go-interpreter-vX.Y.Z`）から `go-interpreter-X.Y.Z.js` を取ってきて import する（npm にはまだ出していない。Node 22 以上）。

```js
import { run } from './go-interpreter-0.1.7.js';
const { status, output, error } = run(source, { stdin: '3 4\n' });
```

### CLI

Release の `go-interpreter-cli-X.Y.Z.mjs`（ライブラリを中に含めた 1 ファイル）。

```bash
node go-interpreter-cli-0.1.7.mjs main.go                    # 出力を表示する
node go-interpreter-cli-0.1.7.mjs main.go input.txt          # fmt.Scan が input.txt を読む（--stdin input.txt も同じ）
node go-interpreter-cli-0.1.7.mjs main.go --trace out.json   # トレースを JSON で書く（traceToJSON の形）
```

| 選択肢 | 意味 |
|---|---|
| `--stdin FILE` | `fmt.Scan`・`bufio` が読む入力のファイル（2 つ目の引数と同じ） |
| `--lang en\|ja` | エラーメッセージの言語（既定 `en`） |
| `--max-steps N` | 記録するイベントの数の上限（既定 2,000,000） |
| `--trace FILE` | `{ version, status, output, stderr, error, exitCode, races, trace }` を JSON で書く |
| `--no-env` | `--trace` で、各イベントの変数（`env`）と型（`types`）を省く |
| `--no-flows` | `--trace` で、各イベントのゴルーチンの写し（`flows`）を省く |
| `--version` | 版を表示する |

入力のファイルを省くと、`main.stdin` があれば読む。プログラムの出力は標準出力、プログラムが標準エラー出力に書いたもの（`log`・`fmt.Fprintln(os.Stderr, …)`・`print`・`println`）・エラー・イベントの数は標準エラーに出す。英語のエラーは本物と同じ形（構文・コンパイルエラーは `./main.go:4:2: declared and not used: x`、panic は `panic: runtime error: index out of range [5] with length 3`）。終了コードは、正常に終わったらプログラムと同じ（0・`os.Exit` の引数）、panic・デッドロックは 2（本物のプログラムと同じ）、構文・コンパイルエラーと上限は 1、使い方の誤りは 2。リポジトリの中では `node scripts/run.mjs` が同じもの。

## API

約束するのは、次の export だけ。エンジンの内部（値の内部の表現・AST の中身）は約束しない。

| export | 内容 |
|---|---|
| `run(source, options?)` | 実行して結果を返す。**プログラムの誤り（構文・コンパイル・panic・デッドロック）では投げない** |
| `createDebugger(result)` | `run` の結果からステップ実行の道具を作る（エラーで止まったトレースでも作れる） |
| `toJSON(value)` | トレースの値を、JSON にできる決まった形にする（下の「値の JSON の形」） |
| `repr(value)` | 値の Go の `%v` の書き方（`[1 2 3]`・`map[a:1]`・`{1 2}`・`&{1 2}`・`<nil>`）。利用者のコード（`String()`・`Error()`）を呼ばない |
| `typeName(value)` | 値の型の名前（`[]int`・`map[string]int`・`*Point`・インターフェースの中の動的な型）。値だけでは型の決まらない数・文字列・bool・nil は `null` |
| `traceToJSON(trace, options?)` | トレース全体を JSON にできる形にする（学習ログの保存用） |
| `VERSION` | 版（`'0.1.2'`） |
| `BUILD` | 作ったときの情報 `{ version, core, coreCommit, commit, source }`（共通コアのタグとコミット、GoVisualizer のコミット） |

### run(source, options?)

`source` は 1 つのファイルの中身。`package main` と `func main()` が要る。import は標準パッケージだけ（`go.mod`・自作のパッケージ・複数のファイルは扱わない）。コマンドラインの引数（`os.Args`）は渡せない。最適化は `go run` と同じ（スライスの元の配列をスタックに置くかどうか。[ADR-011](adr/ADR-011-stack-backing-store.md)）。

| 選択肢 | 既定 | 意味 |
|---|---|---|
| `maxSteps` | 100,000 | 記録するイベントの数の上限（止まったときのトレースは、上限の近くで、少し多いことがある）。超えたら `status: 'step-limit'` で止まる（無限ループの対策） |
| `stdin` | `''` | `fmt.Scan`・`bufio.Scanner`・`bufio.Reader` が読む文字列。読んだ入力は出力に入らない（本物に標準入力をパイプで渡したときと同じ） |
| `lang` | `'en'` | エラーメッセージの言語。`'en'` は `go build`・`go run` と同じ文面、`'ja'` は初学者向けの日本語の説明 |

結果 `{ status, source, trace, output, consoleLogs, error, exitCode, stderr, races }`：

| 欄 | 内容 |
|---|---|
| `status` | `'ok'`・`'syntax-error'`（構文エラー・コンパイルエラー・まだ対応していない構文とパッケージ）・`'runtime-error'`（panic・デッドロックなど）・`'step-limit'`・`'internal-error'`（エンジンの誤り。見つけたら知らせてほしい） |
| `trace` | イベントの配列（下の「トレースの形式」）。エラーのときも止まるまでのものを返す。`syntax-error` では空 |
| `output` | 標準出力の行の配列（バイトを UTF-8 として読み、改行で分ける。最後の行が改行で終わっていなくても 1 行） |
| `consoleLogs` | 出力の断片 `{ atIndex, level, text, eol }`。`level` は標準出力が `'log'`、標準エラー出力が `'error'`（0.1.6 から。出した順に並ぶ）。`atIndex` は出力したイベントの位置 |
| `error` | `null`、または `{ type, message, line, column }`（下の表）。`panic(v)` のときだけ `value`（`panic` に渡した値の `toJSON`）も持つ。`message` は種類と行を含まない本文（文面は版で変わりうる） |
| `exitCode` | ふつうに終わったら 0、`os.Exit` の引数（0〜255）。誤りで止まったときは `null` |
| `stderr` | 標準エラー出力の行の配列（`log`・`fmt.Fprint*(os.Stderr, …)`・`os.Stderr.Write*`・`print`・`println`。panic の文面は入れない） |
| `races` | データ競合の候補 `[{ variable, write, loc, flow, prev: { write, loc, flow }, atIndex }]`（下の「ゴルーチン」） |

| 起きたこと | `status` | `error.type` | `error.message`（`'en'`） |
|---|---|---|---|
| 構文エラー | `syntax-error` | `'SyntaxError'` | go の文面（`syntax error: unexpected newline, expected { after if clause`） |
| まだ対応していない構文・パッケージ | `syntax-error` | `'Unsupported'` | `goto not supported yet`・`package "regexp" not supported yet` |
| コンパイルエラー（型の検査。使っていない変数・import を含む） | `syntax-error` | `'CompileError'` | go の文面（`declared and not used: x`・`"os" imported and not used`） |
| ランタイムの panic（`runtime.Error`） | `runtime-error` | `'RuntimeError:<種類>'`（下の表） | `panic: ` のあとの 1 行（`runtime error: index out of range [5] with length 3`） |
| `panic(v)`・標準ライブラリが投げる panic | `runtime-error` | `'Panic'` | `panic: ` のあとの文（`boom`） |
| すべてのゴルーチンが止まった | `runtime-error` | `'Deadlock'` | `fatal error: all goroutines are asleep - deadlock!` |
| ほかの fatal error | `runtime-error` | `'FatalError'` | `fatal error: sync: unlock of unlocked mutex` |
| 呼び出しが深すぎる | `runtime-error` | `'StackOverflow'` | `runtime: goroutine stack exceeds 1000000000-byte limit` |
| 実行中に見つけた「まだ対応していません」 | `runtime-error` | `'Unsupported'` | `custom io.Reader not supported yet` など |
| ステップ数の上限 | `step-limit` | `null` | `Execution stopped: exceeded the maximum of N steps` |
| エンジンの誤り | `internal-error` | `null` | JavaScript の誤りの文面 |

`error.type` が `'RuntimeError:'` で始まるか、`'Panic'`・`'Deadlock'`・`'FatalError'`・`'StackOverflow'` なら学習者のプログラムの誤り、`'Unsupported'` ならこのツールが扱えないもの（自動採点で、ツールの未対応を学習者の誤りとして数えないように分けている）。`recover` で取り出した panic は誤りにならない。ゴルーチンの中の panic もプログラム全体を止める（本物と同じ）。`error.line` は panic した行、デッドロックは最後に動いていた所の行。コンパイルエラーが複数あるときは、行の順の最初の 1 つ。`'ja'` の `message` は、初学者向けの日本語の説明（`添字 5 は範囲の外です（長さは 3 なので、使える添字は 0〜2 です）`）。

| ランタイムの panic の種類 | 起きたこと |
|---|---|
| `index` | 配列・スライス・文字列の範囲の外の添字 |
| `slice` | 範囲の外のスライス式（`s[2:9]`） |
| `nil` | nil のポインタの参照・nil の関数の呼び出し・nil のポインタで値のレシーバのメソッドを呼んだ |
| `div-zero` | 整数を 0 で割った |
| `nil-map` | nil の map への書き込み |
| `conversion` | 型アサーション（`x.(T)`）の失敗 |
| `chan` | 閉じたチャネルへの送信・2 度の `close`・nil のチャネルの `close` |
| `other` | そのほか（`make(chan T, -1)`・range-over-func の誤用など） |

分け方は、本物で `recover` した値が `runtime.Error` を満たすかと同じ。使い方の誤り（`source` が文字列でない、`lang` が違う）だけは `TypeError` を投げる。

### createDebugger(result)

`run` の結果を、前にも後ろにも 1 つずつたどる道具（トレースはもうできているので、戻るのも一瞬）。

| 操作 | 内容 |
|---|---|
| `stepIn()`・`stepBack()` | イベントを 1 つ進む・戻る |
| `stepOver()`・`stepOut()` | 今のノードの中を飛ばす・今の関数を出るまで進む |
| `humanStep()`・`humanStepBack()` | 「人」が読む単位（宣言・代入・条件・ループの各回・関数の呼び出しと戻り・`go` 文・`defer` の呼び出し）で進む・戻る。GoVisualizer の画面のステップのボタンと同じ所で止まる。止まる所は版で変わりうる |
| `continue(breakpoints)` | `[{ line: 3 }]` のような行に当たるまで進む |
| `getCurrentEvent()` | 今のイベント（終わっていれば `null`） |
| `getVariables('local' \| 'all')` | 今の変数（名前 → 値。値は `toJSON`・`repr` で読む）。**今のイベントで動いているゴルーチンのもの** |
| `getCallStack()` | 今のコールスタック。**今のイベントで動いているゴルーチンのもの**（ほかのゴルーチンは `getCurrentEvent().flows`） |
| `getConsoleOutput()` | 今までの出力の断片 |
| `isDone()` | 最後まで進んだか |
| `cursor`・`trace` | 今の位置・トレース（読むだけ） |

```js
const result = run(`package main

func main() {
	total := 0
	for i := 0; i < 3; i++ {
		total += i
	}
}`);
const dbg = createDebugger(result);
for (dbg.humanStep(); !dbg.isDone(); dbg.humanStep()) {
  console.log(dbg.getCurrentEvent().loc.line, repr(dbg.getVariables('all').total));
}
// 4 0 → 5 0 → 5 0 → 6 0 → 5 0 → …（for の条件・更新・本体の各回で止まる）
```

### repr・typeName

`repr(value)` は Go の `%v` と同じ書き方を返す（`[1 2 3]`・`map[a:1 b:2]`（キーの順）・`{1 2}`・`&{1 2}`・`<nil>`・error の値は文面）。利用者の `String()`・`Error()` は呼ばない（呼んだ結果が欲しいときは、プログラムの中で `fmt.Println` する）。配列・構造体でないものを指すポインタは見せかけのアドレス（`0xc000010000`）。

`typeName(value)` は値が型を持つときの型の名前（`'[3]int'`・`'[]int'`・`'map[string]int'`・`'Point'`・`'*Point'`・`'chan int'`・インターフェースの値は中の動的な型）。自分で宣言した型には `main.` を付けない（`%T` は `main.Point`）。**値だけでは型の決まらない数・文字列・bool・nil は `null`**（`int` と `float64`、`type Celsius float64` の値も、エンジンは同じ数で持つため）。宣言の型は `traceToJSON` の `types` で分かる。

## トレースの形式

`trace` はイベントの配列。式や文の評価を始めるとき（`enter`）と終えたとき（`exit`）に 1 つずつ記録する。各イベントは、その時点の変数の写し（スナップショット）を持つので、どの時点にも戻れる（オムニシェント・デバッグ）。

| 欄 | 内容 |
|---|---|
| `phase` | `'enter'`（評価を始める）・`'exit'`（終える） |
| `nodeType` | ノードの種類（下の表） |
| `loc`・`end` | ソースの位置 `{ line, column }`（どちらも 1 始まり。`end` は最後の文字を含む）。`end` は式のノードだけで、文では `null` |
| `depth` | ノードの入れ子の深さ |
| `callDepth` | 関数の呼び出しの深さ |
| `callStack` | コールスタック `[{ name, loc, args, callId }]`（`callId` は呼び出しごとの通し番号。同じ関数の呼び出しを区別する）。動いているゴルーチンのもの |
| `env` | 変数の写し。内側のスコープから順の、名前 → 値の配列（最後がパッケージの変数） |
| `types` | `traceToJSON` だけ：`env` に出てくる変数の宣言の型（名前 → `'int'`・`'[]int'`・`'*Node'`・`'map[string]int'`）。`int` と `float64` の違いはここで分かる |
| `value` | 評価の結果（`exit` のときだけ。値は `toJSON`・`repr` で読む） |
| `matchIdx` | 対になる `enter`／`exit` の位置 |
| `flow`・`flows`・`comm`・`races` | ゴルーチン（下の節） |

ほかの欄（`frameEnvs`・`globalBlockVars`・`flowFrames`）は画面の都合のもので、約束しない（`traceToJSON` は書かない）。

### 例：`x := 1 + 2*3`

```go
package main

func main() {
	x := 1 + 2*3
	_ = x
}
```

は、14 個のイベントになる。`1 + 2*3` は定数の式なので、本物と同じくコンパイルのときに計算し、1 つのイベントで値 `7` になる（変数を使う式 `a + b*c` は、`a`・`b*c` の評価のイベントに分かれる）。

| 位置 | phase | nodeType | value |
|---|---|---|---|
| 0 | enter | Program | |
| 1 | enter | BlockStatement（`main` の本体） | |
| 2 | enter | VariableDeclaration（`x := …`） | |
| 3 | enter | BinaryExpression（`1 + 2*3`） | |
| 4 | exit | BinaryExpression | `7` |
| 5 | exit | VariableDeclaration | |
| 6 | enter | ExpressionStatement（`_ = x`） | |
| 7 | enter | AssignmentExpression | |
| 8 | enter | Identifier（`x`） | |
| 9 | exit | Identifier | `7` |
| 10 | exit | AssignmentExpression | |
| 11 | exit | ExpressionStatement | |
| 12 | exit | BlockStatement | |
| 13 | exit | Program | |

### ノードの種類

意味が同じ構文には JavaScript（ESTree）の名前を流用し、Go 固有の構文には新しい名前を足している（[ADR-001](adr/ADR-001-parser-and-ast.md)）。

| nodeType | Go |
|---|---|
| `Program` | プログラム全体（パッケージの変数の初期化・`init` と `main` の呼び出し） |
| `BlockStatement` | `{ … }`（関数の本体も） |
| `VariableDeclaration`・`ConstDeclaration`・`TypeDeclaration` | 変数の宣言（`var x = 1`・`x := 1`）・定数の宣言・型の宣言 |
| `ExpressionStatement` | 式文（代入・`++`・関数の呼び出しの文） |
| `AssignmentExpression`・`UpdateExpression` | 代入（`=`・`+=` など）・`++`／`--` |
| `Identifier`・`Literal`・`CompositeLiteral`・`FunctionExpression` | 名前・リテラル・複合リテラル（`[]int{1, 2}`・`Point{1, 2}`）・関数リテラル |
| `BinaryExpression`・`UnaryExpression`・`LogicalExpression` | 二項演算・単項演算（`*p`・`&x`・`-x`・`!x`・`<-ch`）・`&&`／`\|\|` |
| `CallExpression`・`MemberExpression`・`SliceExpression`・`TypeAssertion` | 関数の呼び出し（型の変換も）・`s.X`／`a[i]`・`s[1:3]`・`x.(T)` |
| `IfStatement`・`SwitchStatement`・`ForStatement`・`ForOfStatement` | `if`・`switch`（型の switch も）・`for`（3 つの部分の形・条件だけ・無限）・`for range` |
| `CaseMatch` | `switch`・`select` の当てはまった `case` |
| `LoopBinding` | `for range` の各回の変数への代入 |
| `BreakStatement`・`ContinueStatement`・`ReturnStatement`・`FallthroughStatement`・`LabeledStatement` | `break`・`continue`・`return`・`fallthrough`・ラベル |
| `DeferStatement`・`DeferredCall` | `defer` 文・関数の終わりに `defer` した呼び出しを実行するところ |
| `GoStatement`・`SendStatement`・`SelectStatement` | `go` 文・チャネルへの送信（`ch <- v`）・`select` |

### ゴルーチン

ゴルーチンが 2 つ以上になってからのイベントに、次の欄が付く（ゴルーチンを使わないプログラムのトレースには付かない）。ゴルーチンは本物の `GOMAXPROCS=1` の規則で切り替わる（止まる所：チャネルで待つ・`sync` で待つ・`time.Sleep`・`runtime.Gosched()`・終わり）。`time.Sleep` は仮の時計で、本当には待たない。

| 欄 | 内容 |
|---|---|
| `flow` | 動いているゴルーチン（実行の流れ）の番号。1 が `main`。本物の `goroutine N` の数とは同じでない（本物は実行時の内部のゴルーチンも数える） |
| `flows` | すべての流れ `[{ id, name, kind, state, wait, createdAt, loc, callStack }]`。`name` は関数の名前（`main.func1`・`main.worker`）、`kind` は `'main'`・`'goroutine'`・`'generator'`（`iter.Pull`）、`state` は `'running'`・`'runnable'`・`'waiting'`・`'done'`、`wait` は待っているもの（本物の `goroutine N [chan receive]` の括弧の中の語：`'chan receive'`・`'chan send'`・`'select'`・`'sync.WaitGroup.Wait'`・`'sleep'` など）、`createdAt` は `go` 文の位置。動いている流れの `loc`・`callStack` は `null`（イベントの `loc`・`callStack` がその流れのもの） |
| `comm` | チャネルから値を受け取ったイベントに、送った流れとトレースの位置 `{ flow, step }` |
| `races` | データ競合の候補を見つけたイベントに `[{ variable, write, loc, flow, prev: { write, loc, flow } }]`（片方が書き込みで、同期（チャネル・`Mutex`・`WaitGroup`・`go` 文）による「先に起きた」の関係がない 2 つの読み書き。本物の `go run -race` と同じ考え方）。結果の `races` にも、見つけたイベントの位置 `atIndex` つきで集める |

`createDebugger` の `getCallStack()`・`getVariables()` は、今のイベントで動いているゴルーチンのもの。止まっているゴルーチンの関数の名前と引数は `flows` の `callStack` で分かる（変数は、そのゴルーチンが動いたときのイベントで読む）。データ競合は実行を止めない（`go run` と同じ。`-race` を付けた本物は報告して終了コード 66）。`flows` は流れの数 × イベントの数だけ大きくなるので、`traceToJSON(trace, { flows: false })` で省ける。

## 値の JSON の形

トレースの値はエンジンの内部の表現のままで、それは約束しない。`toJSON`・`traceToJSON` で、次の形にして読む（この形は約束する）。`toJSON` は利用者のコードを呼ばない。

| Go | JSON |
|---|---|
| 整数（`int`・`int64`・`uint8`・`byte`・`rune` など）・浮動小数点 | 数（`3`・`0.5`）。±2^53 の外の整数は `{"type": "int", "value": "9223372036854775807"}` |
| `NaN`・`+Inf`・`-Inf` | `{"type": "float", "value": "NaN"}`（`"+Inf"`・`"-Inf"`） |
| `bool` | 真偽値 |
| `string` | UTF-8 として正しければ JSON の文字列（`"héllo"`）。正しくないバイトを含むときは `{"type": "string", "bytes": [104, 255]}` |
| nil（ポインタ・スライス・map・チャネル・関数・インターフェース） | `null`（どの種類かは `types` で分かる） |
| 配列（箱） | `{"type": "array", "class": "[3]int", "id": 1, "items": [...]}` |
| スライス | `{"type": "slice", "class": "[]int", "len": 2, "cap": 4, "offset": 0, "array": 箱}`。`array` は元の配列の箱（`{"type": "array", "class": "[4]int", "id": 5, "region": "heap", "items": [...]}`。`items` は `cap` を超えた分も含む元の配列の全部）。`region` は `"heap"`、`main` の中でスタックに置く元の配列（[ADR-011](adr/ADR-011-stack-backing-store.md)）は `"stack"` |
| 構造体（箱） | `{"type": "struct", "class": "Point", "id": 2, "attrs": {"X": 1, "Y": 2}}`（埋め込んだフィールドは型の名前が欄の名前。`&Point{}` の箱は `"region": "heap"`） |
| `new(int)` などの箱 | `{"type": "cell", "class": "int", "id": 3, "region": "heap", "value": 0}` |
| map（箱） | `{"type": "map", "class": "map[string]int", "id": 4, "entries": [[key, value], ...]}`（**入れた順**。本物の `range` の順は実行のたびに違うので、エンジンが決めた順。`fmt` の出力は本物と同じくキーの順） |
| チャネル（箱） | `{"type": "chan", "class": "chan int", "id": 5, "cap": 2, "buffer": [1], "closed": false, "recvWaiting": [], "sendWaiting": [3]}`（待っている欄は、待っているゴルーチンの番号＝`flow`） |
| ポインタ | `{"type": "pointer", "to": "Point", "target": 箱, "path": ""}`（`path` は箱の中の位置の Go の書き方：`""`（箱そのもの）・`"[1]"`・`".X"`） |
| 変数を指すポインタ（`&x`、`x` が配列・構造体でない変数） | `{"type": "pointer", "to": "int", "variable": "x", "frame": 1}`（`frame` はその変数のある呼び出しの `callId`。パッケージの変数は `null`） |
| インターフェースの値 | `{"type": "interface", "dynamicType": "*Point", "value": …}`（**いつもこの形**。`value` が `null` なら「型つきの nil」で、`== nil` は `false`。nil のインターフェースそのものは `null`） |
| error の値（`errors.New`・`fmt.Errorf`） | `{"type": "error", "message": "boom"}`（`%w` で包んだものは `"wrapped"`）。インターフェースの形の `value` に入る |
| 関数の値・クロージャー・メソッドの値・呼び出す関数 | `{"type": "function", "name": "main.func1"}`（`fmt.Println` などの組み込みの関数も名前だけ。捕まえた変数は書かない） |
| 複数の戻り値（`f()` の値） | `{"type": "tuple", "items": [1, null]}` |
| 中身を見せないパッケージの型（`bufio.Scanner`・`strings.Builder` など） | 構造体の形（`attrs` はエンジンが持つ欄だけ。`sync.WaitGroup` は本物と同じ名前の `state`・`sema`） |

- **箱の `id` はエンジンの箱の番号で、実行を通して同じ**（イベントをまたいで、スライスがどの元の配列を共有しているかを追える）。箱にはいつも `id` を付け、同じイベント（`toJSON` では同じ呼び出し）の中で 2 度目からは `{"type": "ref", "id": n}` と書く
- 型の名前（`class`・`to`・`dynamicType`）は、自分で宣言した型に `main.` を付けない（`Point`・`*Point`）
- **`int` と `float64`、`byte`・`rune` と `int` は値では区別しない**（`3` は `int` の 3 にも `float64` の 3.0 にもなる）。宣言の型は `types`・`class`・`dynamicType` で分かる
- `break`・`continue` などの文のイベントには `value` を書かない

`traceToJSON(trace, { env: false, flows: false })` は各イベントの `env`・`types`・`flows` を省く。`env` を含めると、イベントの数 × 変数の量だけ大きくなる（10 万イベントなら数百 MB になりうる）。

## Known Limitations

次の例は、本物の go（go1.27.4）では通るが、このインタープリターでは扱えない（`tests/library.test.js` が、ここの例が本当に扱えないことを確かめる。扱えるようにしたら、この表から外す）。例は `main` の中に書くもの（`import`・`type`・`func` で始まるものはプログラムの `package main` のあと全体）。

### 構文・パッケージ

| 例 | もの | 結果 |
|---|---|---|
| `goto end\nend:\nprintln()` | `goto` | Unsupported |
| `x := 1i\nprintln(x)` | 複素数 | Unsupported |
| `import . "strings"\n\nfunc main() {\n\tprintln(ToUpper("a"))\n}` | `import .` | Unsupported |
| `import "strings"\n\nfunc main() {\n\tvar b strings.Builder\n\tw := b.WriteString\n\tw("x")\n}` | パッケージの型のメソッドを値として使うこと | Unsupported |
| `import _ "unicode/utf8"\n\nfunc main() {}` | `unicode/utf8`・`bytes`・`regexp`・`encoding/json`・`context`・`sync/atomic` など。使えるのは 22 個（下の「標準パッケージの数え上げ」） | Unsupported |
| `import "sync"\n\nfunc main() {\n\tvar once sync.Once\n\tonce.Do(func() {})\n}` | `sync.Once`・`sync.RWMutex`・`sync.Map` など（使えるのは `WaitGroup`・`Mutex`） | Unsupported |
| `import "io"\n\nfunc main() {\n\tvar w io.ReadWriter\n\t_ = w\n}` | `io.ReadWriter` など、使えるパッケージのまだない型（`io.Reader`・`io.Writer` は使える） | Unsupported |
| `import (\n\t"fmt"\n\t"os"\n)\n\ntype W struct{}\n\nfunc (W) Write(p []byte) (int, error) { return len(p), nil }\n\nfunc main() {\n\tfmt.Fprintln(W{}, os.Stdout == nil)\n}` | 自分で書いた `io.Writer` に書くこと（`fmt.Fprint*`・`log.New`・`log.SetOutput` の出し先は `os.Stdout`・`os.Stderr`・`*strings.Builder`。0.1.6） | Unsupported |
| `import "strings"\n\nfunc main() {\n\tbefore, _, _ := strings.Cut("a=b", "=")\n\tprintln(before)\n}` | 使えるパッケージのまだない関数・型・定数・変数・メソッド（`strings.Cut`・`math.Exp`・`slices.Replace`・`time.Now`・`fmt.Fscan`・`log.Output`・`os.Args`・`bufio.Reader` の `Peek`・`rand.NormFloat64`・v2 の `rand.ChaCha8` など。下の「標準パッケージの数え上げ」） | Unsupported |
| `import "math/rand"\n\ntype S struct{}\n\nfunc (S) Int63() int64 { return 1 }\nfunc (S) Seed(int64)    {}\n\nfunc main() {\n\tprintln(rand.New(S{}).Intn(3))\n}` | 自分で書いた `rand.Source` を `rand.New` に渡すこと（`rand.NewSource`・v2 の `rand.NewPCG` は使える。0.1.2） | Unsupported |
| `import "math/rand/v2"\n\nfunc main() {\n\tr := rand.New(rand.NewPCG(1, 2))\n\tprintln(r.N(10))\n}` | 総称のメソッド（Go 1.27 の `(*rand.Rand).N` など。パッケージの関数 `rand.N` は使える） | Unsupported |
| `c := complex(1, 2)\nprintln(real(c))` | 組み込みの関数 `complex`・`real`・`imag` | Unsupported |
| `func P[K comparable, V any](k K, v V) {}\n\nfunc main() {\n\th := P[string, int]\n\th("a", 1)\n}` | 型引数を 2 つ以上書いた総称関数を、呼び出さずに値として使うこと（1 つなら `f := Max[int]` と書ける。0.1.1） | Unsupported |
| `import "cmp"\n\nfunc main() {\n\tf := cmp.Compare[int]\n\tprintln(f(1, 2))\n}` | パッケージの総称関数を、呼び出さずに値として使うこと | Unsupported |

ほかに、ファイルの読み書き・自作のパッケージと複数のファイル・`go.mod`・`cgo`・`unsafe`・`reflect`、`select` で準備のできた `case` が複数あるときの選び方（本物は乱数。エンジンは決まった種の乱数）も扱わない。使える範囲の全体は [README](../README.md) と同じ。

### 標準パッケージの数え上げ

本物の go から標準パッケージと公開された名前を取り出し（`go list std` と `go/doc`。`tests/tools/stdnames/`）、本物で通ることを `go build` で確かめてから、このインタープリターに 1 つずつ渡して、返る答えで振り分けた（`tests/tools/library-limits.mjs`。結果は [tests/library-limits.json](../tests/library-limits.json)。go1.27.4）。

| 対象 | 本物から取る方法 | 使える | 「まだ対応していません」と言う | 「ない」と言う（文面がずれている） |
|---|---|---|---|---|
| 標準パッケージ（`internal`・`vendor` を除く 180 個） | `go list std` | 22 | 158 | — |
| 使えるパッケージの関数・型・定数・変数 | `go/doc` | 251 | 788 | 0 |
| 使えるパッケージの型のメソッド | `go/doc` | 118 | 228 | 0 |

使えるパッケージは `bufio`・`cmp`・`container/heap`・`container/list`・`errors`・`fmt`・`io`・`iter`・`log`・`maps`・`math`・`math/rand`・`math/rand/v2`・`os`・`runtime`・`slices`・`sort`・`strconv`・`strings`・`sync`・`time`・`unicode` の 22 個（どれも一部の名前だけ）。0.1.0 では、本物にある名前のうち 717 個（メソッドは 72 個）を「ない」（`undefined: strings.Cut`）と言っていた。学習者が自分の誤りだと思うので、0.1.1 で本物の名前の一覧（`src/engine/std-names.js`。`library-limits.mjs extract` が書く）をエンジンに持たせ、「まだ対応していません」と言うようにした（[ADR-012](adr/ADR-012-interpreter-library.md) の追記）。

### 実行

| 事柄 | 内容 |
|---|---|
| ゴルーチンの順 | 本物の `GOMAXPROCS=1` の規則をまねる（同じプログラムはいつも同じ順。本物を `GOMAXPROCS=1` で動かしたときと出力の順まで同じになるように比べている）。`select` で準備のできた `case` が複数あるときは、決まった種の乱数で選ぶ |
| 乱数 | `math/rand`・`math/rand/v2` は、種を決めれば（`rand.New(rand.NewSource(42))`・`rand.New(rand.NewPCG(1, 2))`）本物と同じ列。種を決めない関数（`rand.Intn` など）は、本物と同じく実行のたびに違う。`rand.Seed` は本物（Go 1.24 以降）と同じく何もしない |
| 時間 | `time.Sleep`・`time.After` は仮の時計（本当には待たない）。`time.Now` は使えない |
| map の順 | `for range` は入れた順（本物は実行のたびに違う）。`fmt` の出力はキーの順で本物と同じ |
| アドレス | 見せかけのアドレス（`%p`・panic の値のアドレスは本物と違う。実行のたびに同じ） |
| 呼び出しの深さ | 深い再帰も動くが、上限を超えると `StackOverflow`（本物はもっと深くまで動く） |
| 実行の長さ | `maxSteps`（既定 100,000 イベント）で止まる。トレースはすべてメモリに持つので、大きくすると多くのメモリを使う |
| 出力 | 標準出力のバイトを UTF-8 として読む（UTF-8 でないバイトは置き換え文字になる）。標準エラー出力（`log`・`fmt.Fprint*(os.Stderr, …)`・`print`・`println`）は `stderr`。`log` の日付と時刻は仮の時計（2009-11-10 23:00:00 UTC から。[ADR-016](adr/ADR-016-log-and-stderr.md)） |
| 実行の並行 | 実行は同期的に最後まで行う（`run` は返るまで止まる）。長い実行で画面を止めたくないときは、Web Worker の中で呼ぶ |

## 版と変更の記録

版は `0.MINOR.PATCH`。GoVisualizer の画面の公開とは別に数える。

- **MINOR**：約束した API・トレースの欄・値の JSON の形を、前と合わない形に変えたとき
- **PATCH**：形は同じで、同じプログラムのトレースの中身（止まる所・エラーの文面・新しく扱える構文）が変わるとき（共通コアを新しくしたときを含む）

古い版は直さない（バグを直したら新しい PATCH を出す）。版を固定した URL の中身は変わらない。

### 変更の記録

| 版 | 日付 | 内容 |
|---|---|---|
| 0.1.0 | 2026-12-12 | 最初の版。共通コア `multilang-core-2026.12.08` |
| 0.1.7 | 2026-12-30 | エラーなしで違う答えになっていたものを直した（台帳 XR-084）：`fmt.Printf` の `% x`・`% X`（文字列・`[]byte` のバイトの間を空白で区切る。`61 62`。前は `6162`）と、その `#`・精度（`%# x` は `0x61 0x62`、`%.2x` は先頭の 2 バイト）、文字列の 0 埋め（`%05s` は `0000a`）、`%T` が書く名前のないインターフェース型・構造体型（`interface { M(); main.m() }`・`struct { x int }`）、`%#v` の入れ子の中の nil のインターフェース（`[]error{error(nil)}`）。インターフェース型への型アサーションの panic の文面を本物と同じにした（`interface conversion: interface is nil, not main.I`・`main.T is not main.I: missing method m`）。正しいのに止まっていた `'\''`（ルーンのリテラルの中の `\'`）を読めるようにした。文字列・ルーンの `\` の後の文字が誤っているときの文面と位置を本物と同じにした（`unknown escape`。前は `syntax error: unknown escape sequence` で、位置がリテラルの先頭だった） |
| 0.1.6 | 2026-12-29 | `log`（`Print`・`Fatal`・`Panic` の 3 つずつ、`SetFlags`・`SetPrefix`・`SetOutput`、`log.New`・`log.Default` と `*log.Logger` のメソッド）、`fmt.Fprint`・`Fprintf`・`Fprintln`、`os.Stdout`・`os.Stderr`、`io.Writer` を使えるようにした（[ADR-016](adr/ADR-016-log-and-stderr.md)。台帳 XR-075）。標準エラー出力は `consoleLogs` に `level: 'error'` で入る（`print`・`println` も）。エラーなしで違う答えになっていた 2 つを直した（台帳 XR-071）：`fmt.Printf` の引数番号（`%[1]d %#[1]x`。前は `%!…` の文字列になった）と、`time.Time{}` の表示（前は `{0 0}`）。正しいのに止まっていた 4 つを直した：後で宣言する型を map のキーにする struct（内部の誤り）、添字で取り出した関数の呼び出し `s[i](x)`、`m \|= 1 << i`（`m` が `uint32`。型のない定数のシフトの型は使われる所で決まる）、定数の文字列の添字 `"-0+"[d+1]`。組み込みの `print`・`println`・`panic` の小数の書き方を Go 1.27 と同じにした（`2.5`。前は `+2.500000e+000`） |
| 0.1.5 | 2026-12-28 | `slices` の `IndexFunc`・`ContainsFunc`・`Insert`・`Delete`・`DeleteFunc`・`Compact`・`Concat`・`MaxFunc`・`MinFunc` を使えるようにした。`&s[0]` のように構造体・配列の要素を指すポインタから、`copy`・`clear`・容量の足りる `append` の書き込みが見えるようにした（前は古い値のままだった）。`slices` の関数に渡した引数の型が合わないときの文面を本物と同じにし、本物がエラーにする `slices.Contains([]any{1}, s)` を通さないようにした。負の数での切り出し（`s[n:]`）の panic の文面を本物と同じにし、文字列の `t[n:]` を通さないようにした |
| 0.1.4 | 2026-12-27 | `slices.Clone`（スライスの中身を新しい配列に写す。`nil` は `nil` のまま、容量は本物と同じ）を使えるようにした（台帳 XR-064） |
| 0.1.3 | 2026-12-12 | `container/list`（両方向の連結リスト。本物の list.go の写し。[ADR-015](adr/ADR-015-container-list.md)）を使えるようにした。パッケージの型の小文字のフィールドに、綴りが大文字だけ違うメソッドがあるとき（`l.len` と `Len`）、本物と同じく `but does have method Len` と言う。配布物の先頭のライセンスの表示に `container/list` を足した |
| 0.1.2 | 2026-12-12 | `container/heap`（[ADR-013](adr/ADR-013-container-heap.md)）と、`math/rand`・`math/rand/v2`（種を決めれば本物と同じ乱数の列。[ADR-014](adr/ADR-014-math-rand.md)）を使えるようにした。`&[]int{…}` のポインタを通した代入（`*p = append(*p, …)`）の内部エラーと、変数のない `for range X` の中身が `x[…]` で始まると構文エラーになるのを直した。行の終わりの `true`・`false`・生文字列のあとで、組み直した式（呼び出し・二項演算など）の位置が 1〜2 桁ずれていたのを直した（トレースの `loc`・`end` が変わる）。配布物の先頭に、Go の標準ライブラリから写した部分のライセンスを書いた |
| 0.1.1 | 2026-12-12 | 本物にある名前（`strings.Cut`・`os.Args`・組み込みの `complex` など）を「ない」でなく `Unsupported` にした。`f := Max[int]`（型引数を 1 つ書いた総称関数の値）を扱う（台帳 XR-055）。ゼロ値の `strconv.NumError` の `Error()` を、内部エラーでなく本物と同じ nil の参照の panic にした。誤りの文の中で読んだ変数を「使っていない」と言わない |

## 作る人へ（このリポジトリの中の手順）

- 配布物を作る：`node scripts/build-lib.mjs`（`dist/` に今のソースの `go-interpreter.js` と CLI）。サイトのビルド（`scripts/build.mjs`）も `web/lib/` に置く（手元の確認用）
- 版を出す：`src/lib/version.js` の版と、この文書の変更の記録を書き、コミットしてから `node scripts/build-lib.mjs --release`（作業ツリーがきれい・共通コアの作業ツリーが CI のタグと同じ・タグがまだない、を確かめる）。前の版との違いは `node scripts/compare-lib-release.mjs` で見る。Release の作成（タグ `go-interpreter-vX.Y.Z` に 2 つのファイル）は、田中さんの確認を取ってから
- 公開：公開のワークフローが、Pages の `lib/` を Release に出した版だけに置き換える（`scripts/lib-releases.mjs`）
- Release に出していない変更があると、`npm run doctor` が知らせる
- 標準パッケージの数え上げ：エンジンを変えたら `node tests/tools/library-limits.mjs classify`（go は要らない）、go を新しくしたら `extract`
- 計画と経緯は [library-plan.md](library-plan.md)、決定は [ADR-012](adr/ADR-012-interpreter-library.md)
