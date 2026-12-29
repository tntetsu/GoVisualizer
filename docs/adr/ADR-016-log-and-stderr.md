# ADR-016: ログ（log）と、標準エラー出力の見せ方

- ステータス: **採用**（2026-12-29、田中さんの依頼「どこまで扱うかと、画面での標準エラー出力の見せ方を、先に ADR で決めてください」で、このセッションが決めた。決めた内容は下のとおりで、直したい所があれば追記で直す）
- 日付: 2026-12-29
- 台帳: XR-075（開発に使っていない題材でよく止まった未対応。Go の分は `log`）
- 関係：パッケージが箱を持つ型の扱いは `strings.Builder`・`container/list`（[ADR-015](ADR-015-container-list.md)）と同じ。仮の時計は [ADR-009](ADR-009-goroutines-channels.md) の 2。インタープリター単体の結果の形は [ADR-012](ADR-012-interpreter-library.md)

## 背景

開発に使っていない題材 300 課題での測定（台帳 XR-075）で、Go は `log` を使うプログラムが 8 本止まった（`package "log" not supported yet`）。`log` は、エラーを知らせて終わる書き方（`log.Fatal(err)`）で、開発でよく使う（田中さんの方針「開発でよく（ときどき）使うものも対象にする」、2026-12-12）。

`log` は標準エラー出力に書く。今のエンジンは、標準エラー出力に書くもの（組み込みの `print`・`println`）を結果の `stderr` に入れるだけで、画面には出していない。`log` を扱うには、画面で標準エラー出力をどう見せるかを決める必要がある。同じ出し先を使う `fmt.Fprintln(os.Stderr, …)` も、開発でよく使う書き方で、今は `fmt.Fprintln not supported yet` で止まる。

`log` は既定で日付と時刻を付ける。本物の時刻は実行のたびに変わるが、このツールは「同じプログラムは何度実行しても同じトレース」を守っている（乱数の種・select の選び方と同じ）。

## 利用者に見える例

テストは `tests/adr-examples.test.js`（ADR-016 例 1〜4）と `tests/cases/` の題材（本物の go と、標準出力・標準エラー出力・終了コードを比べる）。

```go
func main() {
	defer fmt.Println("defer は動かない")
	log.SetFlags(0)
	log.Println("start")                     // 標準エラー出力に start
	log.SetPrefix("[app] ")
	log.Printf("n=%d", 3)                    // [app] n=3
	fmt.Fprintln(os.Stderr, "warn:", 1)      // 標準エラー出力に warn: 1
	fmt.Println("out")                       // 標準出力に out
	l := log.New(os.Stdout, "sub: ", log.Lmsgprefix)
	l.Print("to stdout")                     // 標準出力に sub: to stdout
	log.Fatal("bye")                         // [app] bye を書いて、終了コード 1。defer は動かない
}
```

1. **例 1（出し先と順）**：コンソールには、標準出力の行と標準エラー出力の行が、出した順に並ぶ。標準エラー出力の行は、エラーの行の見た目（JS の `console.error` と同じ赤い行）になる。結果の `stderr` は `start`・`[app] n=3`・`warn: 1`・`[app] bye`、`output` は `out`・`sub: to stdout`
2. **例 2（終わり方）**：`log.Fatal` は、書いてから終了コード 1 で終わる。`defer` は動かない（`os.Exit(1)` と同じ）。`log.Panic` は、書いてから同じ文で panic する（`defer` は動き、`recover` できる。値は string。終了コード 2）
3. **例 3（日付と時刻）**：`log.SetFlags` を呼ばないと、`2009/11/10 23:00:00 start` のように、仮の時計の日付と時刻が付く。`time.Sleep(1500 * time.Millisecond)` の後は `23:00:01` になる
4. **例 4（扱わない出し先）**：自分で書いた `io.Writer`（`Write` メソッドを持つ型）を `log.New`・`log.SetOutput`・`fmt.Fprintf` に渡すと、「まだ対応していません」（`custom io.Writer not supported yet`）

## 決定

### 1. 扱う範囲

**`log`**

| 種類 | 扱うもの |
|---|---|
| 書く | `log.Print`・`Printf`・`Println` |
| 書いて終わる | `log.Fatal`・`Fatalf`・`Fatalln`（終了コード 1。`defer` は動かない） |
| 書いて panic | `log.Panic`・`Panicf`・`Panicln`（panic の値は、書いた文の string） |
| 設定 | `log.SetFlags`・`Flags`・`SetPrefix`・`Prefix`・`SetOutput`・`Writer` |
| 定数 | `log.Ldate`・`Ltime`・`Lmicroseconds`・`Llongfile`・`Lshortfile`・`LUTC`・`Lmsgprefix`・`LstdFlags` |
| ロガー | `log.New(w, prefix, flag)`・`log.Default()`、`*log.Logger` の `Print`・`Printf`・`Println`・`Fatal`・`Fatalf`・`Fatalln`・`Panic`・`Panicf`・`Panicln`・`SetFlags`・`Flags`・`SetPrefix`・`Prefix`・`SetOutput`・`Writer` |

扱わないもの（「まだ対応していません」になる）：`log.Output`・`Logger.Output`（呼び出しの深さを数える）、`log/slog`（構造化ログ）、`log/syslog`。

**出し先（`io.Writer`）**：`os.Stdout`・`os.Stderr`・`*strings.Builder` の 3 つ。`log.New`・`log.SetOutput` と、合わせて足す次のものに渡せる。

- `fmt.Fprint`・`Fprintf`・`Fprintln`（戻り値は書いたバイト数と `nil`）
- `os.Stdout`・`os.Stderr`（`*os.File`）の `Write`・`WriteString`
- 型 `io.Writer`（変数・引数の型に書ける。`func report(w io.Writer)`）

自分で書いた `io.Writer` は、`bufio.NewScanner` に自分で書いた `io.Reader` を渡したときと同じく、実行のときに「まだ対応していません」にする（例 4）。`io.Discard`・`bytes.Buffer`・`bufio.Writer`・ファイル（`os.Create`）は扱わない。`os.Stdin` に書くと、本物はエラーの値を返すが、エンジンは「まだ対応していません」にする。

理由：`log` で開発によく使うのは、パッケージの関数（`log.Println`・`log.Printf`・`log.Fatal`）と、`log.SetFlags(0)`・`log.SetPrefix`、出し先を標準出力に変える `log.SetOutput(os.Stdout)`、接頭辞つきのロガー `log.New(os.Stderr, "[db] ", log.LstdFlags)`。`log.New` には出し先が要るので `os.Stdout`・`os.Stderr` を足す。足すなら、同じ出し先に書く `fmt.Fprintln(os.Stderr, …)`（エラーを標準エラー出力に書く、開発でよく使う書き方）と `fmt.Fprintf(&sb, …)`（文字列を組み立てる）も、同じ仕組みで動く。

### 2. 書式は本物の log.go から写す

行の形は、本物の `formatHeader` と同じ順：接頭辞（`Lmsgprefix` がなければ先頭）→ 日付（`2009/11/10 `）→ 時刻（`23:00:00`、`Lmicroseconds` があれば `.000000`）→ ファイル名と行（`main.go:12: `）→ 接頭辞（`Lmsgprefix` があればここ）→ 文。文の終わりに改行がなければ足す。文は `fmt.Sprint`・`Sprintf`・`Sprintln` と同じ（`String()`・`Error()` を呼ぶ）。

- `Lshortfile`・`Llongfile`：ファイル名は `main.go`、行は呼び出した行。本物の `Llongfile` は絶対パスだが、エンジンにはフォルダーがないので `Lshortfile` と同じ `main.go:行` にする
- `LUTC`：仮の時計は UTC なので、何も変わらない

### 3. 日付と時刻は仮の時計（2009-11-10 23:00:00 UTC から）

`log` の日付と時刻は、仮の時計（ADR-009 の 2）の時刻にする。仮の時計の始まりは、Go Playground と同じ **2009-11-10 23:00:00 UTC**。`time.Sleep` で進む。同じプログラムは、何度実行しても同じ出力・同じトレースになる。

`time.After` の送る `time.Time` を `fmt` で書いたときも、同じ時計の時刻になる（`2009-11-10 23:00:00.5 +0000 UTC m=+0.500000000`）。ゼロ値の `time.Time{}` は、本物と同じ `0001-01-01 00:00:00 +0000 UTC`（台帳 XR-071）。

理由：本物の時刻を使うと、実行のたびに出力とトレースが変わり、画面の回帰テスト（前と後の表示を比べる）も、同じステップを見ながらの説明もできなくなる。Go Playground も同じ理由で時計を固定していて、Go を学ぶ人が目にする日付でもある。本物との突き合わせでは、`log.SetFlags(0)` を使うか、日付と時刻の付かない旗だけを使う。

### 4. 標準エラー出力は、コンソールに、出した順に、エラーの行の見た目で出す

- 標準エラー出力に書いたもの（`log`・`fmt.Fprint*(os.Stderr, …)`・`os.Stderr.Write*`・組み込みの `print`・`println`）は、共通コアの記録 `write(text, 'error')` で残す。コンソールのビューには、標準出力の行と同じ並びに、出した順で出る。行の見た目は、画面にすでにある「エラーの行」（JS の `console.error` と同じ `console-line--error`）
- **共有の画面（JSVisualizer の作業ブランチ）と共通コアは変えない**（すでにある `level` をそのまま使う。Java も、捕まえなかった例外の文を同じ形で出している）
- 組み込みの `print`・`println` も、これまでは結果の `stderr` に入れるだけだったが、同じ標準エラー出力なので、同じくコンソールに出す
- インタープリター単体（ADR-012）の結果：`stderr` に標準エラー出力の行（`log` と `Fprint*(os.Stderr)` も入る。panic の文面は、これまでどおり入れない）、`consoleLogs` の断片の `level` は標準出力が `'log'`、標準エラー出力が `'error'`
- panic で終わったときのエラーの表示（画面のエラーの帯・結果の `error`）は変えない。`log.Panic` は、標準エラー出力の行（書いた文）と、panic のエラーの両方が出る（本物も 2 回出る）

残す課題：改行で終わっていない標準出力（`fmt.Print("a")`）の直後に標準エラー出力を書くと、コンソールでは同じ行につながり、行の見た目は先に書いた側になる（端末で見たときも同じ行につながる。共通コアの `joinConsoleLines` は行ごとに 1 つの `level`）。

### 5. `*log.Logger` の中身

`log.Logger` は、小文字の 3 つのフィールド `prefix`（string）・`flag`（int）・`out`（`io.Writer`）を持つ構造体にする。メモリのビューでは、`log.New` の返すポインタの先に、この 3 つが見える（接頭辞と旗が見えると、行の形の理由が分かる）。検査は、パッケージの外からこのフィールドを使わせない（`strings.Builder` と同じ）。

本物の `Logger` は排他制御とアトミックな値（`outMu`・`atomic.Pointer[string]`・`atomic.Int32`・`isDiscard`）を持ち、形が違う。変数の状態の変化を Delve と比べるテスト（ADR-004）は、`*log.Logger` を変数に入れる題材では行わない（名前に `_nostate`）。パッケージの関数（`log.Println`）だけを使う題材は、これまでどおり比べる。

既定のロガー（`log.Println` などが使うもの。`log.Default()` が返す）は、最初に使ったときに作る。出し先は `os.Stderr`、接頭辞は空、旗は `LstdFlags`。

## 影響

- `src/engine/packages.js`（`log`・`io.Writer`・`os.Stdout`・`os.Stderr`・`fmt.Fprint*`）、`builtins.js`（動き）、`interpreter.js`（標準エラー出力の記録）
- 本物との突き合わせ（`tests/oracle.test.js`）は、標準エラー出力も比べる（panic で終わるものは、panic の行の前までと、panic の 1 行目）
- 対応範囲の文書（`docs/library.md`・`library.en.md`・マニュアル）に `log`・`fmt.Fprint*`・`os.Stdout`・`os.Stderr` を足す
