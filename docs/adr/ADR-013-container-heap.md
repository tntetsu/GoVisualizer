# ADR-013: 優先度つきキュー（container/heap）

- ステータス: **採用**（2026-12-12、田中さん「ADR-013・ADR-014 の案のとおりで実装を進めてください」）
- 日付: 2026-12-12
- 台帳: XR-049（キュー・スタック・優先度つきキュー・集合・順序つきの対応表を各言語でそろえる）
- 関係：見せ方は JavaVisualizer の [ADR-019](../../../JavaVisualizer/docs/adr/ADR-019-queues-and-stacks.md)（`PriorityQueue` をヒープの配列の順で見せる）にそろえる。並べ方を本物から写すやり方は `src/engine/gosort.js`（`sort.Sort`）と同じ。スライスの見せ方は [ADR-006](ADR-006-slices-in-memory-view.md)

## 背景

幅優先探索（キュー）・深さ優先探索とかっこの対応（スタック）・ダイクストラ法とヒープソート（優先度つきキュー）・重複の除去（集合）は、アルゴリズムの授業でも開発でもよく使う（台帳 XR-049）。

Go には、キュー・スタック・集合の専用の型がない。本物の Go でも、キューとスタックはスライス（`q = q[1:]`・`s = s[:len(s)-1]`）、集合は `map[T]bool`・`map[T]struct{}` で書くのがふつうで、エンジンはどれも今すでに扱える。残っているのは、優先度つきキュー（`container/heap`）だけで、今は `package "container/heap" not supported yet` になる。

`container/heap` は、型を持たない。利用者が自分の型（ふつうはスライスの型）に `Len`・`Less`・`Swap`・`Push`・`Pop` を書き、パッケージの関数（`heap.Push` など）が、そのメソッドを呼んで並べ替える。

## 利用者に見える例

テストは `tests/adr-examples.test.js`（ADR-013 例 1〜3）と `tests/cases/` の題材（本物の go と、出力・終わり方・変数の状態の変化（Delve）を比べる）。

```go
type IntHeap []int

func (h IntHeap) Len() int           { return len(h) }
func (h IntHeap) Less(i, j int) bool { return h[i] < h[j] }
func (h IntHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *IntHeap) Push(x any)        { *h = append(*h, x.(int)) }
func (h *IntHeap) Pop() any {
	old := *h
	n := len(old)
	x := old[n-1]
	*h = old[:n-1]
	return x
}

func main() {
	h := &IntHeap{5, 2, 8}
	heap.Init(h)
	heap.Push(h, 1)
	fmt.Println(*h)                  // [1 2 8 5]（ヒープの配列の順。小さい順ではない）
	for h.Len() > 0 {
		fmt.Print(heap.Pop(h), " ") // 1 2 5 8
	}
	fmt.Println()
	heap.Pop(h)                      // panic: runtime error: index out of range [0] with length 0（Swap の中）
}
```

1. **例 1（並び）**：出力は本物と同じ `[1 2 8 5]` と `1 2 5 8`。メモリのビューで、`h` の指す先のスライスは、`heap.Push`・`heap.Pop` のたびに、ヒープの配列の順で並びが入れ替わる（小さい順に並べ直さない）
2. **例 2（呼び出し）**：`heap.Push(h, 1)` の中で、利用者の `Push`・`Less`・`Swap` が、本物と同じ順と回数で呼ばれる。コールスタックのビューには `main` の上に `IntHeap.Less`・`IntHeap.Swap`・`(*IntHeap).Push` のフレームが出る（`sort.Sort` と同じ）
3. **例 3（誤り）**：空のヒープの `heap.Pop` は、本物と同じく、利用者の `Swap` の中で `runtime error: index out of range [0] with length 0`（`heap.Pop` が `h.Swap(0, h.Len()-1)` を先に呼ぶため。利用者の `Pop` ではない）

## 決定

### 1. 扱う範囲

- 関数：`heap.Init`・`heap.Push`・`heap.Pop`・`heap.Fix`・`heap.Remove`（`container/heap` のすべて）
- 型：`heap.Interface`（`sort.Interface` を埋め込み、`Push(x any)`・`Pop() any` を足したインターフェース）
- `heap.Interface` を満たさない値を渡したときは、本物と同じコンパイルエラー（`IntHeap does not implement heap.Interface (method Pop has pointer receiver)` など。今のインターフェースの検査がそのまま使える）

### 2. 並べ方は本物から 1 行ずつ写す

本物の `$GOROOT/src/container/heap/heap.go`（`Init`・`Push`・`Pop`・`Remove`・`Fix` と、中の `up`・`down`）を、`gosort.js` と同じく 1 行ずつ写す（`src/engine/goheap.js`）。利用者の `Len`・`Less`・`Swap`・`Push`・`Pop` を呼ぶ順と回数が本物と同じになるので、メソッドの中の出力・数えた回数も本物とそろう。

### 3. 見せ方：画面は変えない

- 中身は利用者の型のスライスなので、今のスライスのビュー（ADR-006）にそのまま出る。並びは**ヒープの配列の順**（本物の `fmt.Println` と同じ）。Java の `PriorityQueue`（JavaVisualizer ADR-019）と同じ決め方で、`Pop` のたびに並びが入れ替わるのが見え、ヒープの説明に使える
- ヒープの先頭（いちばん小さい要素）に印は付けない（Java と同じ。要ると分かったら、言語プロファイルに項目を足す形で別に決める）
- 画面（JSVisualizer の作業ブランチ）は変えない

### 4. コールスタック

- `heap.Push` などから呼ばれた利用者のメソッドは、今の `sort.Sort` と同じく、`main` の上の利用者のメソッドのフレームとして出る
- 本物の中の関数（`heap.up`・`heap.down`・`heap.Push`）はフレームに出さない。本物の Delve のコールスタックには出るが、変数の状態の比べ方（ADR-004）は `main` パッケージのフレームだけを見るので、比べる結果は変わらない

### 5. 誤り

- 空のヒープの `heap.Pop`・範囲の外の `heap.Fix`・`heap.Remove`：本物と同じく、利用者のメソッド（`Swap` など）の中の `index out of range` の panic になる（写した並べ方が、本物と同じ順でメソッドを呼ぶので、特別な扱いは要らない）
- `Pop` の戻り値の型アサーション（`heap.Pop(h).(string)` で中身が `int`）は、今の型アサーションの panic（`RuntimeError:conversion`）

### 6. 確かめ方

- 本物の go と比べる題材（`tests/cases/`）：上の例、ヒープソート、ダイクストラ法（構造体のポインタのヒープと `heap.Fix` で優先度を更新）、`heap.Remove`、空の `Pop` の panic
- `tests/adr-examples.test.js` の例 1〜3（実装の前に失敗することを確かめる）、`tests/engine.test.js`
- わざと壊す確認（mutation）：`up`・`down` の比べ方の向き、`Pop` で先に `Swap` を呼ばない、など
- `tests/library-limits.json`（標準パッケージの数え上げ）：`container/heap` が「使える」に移る。インタープリター単体の説明（`docs/library.md`）の Known Limitations から外す

## 扱わないもの

- `container/list`（両方向のリスト。LRU キャッシュなどで開発ではときどき使う）：`*list.Element` の箱を `next`・`prev` のポインタでつないで見せる必要があり、別の項目にする（田中さん、2026-12-12）
- `container/ring`

## 影響

- エンジン：`src/engine/goheap.js`（写した並べ方）、`packages.js` に `container/heap`、`builtins.js` に 5 つの関数。評価器・検査の振る舞いは変えない
- 画面：変えない（`npm run test:dom` で、ほかの題材の表示が変わらないことを確かめる）
- インタープリター単体：値の JSON の形は変わらないので PATCH（ADR-014 と一緒に 0.1.2）
- 台帳 XR-049：Go の分は済む。C++ と Python の `heapq` の分が残るので、項目は open のまま
