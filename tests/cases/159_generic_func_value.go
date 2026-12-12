// 型引数を 1 つ書いた総称関数を、呼び出さずに値として使う（f := Max[int]。台帳 XR-055）
package main

import "fmt"

type Point struct{ X int }

func Max[T int | float64](a, b T) T {
	if a > b {
		return a
	}
	return b
}

func Id[T any](x T) T { return x }

func apply(f func(int, int) int, a, b int) int { return f(a, b) }

func main() {
	f := Max[int]
	fmt.Println(f(1, 2))
	g := Max[float64]
	fmt.Printf("%T %v\n", g, g(1.5, 0.5))
	fmt.Println(apply(Max[int], 7, 3))
	p := Id[*Point]
	fmt.Println(p(&Point{3}).X)
	var h func(int, int) int = Max[int]
	fmt.Println(h(9, 8), Max[int](3, 4))
}
