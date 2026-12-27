// slices の挿入・削除・検索・重複を除く・つなぐ・比べる関数で最大と最小
package main

import (
	"fmt"
	"slices"
)

type Item struct {
	Name string
	N    int
}
type Ages []int

func even(x int) bool { return x%2 == 0 }

func byN(a, b Item) int { return a.N - b.N }

func try(name string, f func()) {
	defer func() { fmt.Println(name, "->", recover()) }()
	f()
}

func main() {
	// 探す
	xs := []int{3, 5, 8, 9, 10}
	fmt.Println(slices.IndexFunc(xs, even), slices.ContainsFunc(xs, even), slices.IndexFunc(xs[:2], even), slices.ContainsFunc([]int(nil), even))

	// 挿入：容量が足りなければ新しい配列、足りれば同じ配列をずらす
	a := []int{1, 2, 3}
	b := slices.Insert(a, 1, 10, 20)
	b[0] = 99
	fmt.Println(a, b, len(b), cap(b))
	c := make([]int, 3, 8)
	copy(c, a)
	d := slices.Insert(c, 1, 7)
	fmt.Println(c, d, len(d), cap(d), c[:4])
	d = slices.Insert(d, len(d), 70, 80)
	d = slices.Insert(d, 0, d[2:4]...)
	fmt.Println(d, len(d), cap(d))
	var none []int
	fmt.Println(slices.Insert(none, 0) == nil, slices.Insert(none, 0, 1), slices.Insert(a, 2))

	// 削除：同じ配列を詰めて、空いた要素は 0 になる
	e := []int{0, 1, 2, 3, 4, 5}
	f := slices.Delete(e, 1, 3)
	fmt.Println(e, f, len(f), cap(f))
	f = slices.DeleteFunc(f, even)
	fmt.Println(e, f, len(f), cap(f))
	fmt.Println(slices.Delete(f, 1, 1), slices.DeleteFunc(f, func(x int) bool { return x > 100 }))

	// 隣どうしの重複を除く
	g := []string{"a", "a", "b", "b", "b", "a", "c"}
	h := slices.Compact(g)
	fmt.Printf("%q %q\n", g, h)
	fmt.Println(slices.Compact([]int{1, 2, 3}), slices.Compact([]int{4}), slices.Compact(none) == nil)

	// つなぐ：いつも新しい配列
	k := slices.Concat(xs[:2], nil, a, Ages{7})
	k[0] = -1
	fmt.Printf("%v %v %d %d %T\n", xs, k, len(k), cap(k), k)
	fmt.Println(slices.Concat(none, []int{}) == nil, slices.Concat([][]int{{1}, {2, 3}}...))

	// 比べる関数で最大・最小（同じ大きさなら最初のもの）
	items := []Item{{"b", 2}, {"a", 1}, {"c", 3}, {"z", 1}, {"y", 3}}
	fmt.Println(slices.MaxFunc(items, byN), slices.MinFunc(items, byN))
	big := slices.MaxFunc(items, byN)
	big.Name = "changed"
	fmt.Println(items)
	calls := []string{}
	slices.MinFunc(items, func(a, b Item) int {
		calls = append(calls, a.Name+b.Name)
		return byN(a, b)
	})
	fmt.Println(calls)

	// 範囲の外・空のスライス
	n := -1
	try("Insert 5", func() { slices.Insert(a, 5, 1) })
	try("Insert -1", func() { slices.Insert(a, n) })
	try("Delete 1 5", func() { slices.Delete(a, 1, 5) })
	try("Delete 2 1", func() { slices.Delete(a, 2, 1) })
	try("Delete -1 1", func() { slices.Delete(a, n, 1) })
	try("Delete 1 -1", func() { slices.Delete(a, 1, n) })
	try("MaxFunc", func() { slices.MaxFunc(none, func(a, b int) int { return a - b }) })
	try("MinFunc", func() { slices.MinFunc(none, func(a, b int) int { return a - b }) })
}
