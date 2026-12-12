# インタープリター単体の配布の計画（go-interpreter）

- ステータス: 3 節は**採用**（2026-12-12、田中さん「案のとおりで ADR-012 の案に進んでください」。確認したい 4 点もおすすめの案のとおり：`error.type` の名前、スライスは `items` を持たない・`class` は画面と同じ `Point`、`repr` は `%v`、`flows` を約束する）。決定の形にしたものが [ADR-012](adr/ADR-012-interpreter-library.md)（2026-12-12 に採用）
- 出発点: PyVisualizer の [multilang-plan.md の 8 節](../../PyVisualizer/docs/multilang-plan.md)（言語で同じにする決めごと 10 個・手順 6 つ・Java と C/C++ の例・気をつけること）、PyVisualizer の [ADR-019](../../PyVisualizer/docs/adr/ADR-019-interpreter-library.md)、JavaVisualizer の [ADR-017](../../JavaVisualizer/docs/adr/ADR-017-interpreter-library.md)・[ADR-018](../../JavaVisualizer/docs/adr/ADR-018-engine-gaps.md)、CppVisualizer の [ADR-028](../../CppVisualizer/docs/adr/ADR-028-interpreter-library.md)・[ADR-030](../../CppVisualizer/docs/adr/ADR-030-engine-gaps.md)・[library-plan.md](../../CppVisualizer/docs/library-plan.md)。**一番近い手本は C/C++**（静的な型・コンパイルエラー・ポインタと箱・終了コード）。この計画は、そこから **Go に固有の所だけ**を決める。前の言語に合わせた所と変えた所は 4 節にまとめる

## 1. ねらい

Python・Java・C/C++ と同じ。教育の研究者・教材の作り手が、ブラウザだけで Go のプログラムの実行過程（式の評価の単位のトレース）を取り出し、自分の可視化・自動採点・学習ログの分析に使えるようにする。

Go で特に役に立つ所：

- **ゴルーチンとチャネルを、決まった順で受け取れる**（本物の `GOMAXPROCS=1` のスケジューラーの規則をまねる。ADR-009）。どのイベントがどのゴルーチンのものか、各ゴルーチンが何を待っているか、チャネルの値をどの送信から受け取ったか、データ競合の候補、デッドロック。本物は実行のたびに順が変わりうるので、自動採点で「たまたま通る」並行の誤りを、決まった形で受け取れる
- **スライスの共有を箱と矢印の形で受け取れる**（元の配列・`len`・`cap`・`offset`、`append` が元の配列を共有するか新しく作るか。ADR-006・ADR-011）
- `go build`・`go run` と同じ文面のコンパイルエラー・panic（英語）と、初学者向けの日本語の説明

## 2. 今のエンジンで分かったこと（読んで、流して確かめた所）

| 事柄 | 今の作り | 配布で要ること |
|---|---|---|
| 実行の入口 | `runGo(source, { maxSteps, stdin, shareSnapshots, trackWrites, optimize })`（`src/engine/go-debugger.js`）。`parse` → `check`（型の検査）→ 評価（スケジューラー `trampoline.js` の上）。返すのは `{ ast, trace, consoleLogs, exitCode, stdout: バイトの配列, stderr: 文字列 }` | 表の層 `run` が包む。`runGo` は変えない。`optimize` は `true`（`go run` と同じ）に固定し、出さない |
| 誤り | `GoSyntaxError`（`go` 欄）・`GoUnsupportedError`（`unsupported` の印。`GoSyntaxError` の派生）・`GoCompileError`（`go` 欄。型の検査は誤りを集めて、行の順の最初の 1 つを投げる）・`GoPanic`（`kind`・`go` 欄・`value`＝`recover` が返す値）。実行時の誤りは共通コアの `ExecutionError` に包まれる（`partialTrace`・`stdout`・`stderr`・`exitCode`） | `status` と `error` に振り分ける（3.3）。**英語の文面はどの誤りも `go` 欄に持っている**（C/C++ と同じく、Java のような欄を足す変更は要らない） |
| panic の種類 | `kind` が `index`・`slice`・`nil`・`div-zero`・`nil-map`・`chan`・`conversion`（型アサーション）・`custom`（`panic(v)` と WaitGroup の負の数）・`deadlock`（`fatal` の印つき）・`stack-overflow`・`other`。**`other` が 12 か所**：`runtime error:` の付くもの 6 か所（`runtimePanic('other', …)`）と、直接作る 6 か所（ロックしていない Mutex の Unlock（本物は `fatal error`）・インターフェースにメソッドがない（2 か所）・nil のポインタで値のレシーバのメソッド・`iter.Pull` の yield の誤用・`runtime error:` の付かない panic（`sort.Slice` の `reflect: …`）） | `error.type` に出すとき、`other` から fatal error と `runtime error:` の付かない panic を分け直す（3.3） |
| 英語の文面 | エラーを作る所で `registerEnglish(日本語, 英語)` を呼び、ページで 1 つの表（上限 2,000 件）に入れる（Java・C と同じ）。画面は言語プロファイルの `localizeGoError` で引く | 表の層は表を引かず、`go` 欄から作る（C/C++ と同じ） |
| 値の表現 | ADR-002：整数は number（±2^53 の外は BigInt。値で決まる正規形）、小数は number（`int` と `float64` を値で区別しない）、文字列は**バイトの列**（1 文字 1 バイトの JS の文字列）、bool は boolean、**nil はどの種類も `null`**、配列は印（`__g`：箱の番号・型）つきの JS 配列、構造体は `GoStruct`、スライスは `GoSlice { array（元の配列の箱）, offset, len, cap }`、map は `GoMap { items: [{k, v}] }`（入れた順）、ポインタは `GoPtr`（箱とその中の位置か、変数）、インターフェースの値は `GoIface { t（動的な型）, v }`、チャネルは `GoChan { cap, buf, closed }`（写しに `recvWait`・`sendWait`＝待っているゴルーチンの番号）、関数は `JSFunction`、`errors.New` の値は `GoError { msg, wrapped }`、複数の戻り値は `GoTuple` | 値の JSON の形（3.5）。**`int` と `float64`、`rune`（int32）と `byte`（uint8）と `int` は、値だけでは区別できない**（C と同じ）。**型つきの nil をインターフェースに入れた値**（`var i any = (*int)(nil)`。`i == nil` は false）は `GoIface { t: *int, v: null }` なので区別できる |
| 箱の印 | 配列・構造体・map・チャネルは `__g.id`（**実行を通して同じ番号**。`resetIds` で実行ごとに 1 から）と型を持つ。スライスの元の配列は `__g.backing`、`new(T)` の箱は `__g.cell`、`main` の中でスタックに置く元の配列は `__g.stack`（ADR-011） | ポインタの指す先・スライスの元の配列を、箱の番号で JSON にできる（C/C++ と同じ） |
| 宣言の型 | フレームの `varTypes`（名前 → 型の文字列 `'[]int'`・`'map[string]int'`・`'*Node'`）と `globalTypes` | Java・C/C++ と同じイベントの `types` が作れる（3.7） |
| 実行の流れ | 共通コアの `FlowRecorder`（`flowStacks: true`）の派生 `GoRecorder`（`src/engine/flows.js`）。ゴルーチンが 2 つ以上になってから、各イベントに `flow`（動いている流れの番号）・`flows`（全部の流れの写し `{ id, name, kind, state, wait, createdAt, loc, callStack, joinedTo?, base? }`）・`flowFrames`（止まっている流れのフレームの変数）を足し、Go だけの `comm`（受け取った値を送った流れと時点）・`races`（データ競合の候補）を足す。**イベントの `callStack`・`env` は、いつも動いている流れのもの** | 3.8 |
| データ競合 | `race.js`（ベクトル時計）。見つけた候補を次のイベントの `races` に入れる。**実行は止めない**（`go run` と同じく結果は出る。本物の `go run -race` は報告して終了コード 66） | 結果に候補の一覧を足す（3.7） |
| 標準エラー | `print`・`println` は `stderr`（本物と同じ）。panic の文面は `stderr` に入れない | 結果の欄（3.7） |
| 注意 | 画面の言語プロファイル `src/lang/go.js` は、読み込むと **`BigInt.prototype.toJSON` を書き換える**（C と同じ） | 表の層は `src/lang/` を読み込まない（テストで確かめる。C/C++ の「気をつけること」） |
| 標準パッケージ | `PACKAGES`（`src/engine/packages.js`）に 19 個（`cmp`・`slices`・`maps`・`iter`・`fmt`・`strings`・`strconv`・`math`・`errors`・`sync`・`runtime`・`time`・`os`・`bufio`・`io`・`sort`・`unicode` など）。表にないパッケージを import すると `package "math/rand" not supported yet`（`GoUnsupportedError`） | Known Limitations の数え上げ（6 節） |
| 決まらない値 | `select` で準備のできた case が複数のとき・ポインタの `%p`・panic の値のアドレスは、決まった値（本物は実行のたびに違う） | 保証として `library.md` に書く |
| 確認用の CLI | `scripts/run.mjs main.go [入力のファイル]`。日本語のメッセージだけ | 表の層の上に書き直す |

流して分かった、エンジンの抜け（6 節で Known Limitations に入れる候補。直すかは別に尋ねる）：

- **対応しているパッケージの、まだない関数を使うと「`undefined: strings.ToValidUTF8`」（コンパイルエラー）になる**。本物にある名前なので、学習者は自分の書き間違いだと思ってしまう（C/C++ の ADR-030 と同じ種類の「誤解を招く文面」）。日本語は「まだ対応していない関数かもしれません」と添えているが、英語と `error.type` では区別できない
- `f := Max[int]`（台帳 XR-055）：本物は通すのに「`cannot use generic function Max without instantiation`」（コンパイルエラー）。上と同じ種類
- `container/heap`（台帳 XR-049）・`math/rand`（台帳 XR-051）：`package … not supported yet`。文面は正しい（Unsupported）。Known Limitations のパッケージの表に入れる

## 3. 決めること（ADR-012 の案）

8 節の決めごとはそのまま使う（置き場所はこのリポジトリ・npm に出さない・export の名前（`run`・`createDebugger`・`toJSON`・`repr`・`typeName`・`traceToJSON`・`VERSION`・`BUILD`）・`run` は投げない・`error` は `{ type, message, line, column }`・上限とエンジンの誤りでは `error.type` が null・Pages の `lib/` には Release に出した版だけ・既定は英語・`0.MINOR.PATCH`・前の Release と比べる道具・Release の作成は毎回確認）。Go で決めるのは次の 8 つ。

### 3.1 配布物：1 つ（`go-interpreter`）

| もの | 名前 |
|---|---|
| ライブラリ | `go-interpreter.js`（ES モジュール 1 つ、先頭にライセンスの表示。`@lezer/go`・共通コアを中に含める） |
| CLI | `go-interpreter-cli.mjs` |
| 利用例 | `lib/example.html`（例はデッドロック、またはスライスの共有） |
| Pages | `…/GoVisualizer/lib/go-interpreter-X.Y.Z.js` と最新の写し `lib/go-interpreter.js` |
| Release | タグ `go-interpreter-vX.Y.Z` |

### 3.2 プログラムの形

`source` は 1 つのファイルの中身。`package main` と `func main()` が要る（今のエンジンと同じ）。import は標準パッケージだけ（`go.mod`・自作のパッケージ・複数のファイルは扱わない）。コマンドラインの引数（`os.Args`）は渡せない。`stdin` は `fmt.Scan`・`bufio.Scanner` が読む文字列。

### 3.3 status と error

| 起きたこと | `status` | `error.type` | `error.message`（英語） |
|---|---|---|---|
| 構文エラー（字句の誤りも） | `syntax-error` | `SyntaxError` | go の文面（`syntax error: unexpected newline, expected …`） |
| まだ対応していない構文・パッケージ | `syntax-error` | `Unsupported` | `goto not supported yet`・`package "math/rand" not supported yet` |
| コンパイルエラー（型の検査。使っていない変数・import を含む） | `syntax-error` | `CompileError` | go の文面（`declared and not used: x`・`"os" imported and not used`） |
| ランタイムの panic（`runtime.Error`） | `runtime-error` | `RuntimeError:<種類>` | panic の 1 行目から `panic: ` を除いた文（`runtime error: index out of range [5] with length 3`） |
| 自分で投げた panic（`panic(v)`） | `runtime-error` | `Panic` | 本物の `panic: ` のあとの文（`boom`・`main.E{c:3}` の形は今のエンジンの文面） |
| すべてのゴルーチンが止まった | `runtime-error` | `Deadlock` | `fatal error: all goroutines are asleep - deadlock!`（待っているゴルーチンの一覧の前まで） |
| ほかの fatal error（ロックしていない Mutex の Unlock） | `runtime-error` | `FatalError` | `fatal error: sync: unlock of unlocked mutex` |
| 呼び出しが深すぎる | `runtime-error` | `StackOverflow` | `runtime: goroutine stack exceeds 1000000000-byte limit` |
| 実行中に見つけた「まだ対応していません」 | `runtime-error` | `Unsupported` | `custom io.Reader not supported yet` など |
| ステップ数の上限 | `step-limit` | null | `Execution stopped: exceeded the maximum of N steps`（前の言語と同じ） |
| エンジンの誤り | `internal-error` | null | JS の誤りの文面そのまま |

- `RuntimeError:<種類>` の種類はエンジンの `kind` の名前を使う：`index`（範囲外の添字）・`slice`（範囲外のスライス式）・`nil`（nil のポインタの参照・nil の関数の呼び出し）・`div-zero`・`nil-map`（nil の map への書き込み）・`conversion`（型アサーションの失敗）・`chan`（閉じたチャネルへの送信・2 回の `close`・nil のチャネルの `close`）・`other`。WaitGroup の負の数（今は `custom`）・`sort.Slice` の `reflect: …`・`iter.Pull` の誤用は、本物も `runtime error:` の付かない panic（`runtime.Error` でなく、標準ライブラリが投げる panic）なので `Panic`。種類は `runtime error:` が付くかどうかで分ける（本物の `recover` の値が `runtime.Error` を満たすかと同じ）
- **`Panic` の値**：`error` に 5 つ目の欄 `value`（`panic` に渡した値の `toJSON`。`errors.New("boom")` なら error の値、`panic(E{3})` なら構造体）を足す。`Panic` のときだけ。自動採点で「どの値で panic したか」を文面の解析なしに読めるように（Java・C++ が `error.type` に例外のクラスの名前を入れたことに当たる。Go の panic の値は型を問わないので、名前 1 つにできない）
- **`Unsupported` を足す**（C/C++ の決定 3 と同じ。エンジンが `GoUnsupportedError` の印を持っている）。利用者が `type === 'Unsupported'` で「このツールが扱えないもの」を、`RuntimeError:`・`Panic`・`Deadlock` で「学習者のコードの誤り」を分けられる
- `recover` で取り出した panic は誤りでない（そのまま `ok` まで進む）。ゴルーチンの中の panic もプログラム全体が止まる（本物と同じ）。`error.line` は panic した行
- `os.Exit(3)` で終わったときは `status: 'ok'`、結果の `exitCode` が 3（C/C++ と同じ。`defer` は走らない・本物と同じ）。ふつうに終わったら 0、誤りで止まったら null（C/C++ と同じ。本物の panic の終了コード 2 は `status` で分かる）
- コンパイルエラーは、本物と同じく 1 つのプログラムに複数ありうる。`error` は行の順の最初の 1 つ（今のエンジンと同じ。前の言語と同じ欄の数を保つ）
- データ競合は誤りにしない（`go run` と同じく結果まで進む。候補は 3.7 の `races`）
- 日本語（`lang: 'ja'`）は、エンジンの説明から「構文エラー（N行目）: 」などの前置きを除いた本文（C/C++ と同じ）

### 3.4 英語の文面は誤りの欄から作る

表の層は `registerEnglish` の表を引かない（C/C++ と同じ）。構文エラー・Unsupported・コンパイルエラーは `go` 欄、panic は `go` 欄の 1 行目から `panic: ` と `[recovered]`・`[signal …]` の行を除いたもの、Deadlock は 1 行目、上限は共通コアの `[MaxSteps]` の印から表の層が作る。確かめ方：全部の題材・`tests/` の誤りになるプログラムで、表の層の英語と、画面の `localizeGoError` の英語の本文が同じ（Java・C/C++ と同じテスト）。

### 3.5 値の JSON の形

8 節の 3 に合わせ、ポインタと箱は C/C++ の形にそろえる。`toJSON` は利用者のコードを呼ばない（`String()`・`Error()` を呼ばない）。

| Go | JSON |
|---|---|
| 整数（`int`・`int64`・`uint8`・`rune` など）・浮動小数点 | 数そのまま（`3`・`3.5`）。±2^53 の外の整数は `{ "type": "int", "value": "9223372036854775807" }`（Python と同じ形） |
| `NaN`・`+Inf`・`-Inf` | `{ "type": "float", "value": "NaN" }`（`"+Inf"`・`"-Inf"`。Go の書き方） |
| `bool` | `true`・`false` |
| `string` | UTF-8 として正しければ JSON の文字列そのまま（`"héllo"`）。正しくないバイトを含むときは `{ "type": "string", "bytes": [104, 255] }` |
| nil（ポインタ・スライス・map・チャネル・関数・インターフェース） | `null`（どの種類かは `types`・`elemType` で。値では区別しない） |
| 配列（箱） | `{ "type": "array", "class": "[3]int", "id": 1, "items": [...] }` |
| スライス | `{ "type": "slice", "class": "[]int", "len": 2, "cap": 4, "offset": 1, "array": 箱 }`。`array` は元の配列の箱（`{ "type": "array", "class": "[4]int", "id": 5, "region": "heap", "items": [...] }`。同じイベントで 2 度目からは `{ "type": "ref", "id": 5 }`）。`region` は `heap`、または `main` の中でスタックに置く元の配列（ADR-011）は `stack`。空でない長さ 0 のスライス（`[]int{}`）は `array` の `items` が空 |
| 構造体（箱） | `{ "type": "struct", "class": "Point", "id": 2, "attrs": { "X": 1, "Y": 2 } }`（埋め込んだフィールドは型の名前が欄の名前。`new(T)`・`&T{}` の箱も同じ形） |
| map | `{ "type": "map", "class": "map[string]int", "id": 3, "entries": [[k, v], ...] }`（**入れた順**。本物の `range` の順は決まらないので、エンジンの決まった順と書く。`fmt` の出力はキーの順で、本物と同じ） |
| ポインタ | `{ "type": "pointer", "to": "Point", "target": 箱, "path": "" }`（`path` は箱の中の位置の Go の書き方：`""`（箱そのもの）・`"[1]"`・`".X"`） |
| 変数を指すポインタ（`&x`、`x` が `int` などの変数） | `{ "type": "pointer", "to": "int", "variable": "x", "frame": 1 }`（`frame` はフレームの `callId`。パッケージの変数なら null）。C/C++ と同じ形 |
| インターフェースの値 | `{ "type": "interface", "dynamicType": "*errors.errorString", "value": … }`（**動的な型と値の組。いつもこの形**。`value` が null なら「型つきの nil」で、`== nil` は false。nil のインターフェースそのものは `null`） |
| error の値（`errors.New`・`fmt.Errorf`） | `{ "type": "error", "message": "boom" }`（`%w` で包んだものは `"wrapped": …`）。インターフェースの形の `value` に入る |
| ランタイムの error（`recover` で取り出した値） | 同上（`dynamicType` が `runtime.boundsError`・`runtime.Error` の実際の型） |
| チャネル（箱） | `{ "type": "chan", "class": "chan int", "id": 4, "cap": 2, "buffer": [1], "closed": false, "recvWaiting": [], "sendWaiting": [3] }`（待っている欄は、待っているゴルーチンの番号＝3.8 の流れの番号） |
| 関数の値・クロージャー・メソッドの値 | `{ "type": "function", "name": "main.func1" }`（捕まえた変数は出さない。C++ のラムダ式と同じ） |
| 組み込みの関数（呼び出しの `callee` の値） | `{ "type": "function", "name": "fmt.Println" }`（**JS の関数・内部の印を出さない**） |
| 複数の戻り値（`return a, err` の値） | `{ "type": "tuple", "items": [1, null] }` |
| パッケージの中身を見せない型（`bufio.Scanner`・`strings.Builder` など） | 構造体の形で `attrs` が空か、本物と同じ名前の欄（`sync.WaitGroup` の `state`・`sema` など、今のエンジンが持つもの） |

- 箱の `id` は**エンジンの箱の番号で、実行を通して同じ**（C/C++ と同じ。スライスがどの元の配列を共有しているかを、イベントをまたいで追える）。箱にはいつも付け、同じイベントで 2 度目からは `{ "type": "ref", "id": … }`
- `class` は `%T` と同じ型の書き方（`main.` を付けるか：今の画面の `typeString` に合わせて付けない。`%T` に合わせるかは ADR で決める）
- **`int` と `float64`、`byte`・`rune` と `int` は値では区別しない**（C/C++ と同じ。型は `types`・`class`・インターフェースの `dynamicType` で分かる）。インターフェースの中の数は `dynamicType` があるので型まで分かる
- 表にない値は `{ "type": "unknown" }`。**全部の題材・`tests/cases/`・`tests/compile-errors/` などのトレースに `unknown` と内部の漏れ（`__type__`・`__g`・JS の関数のソース・評価器の印）が出ないことを、最初からテストにする**（Java の 0.1.0 の漏れ。C/C++ は最初からテストにした）

### 3.6 repr・typeName

- `repr(value)`：Go の `%v` と同じ書き方（`[1 2 3]`・`map[a:1 b:2]`（キーの順）・`{1 2}`・`&{1 2}`・`<nil>`・`0xc000…`（決まった見せかけのアドレス））。**利用者の `String()`・`Error()` は呼ばない**ので、第 2 引数はない（Python・C/C++ と同じ形）。error の値は `Error()` の文字列（組み込みのものなので呼ぶのでなく、持っている文を書く）。画面の値の欄（`literal`）とは別（画面は文字列に引用符を付ける）。`%v` にするか、画面と同じ書き方にするかは ADR で決める（案：`%v`。Go の利用者がいつも見る形）
- `typeName(value)`：型を持つ値（配列・スライス・map・構造体・チャネル・インターフェース（動的な型）・error・関数）は `%T` と同じ型の名前。**値だけでは型の決まらない数・文字列・bool・nil は null**（C/C++ と同じ。`type Celsius float64` の値も数になるため）

### 3.7 トレースの欄・結果の欄

- イベントの欄は 8 節の 4 と同じ（`phase`・`nodeType`・`loc`・`end`・`depth`・`callDepth`・`callStack`・`env`・`value`・`matchIdx`・`flow`）。`env` を出すときは、Java・C/C++ と同じ `types`（`env` にある名前 → 宣言の型）を足す
- 流れの欄（`flows`・`comm`・`races`）は 3.8
- 結果に Go の欄を足す：`exitCode`（3.3）・`stderr`（`print`・`println` の出力の行の配列。panic の文面は入れない）・`races`（データ競合の候補の一覧：`{ line, column, otherLine, otherColumn, variable, flows: [n, m], atIndex }` の形。実装で今の `races` の中身に合わせて決める）
- `output` は前の言語と同じく、出力の行の配列（標準出力のバイトを UTF-8 として読み、改行で分ける）
- Go で足した `nodeType`（`DeferredCall`・`GoStatement`・`CaseMatch`・`LoopBinding`・`SelectStatement` など。実装で一覧を作る）は `library.md` の表に書く
- 画面の都合の `frameEnvs`・`globalBlockVars`・`flowFrames` は書かない（`flowFrames` は 3.8）

### 3.8 実行の流れ（ゴルーチン）

**案：共通コアの `FlowRecorder` がすでに各イベントに書いている欄を、そのまま約束する。`createDebugger` に新しい操作は足さない。**

- `flow`：動いている流れの番号（Python と同じ。ゴルーチンが 2 つ以上になってからのイベントだけ。1 が `main`）。ゴルーチンの番号は本物の `goroutine N` の数と同じにはしない（本物は実行時の内部のゴルーチンも数える）
- `flows`：全部の流れの写し `[{ id, name, kind, state, wait, createdAt, loc, callStack }]`（`kind` は `main`・`goroutine`・`generator`（`iter.Pull`）、`state` は `running`・`runnable`・`waiting`・`done`、`wait` は本物の `goroutine N [chan receive]` の括弧の中の語（`chan receive`・`chan send`・`select`・`sync.WaitGroup.Wait`・`sleep` など）。動いている流れは `loc`・`callStack` が null で、イベントの `loc`・`callStack` がその流れのもの）。**流れが変わらない間は、前のイベントと同じ写し**（`traceToJSON` は毎回書くので、大きさは `env: false` でも流れの数 × イベントの数になる。必要なら `traceToJSON(trace, { flows: false })` で省ける選択肢を足す）
- `comm`：チャネルから受け取ったイベントに、送った流れと時点 `{ flow, step }`（`step` はトレースの位置）
- `races`：データ競合の候補を見つけたイベントに、候補の並び
- `createDebugger(result)` の操作は前の言語と同じ。**`getCallStack()`・`getVariables()` は、今のイベントの流れ（動いているゴルーチン）のもの**（共通コアの `TraceDebugger` のまま）。止まっているゴルーチンのコールスタックは `getCurrentEvent().flows` で読む。`stepOver`・`stepOut` はイベントの `matchIdx`・深さでたどるので、間にほかのゴルーチンのイベントが入っても、同じゴルーチンの対応する `exit` まで進む（実装で確かめ、`library.md` に書く）
- **止まっているゴルーチンの変数（`flowFrames`）は 0.1.0 では約束しない**（画面のメモリのビューのためのもので、形がまだ動いている。台帳 XR-039）。要るとわかったら、MINOR で足す

言語をまたいでそろえられるか：`flow`・`flows` の形は共通コアの `FlowRecorder` が作るので、**JS（feature/js-lezer のジェネレーター・async）・Python（ジェネレーター・asyncio）でも同じ形**になる。Python の 0.1.x は `flow` だけを約束し、`flows` は書いていない。Go で `flows` を約束するなら、8 節の 4 の欄に `flows` を足し（「流れのある言語は、`flow` と一緒に `flows` を書く」）、Python は次の MINOR で足す、という案を 7 節の 5 で出す。`comm`・`races` は Go だけの欄（チャネルとデータ競合は Go にしかない）として `library.md` に書く。`kind` の値（`goroutine`・`generator`・Python の `task` など）と `wait` の語は言語ごとに違ってよい（各言語の `library.md` に一覧）

### 3.9 Known Limitations は本物と比べて数える（6 節）

C/C++ と同じく、本物から名前を取り出してエンジンに渡し、返る文面で振り分けて JSON に固定する。

## 4. 前の言語に合わせた所と、変えた所

**合わせた所**（8 節の決めごとと Java・C/C++ の例をそのまま）：置き場所はこのリポジトリ・npm に出さない・export の名前の一覧・`run` は投げない・`error` の 4 つの欄・上限とエンジンの誤りでは `error.type` が null・上限の英語の文面・コンパイルエラーは `syntax-error` で `error.type` で分ける・`Unsupported` を分ける（C/C++）・`StackOverflow`（C/C++）・既定の言語は英語・英語は誤りの欄から作る・イベントの `types`（Java・C/C++）・結果の `exitCode`（C/C++）・`os.Exit` は `ok`（C/C++ の `exit()`）・ポインタの `target`・`path`・`variable`・`frame`（C/C++）・箱の `id` は実行を通して同じ（C/C++）・数を包まない・`typeName` は数に null（C/C++）・64 ビットを超える整数の形（Python の `{type: 'int'}`）・`maxSteps` の既定 100,000・`repr` は 1 引数（Python・C/C++）・表の層は画面の言語プロファイルを読み込まない（C/C++）・`unknown` と内部の漏れが出ないテストを最初から（C/C++）・比べる道具はイベントごとにハッシュへ足す（Java の 0.1.1・C/C++。台帳 XR-058）・Pages の `lib/` には Release に出した版だけ・`0.MINOR.PATCH`・Release に出していない変更の doctor の知らせ

**変えた所と理由**：

| # | 変えた所 | 理由 |
|---|---|---|
| 1 | `error.type` に `RuntimeError:<種類>`・`Panic`・`Deadlock`・`FatalError` を置く（C/C++ は `UndefinedBehavior:<種類>`、Java・C++ は例外のクラスの名前） | 3.3。Go のランタイムの panic は種類が決まっている（`runtime.Error`）が、`panic(v)` は型を問わない値を投げる。デッドロックと fatal error は `recover` できない、panic と別のもの |
| 2 | `error` に `value`（`Panic` のときだけ） | 3.3。panic の値を文面の解析なしに読めるように。欄を足すのは C/C++ の結果の欄と同じ考え（決めごと 2 に「言語に要る欄を足してよい」） |
| 3 | 結果に `stderr`・`races` を足す（C/C++ の `leaks` に当たる） | 3.7。Go の `println` は標準エラーに書く。データ競合は実行を止めないが、結果の一部 |
| 4 | インターフェースの値を `{type: 'interface', dynamicType, value}` で包む | 3.5。Go に固有。型つきの nil（`== nil` が false）を JSON で区別するため。中の数の型も分かる |
| 5 | 文字列を、正しくない UTF-8 のときだけ `{type: 'string', bytes}` にする | 3.5。Go の文字列はバイトの列で、正しくない UTF-8 も持てる（C の `char` の配列は箱、C++ の `std::string` は `{type: 'string'}`） |
| 6 | スライスを、元の配列の箱を指す `{type: 'slice', len, cap, offset, array}` にする（`items` を持たない） | 3.5。Go に固有。スライスの要点は元の配列の共有で、C/C++ のポインタの `target` と同じ考え方。`items` を写すと、どの箱の要素かが読めなくなる |
| 7 | イベントの `flows`・`comm`・`races` を約束する（Python は `flow` だけ） | 3.8。並んで動くゴルーチンでは、ほかの流れの状態（何を待っているか）がデッドロック・リークの分析に要る |

## 5. 作るもの

C/C++ の写し（ファイルの名前は `cpp` を `go` に）：

| ファイル | 中身 | C/C++ からの違い |
|---|---|---|
| `src/lib/go-interpreter.js` | 表の層の本体 | 言語は 1 つなので `makeInterpreter` は要らない |
| `src/lib/to-json.js` | 値の JSON・`repr`・`typeName` | 3.5・3.6。`src/lang/go.js` は読み込まない。`%v` の書き方は `src/engine/fmt.js` のものを使う（エンジンの側にあり、グローバルを変えない） |
| `src/lib/version.js` | `0.1.0` | |
| `scripts/build-lib.mjs` | esbuild でライブラリ・CLI を作る・`--release` の確かめ | ライセンスの表示に `@lezer/go` |
| `scripts/run.mjs` | 表の層の上に書き直す。`--lang`・`--max-steps`・`--trace`・`--no-env`・`--version`。入力のファイルは今と同じ第 2 引数 | 終了コードはプログラムと同じ（panic は 2。今と同じ） |
| `scripts/lib-releases.mjs`・`compare-lib-release.mjs`・`scripts/lib/unreleased.mjs` | **CppVisualizer から写す**（イベントごとに `traceToJSON([ev])` をハッシュへ足す形。台帳 XR-058）。Go は `flows` をイベントごとに書くので、ゴルーチンの多い題材（`tests/cases/` の 100 番台）で落ちないことをテストにする | |
| `lib/example.html` | 入力欄・実行・止まる所の表 | 例はデッドロック（`Deadlock`）か、ゴルーチンの表（`flows`） |
| `tests/library.test.js` | 配布物とソースの両方で、全部の題材と `tests/cases/` を流して同じこと、export の一覧、CLI、Chromium で利用例、`unknown` と内部の漏れが出ないこと、`BigInt.prototype` を変えないこと、説明の Known Limitations の例が本当に扱えないこと | `RuntimeError:`・`Panic` の `value`・`Deadlock`・`exitCode`・`stderr`・`races`・`flows`・スライスの `array` の `id` が実行を通して同じ・型つきの nil |
| `docs/library.md`・`library.en.md` | 使い方・API・トレースの形式・値の JSON・Known Limitations・制限・版と変更の記録 | |
| `tests/tools/` の取り出す道具・`tests/library-limits.json` | 6 節 | |
| `.github/workflows/ci.yml` | 公開のときだけ `lib-releases.mjs fetch web/lib` | |
| ほか | `scripts/build.mjs`（`web/lib/`）、README（日英）の 1 節、`.gitignore`、わざと壊す確認（mutation）の通り、doctor の知らせ、ADR-012、development-plan の行、sources-of-truth の行 | |

エンジンの変更は小さい：`GoPanic` の `kind` の分け直し（`other` のうち fatal error（Unlock）を `fatal` に、`runtime error:` の付かない panic（`reflect: …`・`iter.Pull` など）を `Panic` に。WaitGroup の負の数は今の `custom` のまま `Panic`）。評価器・型の検査の振る舞いは変えない（`npm run test:dom` で画面が変わらないことを確かめる）。

## 6. Known Limitations の作り方（本物の go と比べる）

本物から「標準パッケージが公開している名前」を取り出し、エンジンの 3 つ（使える・「まだ対応していません」と言う・どちらにもない）に振り分ける。どちらにもないもの（本物にあるのに `undefined: strings.X` と言うもの）は、エンジンの誤解を招く文面として数える（C/C++ の ADR-030 と同じ）。

| 対象 | 本物から取る方法 | エンジンの振り分け |
|---|---|---|
| パッケージ | `go list std`（`internal`・`vendor` を除く。go1.27.4 で 180 個） | `PACKAGES` にある → 使える。ない → import で `package "…" not supported yet`（Unsupported） |
| 使えるパッケージの公開された名前 | `go doc -short <パッケージ>`（関数・型・定数・変数）と、型のメソッドは `go doc -all <パッケージ>.<型>`。取り出した名前ごとに小さなプログラム（`_ = strings.ToValidUTF8`）を作り、`go vet` で本物が通すことを確かめてから、エンジンに渡す | 通る → 使える。`not supported yet` → まだ。`undefined: …` → **どちらにもない（誤解を招く文面）** |
| まだ対応していない構文 | エンジンの `GoUnsupportedError` の 13 か所（`goto`・import できないパッケージなど）と実行時の 2 か所（`bufio` の独自の区切り方・独自の `io.Reader`）と、手で写した入門書・開発でよく使う構文の一覧（`type` パラメーターつきのメソッドの値・`f := Max[int]` など） | そのまま表にする |
| 実行時の「まだ対応していません」 | 3.3 で `Unsupported` にした所 | そのまま表にする |

- 一覧の表は、**授業・開発でよく（ときどき）使うのに持っていないもの**を名前で挙げ（CLAUDE.md の範囲の判断）、残りは「ほかのパッケージ・関数は『まだ対応していません』と知らせる」とまとめる
- 取り出す道具（`tests/tools/`）は、go のある手元でだけ流す。結果は `tests/library-limits.json` に固定し、テストは「固定した一覧の、どちらにもない名前が増えていない」ことと、表の各行の例が本当に扱えないことを確かめる。本物との比べは、今と同じ go（`~/.local/go`）と Delve
- **台帳の 3 件は、Known Limitations を書くときに次のように扱う**（直すかは別に尋ねる）：
  - XR-049（`container/heap`）：パッケージの表に「まだ」と書く。キュー・スタックはスライスで書ける（Go には専用の型がない）ことも書く
  - XR-051（`math/rand`）：パッケージの表に「まだ」と書く。`math/rand/v2` も同じ
  - XR-055（`f := Max[int]`）：「文面がずれている」行に書く（本物は通すのに `cannot use generic function Max without instantiation`）
- 調べる中で見つけたエンジンの抜け（今わかっているのは 2 節の 2 つ）は、0.1.0 では Known Limitations に書き、直すかは田中さんに尋ねる（Python の 0.1.1・Java の ADR-018・C/C++ の ADR-030 と同じ流れ）

## 7. 進め方

1. この計画の案を田中さんに見せる（3 節の 9 つ、特に 3.3・3.5・3.8）
2. 承認のあと、3 節を ADR-012 にして、もう一度承認を取る
3. 実装 → いつものハーネスの確認（coverage:check・test:dom・わざと壊す確認（mutation）。重い確認はほかのリポジトリと重ねない）→ コミット
4. push・Release（`go-interpreter-v0.1.0`）・公開は、そのたびに田中さんの確認を取る
5. Go で分かったことのうち、ほかの言語にも効くものを、PyVisualizer の multilang-plan.md の 8 節に書き足す案を出す（PyVisualizer の更新なので許可を取ってから）。今の候補：
   - 流れのある言語は `flow` と一緒に `flows` を約束する（3.8。JS・Python も共通コアで同じ形を持っている）
   - 本物にある名前を「宣言されていません」「undefined」と言う文面は、どの言語でも数え上げで見つかる（C/C++ に続いて 2 つ目。数え上げの道具を「本物で通ることを先に確かめる」形にする）
   - `error.type` を「学習者の誤り」「ツールの未対応」「上限・エンジンの誤り（null）」の 3 つに分けられる形にそろえる（C/C++ の `UndefinedBehavior:`・Go の `RuntimeError:`。Python・Java にも `Unsupported` を足すか）
   - 静的な型の言語で「値だけで型の決まらない値」の扱い（数・nil。C/C++ に続いて 2 つ目）

**ループで進めるか、人のセッションで進めるか**：**人のセッションで進める**ことを勧める。

- 中身のほとんどが、設計の判断（3 節）と、共有の土台（ハーネス・ワークフロー・Release の道具）の写しで、start-plan.md の 1 節の分け方では人の側に入る。前の 3 つの言語も人のセッションで、写す元がそろっている
- 0.1.0 のあと、Known Limitations で見つけた抜けを直す作業（「まだない関数」をパッケージごとに足す・誤解を招く文面を Unsupported にする）は、範囲が決まった「埋める」作業なので、田中さんが直すと決めたものはループの項目にできる（進捗ファイルに 1 項目ずつ。台帳 XR-049・051 の実装も同じ）

## 8. エンジン・共通コアが変わったとき

前の言語と同じ（Release に出していない変更を doctor が知らせる、版を出す前に `compare-lib-release.mjs` で前の Release と比べる、共通コアのタグを上げたら PATCH を上げるかを判断する、古い版は直さない）。Go に固有の追加：共通コアの `FlowRecorder` が変わると `flows` の形が変わりうるので、タグを上げる依頼（CLAUDE.md の決まり）のときに、ゴルーチンの題材の `flows` も比べる。
