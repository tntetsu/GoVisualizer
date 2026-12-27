// 構造体・配列の要素を指すポインタから、copy・clear・append・slices の書き込みが見える（箱はそのままで、中身が変わる）
package main

import (
	"fmt"
	"slices"
)

type P struct {
	X   int
	Pos [2]int
}

func main() {
	s := []P{{X: 1}, {X: 2}, {X: 3}, {X: 4}}
	p, q := &s[0], &s[3]
	in := &s[1].Pos[1]
	copy(s, []P{{X: 7}, {8, [2]int{0, 5}}})
	fmt.Println(*p, *in)
	clear(s[3:])
	fmt.Println(*q)
	t := append(s[:3], P{X: 9})
	fmt.Println(*q, t)
	copy(s, s[1:])
	fmt.Println(*p, s)
	s = slices.Delete(s, 0, 1)
	fmt.Println(*p, *q, s)
	s = slices.Insert(s, 0, P{X: 20})
	fmt.Println(*p, *q, s)
	s = slices.DeleteFunc(s, func(v P) bool { return v.X == 20 })
	fmt.Println(*p, *q, s)
	s[1] = s[0]
	s = slices.Compact(s)
	fmt.Println(*p, *q, s)

	a := [][2]int{{1, 2}, {3, 4}}
	r := &a[0]
	copy(a, a[1:])
	fmt.Println(*r)
}
