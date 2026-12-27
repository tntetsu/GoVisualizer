// slices の関数に渡しても元のスライスはエスケープしない（main の最初の append はスタックの入れ物を使い、容量は 4。ADR-011）
package main

import (
	"fmt"
	"slices"
)

func cmp(a, b int) int { return a - b }
func even(x int) bool  { return x%2 == 0 }

func main() {
	var a []int
	a = append(a, 1)
	_ = slices.IndexFunc(a, even)
	fmt.Println("IndexFunc", cap(a))
	var b []int
	b = append(b, 1)
	_ = slices.ContainsFunc(b, even)
	fmt.Println("ContainsFunc", cap(b))
	var c []int
	c = append(c, 1)
	_ = slices.MaxFunc(c, cmp)
	fmt.Println("MaxFunc", cap(c))
	var d []int
	d = append(d, 1)
	_ = slices.MinFunc(d, cmp)
	fmt.Println("MinFunc", cap(d))
	var e []int
	e = append(e, 1)
	e2 := slices.Concat(e, e)
	fmt.Println("Concat", cap(e), cap(e2))
	var f []int
	f = append(f, 1)
	f = slices.Insert(f, 0, 9)
	fmt.Println("Insert", len(f), cap(f))
	var g []int
	g = append(g, 1)
	g = slices.Delete(g, 0, 1)
	fmt.Println("Delete", len(g), cap(g))
	var h []int
	h = append(h, 1)
	h = slices.DeleteFunc(h, even)
	fmt.Println("DeleteFunc", len(h), cap(h))
	var k []int
	k = append(k, 1)
	k = slices.Compact(k)
	fmt.Println("Compact", len(k), cap(k))
	var l []int
	l = slices.Insert(l, 0, 1)
	fmt.Println("Insert nil", len(l), cap(l))
	l = append(l, 2)
	fmt.Println("then append", len(l), cap(l))
	var p []int
	p = append(p, 1)
	var q []int
	q = append(q, 5)
	q = slices.Insert(q, 0, p...)
	fmt.Println("Insert spread", cap(p), cap(q))
}
