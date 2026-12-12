# ADR-012: インタープリター単体の配布（go-interpreter）

- ステータス: **採用**（2026-12-12、田中さん「ADR-012 の案のとおりで実装を進めてください」。計画 [library-plan.md](../library-plan.md) の 3 節（2026-12-12 に採用）を決定の形に書いたもの）
- 日付: 2026-12-12
- 関係：計画は [library-plan.md](../library-plan.md)。言語に依存しない決めごとは PyVisualizer の [multilang-plan.md](../../../PyVisualizer/docs/multilang-plan.md) の 8 節と [ADR-019](../../../PyVisualizer/docs/adr/ADR-019-interpreter-library.md)、Java の例は JavaVisualizer の [ADR-017](../../../JavaVisualizer/docs/adr/ADR-017-interpreter-library.md)、C/C++ の例は CppVisualizer の [ADR-028](../../../CppVisualizer/docs/adr/ADR-028-interpreter-library.md)。値の表現は [ADR-002](ADR-002-values.md)、スライスは [ADR-006](ADR-006-slices-in-memory-view.md)・[ADR-011](ADR-011-stack-backing-store.md)、実行の流れは [ADR-008](ADR-008-execution-flows.md)、ゴルーチンとチャネルは [ADR-009](ADR-009-goroutines-channels.md)

## 背景

GoVisualizer のエンジン（`src/engine/`）を、画面とは別に「Go のインタープリター単体」として配る。ねらいは Python・Java・C/C++ と同じで、教育の研究者・教材の作り手が、ブラウザだけで Go のプログラムの実行過程（式の評価の単位のトレース）を受け取り、自分の可視化・自動採点・学習ログの分析に使えるようにする。Go では、ゴルーチンとチャネルを決まった順（本物の `GOMAXPROCS=1` の規則。ADR-009）で受け取れることと、スライスの元の配列の共有を箱と矢印の形で受け取れることが特に役に立つ。

言語に依存しない決めごと（multilang-plan.md の 8 節）は、そのまま使う：置き場所はこのリポジトリ・npm に出さない（Pages の `lib/` と GitHub Release）・export の名前（`run`・`createDebugger`・`toJSON`・`repr`・`typeName`・`traceToJSON`・`VERSION`・`BUILD`）・`run` は投げない・`error` は `{ type, message, line, column }`・上限とエンジンの誤りでは `error.type` が null・既定の言語は英語・`0.MINOR.PATCH`・Pages の `lib/` には Release に出した版だけ・前の Release と比べる道具・Release の作成は毎回確認。

今のエンジンをそのまま約束できない理由（[library-plan.md](../library-plan.md) の 2 節）：

- `runGo` は、構文・コンパイルエラーで `GoSyntaxError`・`GoCompileError` を、panic・デッドロックで共通コアの `ExecutionError`（中に `GoPanic`）を投げる
- トレースの値は内部の表現（`GoSlice`・`GoIface`・`GoPtr`・印 `__g` つきの配列、文字列はバイトの列、nil はどの種類も `null`。ADR-002）で、そのままでは JSON にできない
- 英語の文面は、ページで 1 つの表（上限 2,000 件）に入れて画面が引いている
- panic の種類 `kind: 'other'` に、`runtime error:` の付く panic・付かない panic・fatal error が混ざっている
- 画面の言語プロファイル（`src/lang/go.js`）は、読み込むと `BigInt.prototype.toJSON` を書き換える

## 決定

### 1. 配布物は 1 つ

- ライブラリ：`go-interpreter.js`（ES モジュール 1 つ、先頭にライセンスの表示。`@lezer/go`・共通コアを中に含める）
- CLI：`go-interpreter-cli.mjs`
- 利用例：`lib/example.html` 1 枚
- Pages：`…/GoVisualizer/lib/go-interpreter-X.Y.Z.js` と最新の写し `lib/go-interpreter.js`
- Release：タグ `go-interpreter-vX.Y.Z`

### 2. プログラムの形

`source` は 1 つのファイルの中身。`package main` と `func main()` が要る。import は標準パッケージだけ（`go.mod`・自作のパッケージ・複数のファイルは扱わない）。`os.Args` は渡せない。`stdin` は `fmt.Scan`・`bufio.Scanner`・`bufio.Reader` が読む文字列。最適化は `go run` と同じ（ADR-011 のスタックに置く元の配列を含む。切る選択肢は出さない）。

### 3. status と error

| 起きたこと | `status` | `error.type` | `error.message`（英語） |
|---|---|---|---|
| 構文エラー（字句の誤りも） | `syntax-error` | `SyntaxError` | go の文面 |
| まだ対応していない構文・パッケージ | `syntax-error` | `Unsupported` | `goto not supported yet`・`package "math/rand" not supported yet` |
| コンパイルエラー（型の検査。使っていない変数・import を含む） | `syntax-error` | `CompileError` | go の文面（`declared and not used: x`） |
| `runtime error:` の付く panic | `runtime-error` | `RuntimeError:<種類>` | `panic: ` のあとの 1 行（`runtime error: index out of range [5] with length 3`） |
| `panic(v)`・標準ライブラリが投げる panic | `runtime-error` | `Panic` | `panic: ` のあとの文（`boom`） |
| すべてのゴルーチンが止まった | `runtime-error` | `Deadlock` | `fatal error: all goroutines are asleep - deadlock!` |
| ほかの fatal error | `runtime-error` | `FatalError` | `fatal error: sync: unlock of unlocked mutex` |
| 呼び出しが深すぎる | `runtime-error` | `StackOverflow` | `runtime: goroutine stack exceeds 1000000000-byte limit` |
| 実行中に見つけた「まだ対応していません」 | `runtime-error` | `Unsupported` | `custom io.Reader not supported yet` など |
| ステップ数の上限 | `step-limit` | null | `Execution stopped: exceeded the maximum of N steps` |
| エンジンの誤り | `internal-error` | null | JS の誤りの文面 |

- `RuntimeError:<種類>` の種類：`index`・`slice`・`nil`・`div-zero`・`nil-map`・`conversion`（型アサーション）・`chan`（閉じたチャネル・nil のチャネルの `close`）・`other`。分け方は「本物の `recover` の値が `runtime.Error` を満たすか」と同じ（`runtime error:` が付くか。nil の map への書き込み・閉じたチャネルの誤りは、本物も `runtime error:` を付けないが `runtime.Error` なので、ここに入れる）
- `Panic` のときだけ、`error` に欄 `value`（`panic` に渡した値の `toJSON`）を足す。`panic(errors.New("boom"))` なら `{ "type": "interface", "dynamicType": "*errors.errorString", "value": { "type": "error", "message": "boom" } }`
- エンジンの変更：`GoPanic` の `kind: 'other'` のうち、Unlock を `fatal` に、`runtime.Error` でないもの（`sort.Slice` の `reflect: …`・`iter.Pull` の誤用）を `custom` に、nil のポインタで値のレシーバのメソッドを呼んだもの（本物は `runtime.plainError`）を `nil` に分け直す。インターフェースにメソッドがない（2 か所）は、本物でどう起きるかを実装で確かめて決める。画面の表示は変えない（`kind` は画面では使っていない。test:dom で確かめる）
- `recover` で取り出した panic は誤りでない。ゴルーチンの中の panic はプログラム全体を止める（本物と同じ）。`error.line` は panic した行。デッドロックは、最後に動いていた所の行
- `os.Exit(3)` で終わったときは `status: 'ok'`、結果の `exitCode` が 3。ふつうに終わったら 0、誤りで止まったら null（C/C++ と同じ）
- コンパイルエラーが複数あるときは、行の順の最初の 1 つ
- データ競合は誤りにしない（`go run` と同じく最後まで進む。候補は決定 7 の `races`）
- 日本語（`lang: 'ja'`）は、エンジンの説明から「構文エラー（N行目）: 」などの前置きを除いた本文
- `runtime-error`・`step-limit` でも、そこまでの `trace`・`output` を返す。`maxSteps` の既定は 100,000

### 4. 英語の文面は誤りの欄から作る

表の層は `registerEnglish` の表を引かない。構文エラー・`Unsupported`・コンパイルエラーは `go` 欄、panic は `go` 欄の 1 行目から `panic: ` を除いたもの（`[signal …]` の行と、デッドロックの待っているゴルーチンの一覧は入れない）、上限は共通コアの `[MaxSteps]` の印から表の層が作る。確かめ方：全部の題材・`tests/` の誤りになるプログラムで、表の層の英語と画面の `localizeGoError` の英語の本文が同じ。

### 5. 値の JSON の形

| Go | JSON |
|---|---|
| 整数・浮動小数点 | 数そのまま。±2^53 の外の整数は `{ "type": "int", "value": "…" }` |
| `NaN`・`+Inf`・`-Inf` | `{ "type": "float", "value": "NaN" }`（`"+Inf"`・`"-Inf"`） |
| `bool` | `true`・`false` |
| `string` | 正しい UTF-8 なら JSON の文字列。正しくないバイトを含むときは `{ "type": "string", "bytes": [104, 255] }` |
| nil（どの種類も） | `null` |
| 配列（箱） | `{ "type": "array", "class": "[3]int", "id": 1, "items": [...] }` |
| スライス | `{ "type": "slice", "class": "[]int", "len": 2, "cap": 4, "offset": 0, "array": 箱 }`。`array` は元の配列の箱で `"region": "heap"`（ADR-011 でスタックに置くものは `"stack"`） |
| 構造体（箱） | `{ "type": "struct", "class": "Point", "id": 2, "attrs": { "X": 1, "Y": 2 } }`（`&T{}`・`new(T)` の箱は `"region": "heap"`） |
| map | `{ "type": "map", "class": "map[string]int", "id": 3, "entries": [[k, v], ...] }`（入れた順） |
| ポインタ | `{ "type": "pointer", "to": "Point", "target": 箱, "path": "" }`（`path` は `""`・`"[1]"`・`".X"`） |
| 変数を指すポインタ | `{ "type": "pointer", "to": "int", "variable": "x", "frame": 1 }`（パッケージの変数は `frame: null`） |
| インターフェースの値 | `{ "type": "interface", "dynamicType": "*Point", "value": … }`（いつもこの形。`value` が null なら型つきの nil） |
| error の値 | `{ "type": "error", "message": "boom" }`（`%w` で包んだものは `"wrapped"`） |
| チャネル（箱） | `{ "type": "chan", "class": "chan int", "id": 4, "cap": 2, "buffer": [1], "closed": false, "recvWaiting": [], "sendWaiting": [3] }` |
| 関数の値・クロージャー・メソッドの値・組み込みの関数 | `{ "type": "function", "name": "main.func1" }`（捕まえた変数・JS の関数を出さない） |
| 複数の戻り値 | `{ "type": "tuple", "items": [1, null] }` |
| 中身を見せないパッケージの型（`bufio.Scanner` など） | 構造体の形（`attrs` は今のエンジンが持つ欄だけ） |

- 箱の `id` はエンジンの箱の番号で、**実行を通して同じ**。箱にはいつも付け、同じイベントで 2 度目からは `{ "type": "ref", "id": … }`
- `class`・`dynamicType`・`to` の型の書き方は画面と同じ `typeString`（自分で宣言した型に `main.` を付けない：`Point`・`*Point`。`%T` は `main.Point`）。`library.md` に書く
- `int` と `float64`、`byte`・`rune` と `int` は値では区別しない（型は `types`・`class`・`dynamicType` で）
- `toJSON` は利用者のコード（`String()`・`Error()`）を呼ばない
- 表にない値は `{ "type": "unknown" }`。**全部の題材・`tests/cases/`・誤りになるプログラムのトレースに、`unknown` と内部の漏れ（`__type__`・`__g`・JS の関数のソース・評価器の印）が出ないことを、最初からテストにする**

### 6. repr・typeName

- `repr(value)`：Go の `%v` と同じ書き方（`[1 2 3]`・`map[a:1 b:2]`（キーの順）・`{1 2}`・`&{1 2}`・`<nil>`・`boom`）。エンジンの `fmt.js` の書き方を使い、利用者の `String()`・`Error()` は呼ばない（第 2 引数はない。Python・C/C++ と同じ形）
- `typeName(value)`：型を持つ値（配列・スライス・map・構造体・チャネル・インターフェースの動的な型・error・関数）は型の名前（決定 5 と同じ書き方）。数・文字列・bool・nil は null

### 7. トレースの欄・結果の欄

- イベントの欄は 8 節の 4 と同じ。`env` を出すときは `types`（`env` にある名前 → 宣言の型）を足す
- 結果に Go の欄を 3 つ足す：`exitCode`（決定 3）・`stderr`（`print`・`println` の出力の行の配列。panic の文面は入れない）・`races`（データ競合の候補の並び：`{ variable, write, loc, flow, prev: { write, loc, flow }, atIndex }`。`atIndex` は見つけたイベントの位置）
- `output` は出力の行の配列（標準出力のバイトを UTF-8 として読み、改行で分ける）
- Go で足した `nodeType` は `library.md` の表に書く
- `frameEnvs`・`globalBlockVars`・`flowFrames` は書かない

### 8. 実行の流れ（ゴルーチン）

- 共通コアの `FlowRecorder` が書く欄をそのまま約束する（ゴルーチンが 2 つ以上になってからのイベントだけ）：
  - `flow`：動いている流れの番号（1 が `main`。本物の `goroutine N` の数とは同じでない）
  - `flows`：全部の流れ `[{ id, name, kind, state, wait, createdAt, loc, callStack }]`。`kind` は `main`・`goroutine`・`generator`（`iter.Pull`）、`state` は `running`・`runnable`・`waiting`・`done`、`wait` は本物の `goroutine N [chan send]` の括弧の中の語。動いている流れの `loc`・`callStack` は null（イベントの `loc`・`callStack` がその流れのもの）
- Go だけの欄：`comm`（チャネルから受け取ったイベントに、送った流れとトレースの位置 `{ flow, step }`）・`races`（候補を見つけたイベントに、決定 7 と同じ形の並び）
- `traceToJSON(trace, { env, flows })`：`flows: false` で `flows` を省ける（流れの数 × イベントの数の大きさになるため）。既定は書く
- `createDebugger(result)` に新しい操作は足さない。`getCallStack()`・`getVariables()` は、今のイベントの流れ（動いているゴルーチン）のもの。止まっているゴルーチンは `getCurrentEvent().flows` で読む。`stepOver`・`stepOut` は、間にほかのゴルーチンのイベントが入っても、同じ流れの対応する所まで進む（実装で確かめ、違えばこの ADR に追記する）
- 止まっているゴルーチンの変数（`flowFrames`）は 0.1.0 では約束しない。要るとわかったら MINOR で足す
- `flow`・`flows` は共通コアの形なので、JS・Python の流れ（ジェネレーター・async）も同じ形を持つ。8 節に「流れのある言語は `flows` も約束する」を足す案は、PyVisualizer の許可を取って出す

### 9. 表の層は画面の言語プロファイルを読み込まない

`src/lib/` は `src/lang/` を読み込まない。配布物を import しても `BigInt.prototype` が変わらないことをテストにする。

### 10. 比べる道具はイベントごとにハッシュへ足す

`scripts/compare-lib-release.mjs` は CppVisualizer から写す（イベントごとに `traceToJSON([ev])` をハッシュへ足す。台帳 XR-058）。ゴルーチンの多い題材（`flows` を毎回書く）で落ちないことをテストにする。

### 11. Known Limitations は本物と比べて数える

- パッケージ：`go list std`（`internal`・`vendor` を除く）を、`PACKAGES` にある・ないに振り分ける
- 使えるパッケージの公開された名前：`go doc -short` と `go doc -all <パッケージ>.<型>` で取り出し、名前ごとの小さなプログラムを本物で通ることを確かめてからエンジンに渡し、「使える」「まだ対応していません」「どちらにもない（`undefined: …` と言う）」に分ける
- 取り出す道具は `tests/tools/` に置いて手元で流し、結果は `tests/library-limits.json` に固定する。テストは、どちらにもない名前が増えていないことと、表の各行の例が本当に扱えないことを確かめる
- 調べる中で見つけたエンジンの抜けは、0.1.0 では Known Limitations に書き、直すかは田中さんに尋ねる。今わかっているもの：対応しているパッケージのまだない関数が `undefined: strings.ToValidUTF8`（コンパイルエラー）になる、`f := Max[int]` が `cannot use generic function Max without instantiation` になる（台帳 XR-055）。台帳 XR-049 の `container/heap`・XR-051 の `math/rand` はパッケージの表に書く

## Python・Java・C/C++ と変えたこと

1. `error.type` に `RuntimeError:<種類>`・`Panic`・`Deadlock`・`FatalError`（決定 3。Go の panic は値の型を問わず、デッドロックと fatal error は `recover` できない）
2. `error.value`（`Panic` のときだけ。panic の値を文面の解析なしに読める）
3. 結果に `stderr`・`races`（決定 7。C/C++ の `leaks` に当たる）
4. インターフェースの値をいつも `{type: 'interface', dynamicType, value}` で包む（決定 5。型つきの nil を区別する）
5. 正しくない UTF-8 の文字列だけ `{type: 'string', bytes}`（決定 5。Go の文字列はバイトの列）
6. スライスは元の配列の箱を指す形で、`items` を持たない（決定 5。共有が要点）
7. イベントの `flows`・`comm`・`races` を約束する（決定 8。Python は `flow` だけ）

## 利用者に見える例

例 1（デッドロック）：

```go
package main

import "fmt"

func main() {
	ch := make(chan int)
	go func() {
		v := <-ch
		fmt.Println(v)
	}()
	ch <- 1
	ch <- 2
}
```

- `run` の結果：`status` は `runtime-error`、`error` は `{ "type": "Deadlock", "message": "fatal error: all goroutines are asleep - deadlock!", "line": 12, … }`、`output` は `["1"]`、`exitCode` は null
- 7 行目の `go` 文のあとのイベントから `flow` と `flows` が付き、`flows` は `main`（`kind: 'main'`）と `main.func1`（`kind: 'goroutine'`）の 2 つ。`v := <-ch` のイベントに `comm`（送った流れ 1）
- `createDebugger` で進めると、`getCallStack()` はその時に動いているゴルーチンのコールスタックを返す

例 2（スライスの共有）：

```go
package main

import "fmt"

func main() {
	a := make([]int, 2, 4)
	b := append(a, 7)
	b[0] = 9
	fmt.Println(a, b, len(b), cap(b))
}
```

- `output` は `["[9 0] [9 0 7] 3 4"]`
- 9 行目のイベントの `env` で、`a` は `{ "type": "slice", "class": "[]int", "len": 2, "cap": 4, "offset": 0, "array": { "type": "array", "class": "[4]int", "id": 1, "region": "heap", "items": [9, 0, 7, 0] } }`、`b` は同じ箱を指す `{ …, "len": 3, "array": { "type": "ref", "id": 1 } }`。`types` は `{ "a": "[]int", "b": "[]int" }`
- 表示されない：`"type": "unknown"`・`__type__`・`__g`

例 3（型つきの nil と panic の値）：

```go
package main

import (
	"errors"
	"fmt"
)

type Point struct{ X, Y int }

func main() {
	var p *Point
	var i any = p
	q := &Point{1, 2}
	fmt.Println(i == nil, q.X)
	panic(errors.New("boom"))
}
```

- `output` は `["false 1"]`。15 行目の前のイベントで、`i` は `{ "type": "interface", "dynamicType": "*Point", "value": null }`、`p` は `null`、`q` は `{ "type": "pointer", "to": "Point", "target": { "type": "struct", "class": "Point", "id": 1, "region": "heap", "attrs": { "X": 1, "Y": 2 } }, "path": "" }`
- `error` は `{ "type": "Panic", "message": "boom", "line": 15, "value": { "type": "interface", "dynamicType": "*errors.errorString", "value": { "type": "error", "message": "boom" } }, … }`
- `repr` は `i` に `<nil>`、`q` に `&{1 2}`。`typeName` は `i` に `*Point`、`p` に null

同じ例を `tests/adr-examples.test.js`（「ADR-012 例 1〜3」）と `tests/library.test.js` に置く（実装の前に、まだ表の層がないので失敗することを確かめる）。箱の番号は例で、同じ箱はどのイベントでも同じ番号。

## 影響

- エンジンの変更は小さい：`GoPanic` の `kind` の分け直し（決定 3）。評価器・型の検査の振る舞いは変えない（`npm run test:dom` で画面が変わらないことを確かめる）
- 足すもの：`src/lib/`（表の層・値の JSON・版）、`scripts/build-lib.mjs`・`lib-releases.mjs`・`compare-lib-release.mjs`・`scripts/lib/unreleased.mjs`、`scripts/run.mjs` の書き直し、`lib/example.html`、`tests/library.test.js`、Known Limitations の一覧を取り出す道具（`tests/tools/`）と `tests/library-limits.json`、`docs/library.md`・`library.en.md`、README（日英）の 1 節、公開のワークフローの 1 行、わざと壊す確認（mutation）の通り、doctor の知らせ
- `scripts/run.mjs` は既定の言語が英語になる。日本語の説明を見るテストには `--lang ja` を渡す
- 進め方は人のセッション（計画の 7 節）。0.1.0 のあと、直すと決めた抜けはループの項目にできる

## 追記（2026-12-12、実装で決めたこと）

- **`new(int)` などの箱**（決定 5 の表になかった）：構造体・配列でない値を入れる箱は `{ "type": "cell", "class": "int", "id": 3, "region": "heap", "value": 0 }`。それを指すポインタは `{ "type": "pointer", "to": "int", "target": この箱, "path": "" }`。見せかけのアドレスでなく、ほかの箱と同じく `id` でつなぐ
- **箱の `region`**：`&T{}`・`new(T)`・`make` の箱と、関数の外へ出るスライスの元の配列は `"heap"`、ADR-011 でスタックに置く元の配列は `"stack"`。変数そのものの配列・構造体（`arr := [3]int{…}`）は書かない
- **`repr` のポインタ**：配列・構造体でないものを指すポインタは、見せかけのアドレス `0xc000010000`（どのポインタも同じ）。本物の `%v` のアドレスは実行ごとに違い、比べられないので、同じ文字列にした
- **「メソッドが見つからない」の 2 か所**（決定 3 で実装のときに決めるとしたもの）：どちらも型の検査が先に止めるので、実行中には起きない（494 本の題材・テストのプログラムで 0 件）。種類は `other` のまま（`RuntimeError:other`）
- **実行中の `Unsupported`**：実行中に見つけた「まだ対応していません」（`GoCompileError`・`GoSyntaxError` が評価の途中で出たもの）は、エンジンがそこまでのトレースと出力を付けて投げ直す（`duringRun`）。表の層は `runtime-error` の `Unsupported` にする

## 追記（2026-12-12、0.1.1：0.1.0 で見つけた抜けを直した）

田中さん「見つけた抜けを直して」（12-12）。値の JSON の形・API は変えないので PATCH（決定の版の付け方）。

- **本物にある名前を「ない」と言わない**：使えるパッケージの、本物の go にある名前の一覧（`src/engine/std-names.js`。`tests/tools/library-limits.mjs extract` が go から書く。手で直さない）をエンジンに持たせ、検査が知らない名前がそこにあれば `undefined: strings.Cut` でなく「`strings.Cut` はまだ対応していません」（`Unsupported`）と言う。型のメソッド（`bufio.Reader` の `Peek`）も同じ。CppVisualizer の ADR-030 と同じ考え方。`tests/library.test.js` が、一覧と go から取り出した名前が同じこと、「ない」と言う名前が 0 個であることを確かめる
- **組み込みの `complex`・`real`・`imag`**：同じく「まだ対応していません」（型 `complex64`・`complex128` と同じ）
- **誤りの文の中で読んだ変数**：検査が文の途中で止まったとき、その文の中で読んだ変数を「使った」に数える（`fmt.Sscan("3", &n)` で `declared and not used: n` と先に言わない。本物の types2 も誤りのあとの式を調べる）。代入の左の名前は数えない（本物と同じく `declared and not used` も出す）
- **`f := Max[int]`（台帳 XR-055）**：型引数を 1 つ書いた総称関数の値を扱う。`@lezer/go` は `Max[int]` を添字の式と読むので、検査が、総称関数への添字を型引数と読み直し、その型の写しを関数の値にする。型引数を 2 つ以上書いた形（`Pair[string, int]`）は `@lezer/go` が後ろに `(` が来るものとして読んで誤りにするので、「まだ対応していません」とする。パッケージの総称関数の値（`cmp.Compare[int]`）も「まだ対応していません」
- **ゼロ値の `strconv.NumError` の `Error()`**：内部エラーでなく、本物と同じ nil の参照の panic（`RuntimeError:nil`）
- 台帳 XR-049（`container/heap`）・XR-051（`math/rand`）は、パッケージを足す仕事なので 0.1.1 には入れない（Known Limitations のまま）
