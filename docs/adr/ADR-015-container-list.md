# ADR-015: 両方向の連結リスト（container/list）

- ステータス: **採用**（2026-12-12、田中さん「ADR-015 の案のとおりで実装を進めてください」）
- 日付: 2026-12-12
- 台帳: XR-059（Go の container/list を使えるようにする）
- 関係：動きを本物から写すやり方は `src/engine/gosort.js`・`goheap.js`（[ADR-013](ADR-013-container-heap.md)）と、パッケージが箱を持つ型の扱いは `strings.Builder`（`src/engine/builtins.js`）と同じ。連結リストの見え方は学習の題材 19_linked_list と同じ

## 背景

Go には専用のキュー・両端キューの型がなく、ふつうはスライスで書く。`container/list` は、LRU キャッシュ（`map` と組み合わせる）・両端キュー・途中への挿入と削除が多い処理で、開発でときどき使う（田中さんの方針「開発でよく（ときどき）使うものも対象にする」、2026-12-12）。Java の `LinkedList`（台帳 XR-049 の Java の分）とそろえる意味もある。今は `package "container/list" not supported yet` になる。

`container/heap`（ADR-013）は利用者の型（スライス）の上で動くので、見せ方を変えずに済んだ。`container/list` は、パッケージが箱を持つ。本物の型は次のとおり。

```go
type Element struct {
	next, prev *Element
	list       *List // 要素が入っているリスト
	Value      any
}
type List struct {
	root Element // 番兵。root.next が先頭、root.prev が末尾
	len  int
}
```

要素は番兵の `root` を含めて輪になっている。本物どおりに描くと、要素 3 個で矢印が 11 本（`next`・`prev` の 8 本と、各要素から `List` への `list` の 3 本）になる。

## 利用者に見える例

テストは `tests/adr-examples.test.js`（ADR-015 例 1〜3）と `tests/cases/` の題材（本物の go と、出力・終わり方・変数の状態の変化（Delve）を比べる）。

```go
func main() {
	var l list.List // ゼロ値のまま使える（最初の Push で番兵をつなぐ）
	l.PushBack(1)
	e2 := l.PushBack(2)
	l.PushFront(0)
	for e := l.Front(); e != nil; e = e.Next() {
		fmt.Print(e.Value, " ") // 0 1 2
	}
	fmt.Println(l.Len()) // 3

	other := list.New()
	x := other.PushBack(9)
	fmt.Println(l.Remove(x), l.Len(), other.Len()) // 9 3 1（別のリストの要素は取り除かない）

	l.MoveToFront(e2)
	fmt.Println(l.Front().Value, l.Remove(e2), e2.Next() == nil, l.Len()) // 2 2 true 2
	fmt.Println(l.Back().Value.(int) + 10)                                 // 11
	_ = l.Front().Value.(string) // panic: interface conversion: interface {} is int, not string
}
```

1. **例 1（見え方）**：3 個を入れたあと、メモリのビューで `l` の箱の中の番兵 `root` と、3 つの要素の箱が `next`・`prev` の矢印で輪につながる（矢印は 8 本）。各要素の `list`、番兵の `list`・`Value` は描かない。要素の箱には `Value` が見える
2. **例 2（動き）**：出力・終わり方は本物と同じ（上のコメント）。別のリストの要素を渡した `Remove`・`MoveToFront` などは、本物と同じく何もしない。取り除いた要素は `next`・`prev`・`list` が `nil` になり、`e2.Next()` は `nil`
3. **例 3（誤り）**：`Value` の型アサーションの誤りは、今の型アサーションの panic（`interface conversion: interface {} is int, not string`）

## 決定

### 1. 扱う範囲

- `list.New`、`List` の `Init`・`Len`・`Front`・`Back`・`Remove`・`PushFront`・`PushBack`・`InsertBefore`・`InsertAfter`・`MoveToFront`・`MoveToBack`・`MoveBefore`・`MoveAfter`・`PushBackList`・`PushFrontList`（`container/list` のすべて）
- `Element` の `Next`・`Prev` と、フィールド `Value`（読み書きできる）
- ゼロ値の `list.List`（`var l list.List`・構造体のフィールド）がそのまま使えること（本物の `lazyInit`）
- 小文字のフィールド（`next`・`root` など）をパッケージの外から使うと、本物と同じコンパイルエラー（`strings.Builder` と同じ検査：`check.js` のパッケージの型の小文字のフィールド）。綴りが大文字だけ違うメソッドがあるとき（`l.len` と `Len`）は、本物（types2 の `lookupError`）と同じく `l.len undefined (type *list.List has no field or method len, but does have method Len)`

### 2. 中身は本物と同じにし、動きは本物から 1 行ずつ写す

- 値は本物と同じ形の構造体（`list.Element`・`list.List`）で持つ。番兵の `root` は `List` の中の値（ポインタではない）で、端の要素の `next`・`prev` は `&l.root` を指す。これで `fmt` の出力（`%v` の形）と、Delve で取り出す変数の状態（ADR-004）が本物と合う
- 動きは本物の `$GOROOT/src/container/list/list.go` を、`goheap.js` と同じく 1 行ずつ JS に写す（`src/engine/golist.js`）。中の関数（`insert`・`remove`・`move`・`lazyInit`）もコールスタックのビューには出さない（`strings.Builder`・`heap.up` と同じ。ADR-004 は `main` パッケージのフレームだけを比べるので、比べる結果は変わらない）
- Go のソースそのものをエンジンで動かす形は取らない（`list.go` の中の行に止まると、学習者には何をしているか分かりにくい。ほかのパッケージとも形がそろわない）

### 3. 見せ方：言語プロファイルで、輪の線だけを描く

- `src/lang/go.js` の `entries` で、型が `list.Element` の値は `list` を、番兵は `list`・`Value` も出さない。中身の値は消さない（画面に出す項目を選ぶだけ）
- 番兵の見分け方：`list` が nil で `next` が nil でない `Element`（つないだあとの番兵だけがこうなる。入っている要素は `list` を持ち、取り除いた要素は全部 nil）か、まだつないでいないゼロ値の `List` の `root`（`List` のマスを出したときに覚える）。画面は箱を「同じ物か」で見分ける（`buildHeap` の WeakMap）ので、マスを減らした写しの箱は作らない（作ると、`&l.root` を指す矢印の先が別の箱になり、番兵が 2 か所に出る。実装のときに画面で見つけた）
- 共通の画面（JSVisualizer の作業ブランチ）は変えない
- 結果、要素 3 個で矢印 8 本の輪になる（本物どおりの 11 本、番兵を使わない独自の形の 6 本と比べて決めた。独自の形は中身が本物と違い、`fmt` の出力と Delve との比べが合わなくなる）

### 4. 誤り

- `Value` の型アサーションの誤り：今の型アサーションの panic
- `nil` の `*list.List` のメソッド（`var l *list.List; l.PushBack(1)`）：本物と同じく、写した動きの中で `nil` のポインタを読んで `invalid memory address or nil pointer dereference`
- 別のリストの要素・取り除いた要素を渡したとき：本物と同じく何もしない（`e.list != l` の検査を写すので、特別な扱いは要らない）

### 5. 確かめ方

- 本物の go と比べる題材（`tests/cases/` の 167〜170、`tests/compile-errors/` の 283・284）：上の例、LRU キャッシュ（`map[int]*list.Element` と `MoveToFront`・`Remove`）、両端キュー、`InsertBefore`・`MoveAfter`・`PushBackList`（自分自身を渡す場合も）、ゼロ値のリスト、`nil` の `*list.List` の panic
- `tests/adr-examples.test.js` の例 1〜3（実装の前に失敗することを確かめる）、`tests/engine.test.js`
- 画面：`scripts/shot.mjs … --tab memory` で輪が 8 本になることを見る。`npm run test:dom` で、ほかの題材の表示が変わらないことを確かめる
- わざと壊す確認（mutation）：`e.list != l` の検査を外す、`lazyInit` を呼ばない、`move` の `e == at` の早めの戻りを外す、`entries` で `list` を隠さない、など
- `tests/library-limits.json`：`container/list` が「使える」に移る。`docs/library.md` の数え上げの数と Known Limitations を直す。配布物の BSD-3 の表示に `container/list` を足す

## 扱わないもの

- `container/ring`（環状リスト。授業でも開発でもまれ。田中さん、2026-12-12）：import すると今までどおり `not supported yet`

## 影響

- エンジン：`src/engine/golist.js`（写した動き）、`packages.js` に `container/list` と 2 つの型、`builtins.js` に関数とメソッド、`std-names.js`
- 言語プロファイル：`src/lang/go.js` の `entries`（`npm run test:dom` が要る。ほかの題材は変わらない見込み）
- 共通の画面：変えない（言語プロファイルだけで足りる）
- インタープリター単体：値の JSON の形は変わらないので PATCH（0.1.3）
- 台帳 XR-059：済みにできる

## 実装のときに分かったこと（2026-12-12）

- 状態の比べ（Delve）で、後ろの文のない 3 つ組の `for`（`for e := l.Front(); e != nil; { …; e = next }`）の最後の `e = nil` を、エンジンは記録し、本物は記録しない。`container/list` と関係なく、ふつうのポインタの連結リストでも同じ（前からある違い）。題材 167 は、よく使う形（後ろの文に `e = next`）で書いた。直すかは別に決める
