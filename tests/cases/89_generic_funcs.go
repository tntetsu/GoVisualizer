package main

import (
	"cmp"
	"fmt"
)

func Max[T cmp.Ordered](a, b T) T {
	if a > b {
		return a
	}
	return b
}

func First[T any](xs []T) T {
	return xs[0]
}

func Show[T any](v T) {
	fmt.Printf("%v %T\n", v, v)
}

func Sum[T cmp.Ordered](xs []T) T {
	var total T
	for _, x := range xs {
		total += x
	}
	return total
}

func Swap[A, B any](a A, b B) (B, A) {
	return b, a
}

func main() {
	x := Max(3, 5)
	y := Max("a", "b")
	z := Max[float64](2.5, 1)
	w := Max[int](3, 5)
	fmt.Println(x, y, z, w)
	fmt.Println(First([]string{"go", "c"}))
	Show(42)
	Show(3.5)
	Show("hi")
	Show([]int{1, 2})
	fmt.Println(Sum([]int{1, 2, 3}), Sum([]float64{0.5, 0.25}), Sum([]string{"a", "b"}))
	var i8 int8 = 100
	fmt.Println(Max(i8, 27) + 100)
	p, q := Swap(1, "one")
	fmt.Println(p, q)
}
