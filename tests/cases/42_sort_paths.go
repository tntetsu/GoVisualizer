package main

import (
	"fmt"
	"sort"
)

// 本物の sort の並べ方の、めったに通らない道（ヒープソート・並びを崩す・逆順・挿入ソート）を通す例。
// less が添字でも答える（一貫しない比べ方）と、本物と同じ回数・同じ並びになるかがよく分かる
func main() {
	n := 64
	a := make([]int, n)
	for i := range a {
		a[i] = i
	}
	calls := 0
	sort.Slice(a, func(i, j int) bool {
		calls++
		return a[i]%5 > a[j]%5 || i > j
	})
	fmt.Println(a)
	fmt.Println(calls)

	// ほとんど並んだ長いスライス：外れた所だけを挿入ソートで動かす
	near := make([]int, 60)
	for i := range near {
		near[i] = i
	}
	near[20], near[50] = -1, 5
	calls = 0
	sort.Slice(near, func(i, j int) bool {
		calls++
		return near[i] < near[j]
	})
	fmt.Println(near[:8], calls)

	// 安定な並べ方：ブロックを 1 つずつ差し込む道
	b := make([]int, 30)
	for i := range b {
		b[i] = 30 - i
	}
	calls = 0
	sort.SliceStable(b, func(i, j int) bool {
		calls++
		return b[i] < b[j]
	})
	fmt.Println(b, calls)
	c := make([]int, 50)
	for i := range c {
		c[i] = (i * 13) % 7
	}
	sort.SliceStable(c, func(i, j int) bool { return c[i] < c[j] })
	fmt.Println(c)
}
