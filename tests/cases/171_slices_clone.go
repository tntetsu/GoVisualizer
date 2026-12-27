// slices.Clone：中身を新しい配列に写す（本物の append(S{}, s...) と同じ。台帳 XR-064）
package main

import (
	"fmt"
	"slices"
)

type Point struct{ X, Y int }
type Ages []int

func copyOf(s []int) []int { return slices.Clone(s) }

func main() {
	// 写したあとは別の配列
	s := []int{1, 2, 3}
	t := slices.Clone(s)
	t[0] = 99
	fmt.Println(s, t, len(t), cap(t))

	// 途中を切り出したスライスは、見えている分だけを写す
	u := slices.Clone(s[1:2])
	u = append(u, 50)
	fmt.Println(s, u, len(u), cap(u))

	// nil は nil のまま、空のスライスは nil にならない
	var none []int
	fmt.Println(slices.Clone(none) == nil, slices.Clone([]int{}) == nil, slices.Clone(s[:0]) == nil)

	// 容量は append の増やし方（len より大きいことがある）
	for n := range 12 {
		a := slices.Clone(make([]int, n, n+3))
		b := slices.Clone(make([]byte, n))
		c := slices.Clone(make([]string, n))
		d := slices.Clone(make([]struct{}, n))
		e := copyOf(make([]int, n))
		fmt.Println(n, len(a), cap(a), cap(b), cap(c), cap(d), cap(e))
	}

	// 浅い写し：構造体は写し、ポインタと内側のスライスは指す先を共有する
	ps := []Point{{1, 2}, {3, 4}}
	qs := slices.Clone(ps)
	qs[0].X = 100
	fmt.Println(ps, qs)
	pp := []*Point{{5, 6}}
	pq := slices.Clone(pp)
	pq[0].X = 200
	fmt.Println(*pp[0], *pq[0])
	grid := [][]int{{1, 2}, {3, 4}}
	g2 := slices.Clone(grid)
	g2[0][0] = 7
	g2[1] = []int{8}
	fmt.Println(grid, g2)

	// 名前を付けた型のまま
	fmt.Printf("%T %v\n", slices.Clone(Ages{30, 10}), slices.Clone(Ages{30, 10}))

	// 渡したスライスはエスケープしない（append のスタックの入れ物を使う）
	var x []int
	x = append(x, 1)
	y := slices.Clone(x)
	y = append(y, 2)
	fmt.Println(len(x), cap(x), len(y), cap(y))
}
