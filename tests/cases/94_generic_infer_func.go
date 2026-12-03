package main

import (
	"fmt"
	"strconv"
)

func Map[T, U any](xs []T, f func(T) U) []U {
	out := []U{}
	for _, x := range xs {
		out = append(out, f(x))
	}
	return out
}

func Reduce[T, A any](xs []T, init A, f func(A, T) A) A {
	acc := init
	for _, x := range xs {
		acc = f(acc, x)
	}
	return acc
}

func Keys[K comparable, V any](m map[K]V) int {
	return len(m)
}

func Apply[T any](f func() T) T { return f() }

func main() {
	fmt.Println(Map([]int{1, 2, 3}, strconv.Itoa))
	fmt.Printf("%q\n", Map([]int{1, 2, 3}, strconv.Itoa))
	fmt.Println(Map([]string{"a", "bb"}, func(s string) int { return len(s) }))
	sum := Reduce([]int{1, 2, 3, 4}, 0.5, func(a float64, x int) float64 { return a + float64(x) })
	fmt.Printf("%v %T\n", sum, sum)
	fmt.Println(Keys(map[string]bool{"x": true, "y": false}))
	fmt.Printf("%T\n", Apply(func() rune { return 'a' }))
}
