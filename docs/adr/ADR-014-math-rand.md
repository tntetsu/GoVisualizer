# ADR-014: 種を決められる乱数（math/rand・math/rand/v2）

- ステータス: **採用**（2026-12-12、田中さん「ADR-013・ADR-014 の案のとおりで実装を進めてください」）
- 日付: 2026-12-12
- 台帳: XR-051（種を決められる乱数を、Java（java.util.Random）と Go（math/rand）でも使えるようにする）
- 関係：本物と同じ乱数の列にする方針は、PyVisualizer の ADR-013（`random` は CPython と同じメルセンヌ・ツイスター）と、C の `srand`・`rand`（glibc と同じ列）と同じ。`select` の選び方（決まった種の乱数。[ADR-009](ADR-009-goroutines-channels.md)）とは別のもの

## 背景

乱数は、さいころ・トランプのシャッフル・モンテカルロ法・ランダムなテストデータなど、授業でも開発でもよく使う。今は `math/rand` も `math/rand/v2` も `package "math/rand" not supported yet` になる。

本物の Go（go1.27.4 で確かめた）の今の動き：

| 書き方 | 本物の動き |
|---|---|
| `r := rand.New(rand.NewSource(42))` のあと `r.Intn(100)` | **実行のたびに同じ列** |
| `rand.Seed(42)` のあと `rand.Intn(100)` | **実行のたびに違う**（Go 1.24 から、`rand.Seed` は何もしない。古い入門書によくある書き方） |
| `rand.Intn(100)`（種を決めない） | 実行のたびに違う |
| v2：`rand.New(rand.NewPCG(1, 2))` のあと `r.IntN(100)` | **実行のたびに同じ列** |
| v2：`rand.IntN(100)` | 実行のたびに違う |

v1 と v2 は、乱数の作り方も取り出し方も違うので、同じ種でも列が違う。

## 利用者に見える例

テストは `tests/adr-examples.test.js`（ADR-014 例 1〜3）と `tests/cases/` の題材（本物の go と、出力・変数の状態の変化（Delve）を比べる）。

```go
import (
	"fmt"
	"math/rand"
	v2 "math/rand/v2"
)

func main() {
	r := rand.New(rand.NewSource(2026))
	fmt.Println(r.Intn(6)+1, r.Intn(6)+1, r.Intn(6)+1) // 5 6 2（本物と同じ。実行のたびに同じ）
	fmt.Println(r.Perm(5))                            // [2 1 0 3 4]
	p := v2.New(v2.NewPCG(1, 2))
	fmt.Println(p.IntN(6)+1, p.IntN(6)+1, p.IntN(6)+1) // 5 4 5
	fmt.Println(rand.Intn(6) + 1)                      // 実行のたびに違う（本物と同じ）
}
```

1. **例 1（種を決めた v1）**：`5 6 2` と `[2 1 0 3 4]` は本物と同じ。何度実行しても同じ
2. **例 2（種を決めた v2）**：`5 4 5` は本物と同じ
3. **例 3（種を決めない）**：`rand.Intn`・`v2.IntN` は実行のたびに違う値になる（同じ実行のトレースの中では、ステップを戻っても進めても同じ値）。`rand.Seed(42)` は本物と同じく何もしない

## 決定

### 1. 本物と同じ乱数の列にする

- **v1（`math/rand`）**：本物の乱数の作り方（`rngSource`。607 個の表 `rngCooked` を使う、遅れのあるフィボナッチ型の方法と、種から表を作る `seedrand`）と、取り出し方（`Int63`・`Int31`・`Int`・`Int63n`・`Int31n`・`Intn`・`Float64`・`Float32`・`Perm`・`Shuffle`・`Uint32`・`Uint64`）を、本物の `$GOROOT/src/math/rand/` から 1 行ずつ写す（`src/engine/gorand.js`）。`Intn` は本物どおり `Int31n` の棄却法、`Perm` は `Intn`、`Shuffle` は本物どおり別の取り出し方（2^31 より小さい間は `int31n`、大きいところは `Int63n`）を使う
- **v2（`math/rand/v2`）**：`PCG`（`NewPCG`）と、取り出し方（`Int`・`IntN`・`Int32N`・`Int64N`・`Uint32N`・`Uint64N`・`UintN`・`N`・`Float64`・`Float32`・`Perm`・`Shuffle`・`Uint32`・`Uint64`）を写す
- 64 ビットの計算は BigInt で行い、本物と同じ桁あふれにする
- 本物と比べるテストで、列が同じことを確かめる（種を決めたプログラムだけ）

### 2. 種を決めない関数は、実行のたびに違う種

- パッケージの関数（`rand.Intn`・`v2.IntN` など）は、本物（と Python 版）と同じく、実行のたびに違う種で始める（田中さん、2026-12-12）
- `rand.Seed` は、本物（Go 1.24 以降）と同じく何もしない。古い入門書の `rand.Seed(time.Now().UnixNano())` は、`time.Now` がまだなので「まだ対応していません」になる（別の項目）
- エンジンは種を選択肢（`runGo(source, { randSeed })`）でも受け取る。テストと画面の比べ（`test:dom`）は種を固定する。題材（`samples/go/`）は種を決めた形で書く
- 種を決めないプログラムは本物と比べない（`map` の順に頼る出力を比べないのと同じ扱い）
- インタープリター単体の `run` の選択肢には、今回は出さない（API を変えない。要ると分かったら別に決める）

### 3. 見せ方

- `*rand.Rand`・`rand.Source`・`*v2.PCG` は、型の名前だけの箱にして、中身（607 個の数・PCG の状態）は見せない（数を見せても読む助けにならない）。値の JSON では、ほかの中身を見せないパッケージの型（`bufio.Scanner` など）と同じく `{ "type": "struct", "class": "rand.Rand", "attrs": {} }`
- 画面は変えない

### 4. 扱う範囲

- v1：`rand.New`・`rand.NewSource`、`*rand.Rand` の上の取り出し方のメソッド、同じ名前のパッケージの関数、`rand.Seed`（何もしない）
- v2：`rand.New`・`rand.NewPCG`、`*rand.Rand` のメソッド、同じ名前のパッケージの関数、`rand.N`（総称関数。`time.Duration` などの整数の型）
- import の別名（`v2 "math/rand/v2"`）と、両方を一緒に import する形
- 扱わないもの（「まだ対応していません」）：`ChaCha8`（田中さん、2026-12-12。後回し）、`NormFloat64`・`ExpFloat64`・`Zipf`、`rand.Read`、自分で書いた `Source` を `rand.New` に渡すこと

### 5. ライセンスの表示

乱数の表と作り方は Go のソース（BSD-3-Clause、The Go Authors）の写しなので、配布物（`go-interpreter.js`）の先頭のライセンスの表示に、Go の標準ライブラリから写した部分があることを足す。`gosort.js`（`sort` の写し）と、ADR-013 の `goheap.js` も同じ表示に入る（今は書いていなかった）

### 6. 確かめ方

- 本物の go と比べる題材（`tests/cases/`）：上の例、さいころの度数、トランプのシャッフル（`Shuffle`）、`Perm`、`Float64` を使うモンテカルロ法、v2 の `N`
- `tests/adr-examples.test.js` の例 1〜3（実装の前に失敗することを確かめる）、`tests/engine.test.js`（種を決めない関数が実行ごとに違い、`randSeed` を渡すと同じになること）
- わざと壊す確認（mutation）：表の 1 つの数・`Int31n` の棄却の境目・PCG の掛ける数、など
- `tests/library-limits.json`：`math/rand`・`math/rand/v2` が「使える」に移る。`docs/library.md` の Known Limitations から外す

## 影響

- エンジン：`src/engine/gorand.js`（写した乱数）、`packages.js` に 2 つのパッケージ、`builtins.js` に関数とメソッド。`runGo` に選択肢 `randSeed`
- 画面：変えない（`npm run test:dom`）
- インタープリター単体：値の JSON の形・API は変わらないので PATCH（ADR-013 と一緒に 0.1.2）。配布物の先頭のライセンスの表示が増える
- 台帳 XR-051：Go の分は済む。Java の `java.util.Random` が残るので、項目は open のまま（Java が済んでいれば done）
